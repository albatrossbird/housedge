#!/usr/bin/env python3
"""Selling weekly bitcoin options on CME (docs/research/cme-condor-plan.md).

  python3 scripts/cme-condor.py --dir=databento --plumbing   data checks only, no price compared with any result
  python3 scripts/cme-condor.py --dir=databento --score

Reads the Friday snapshots already bought (scripts/databento-snapshot.py,
pulled from the private bucket). BUYS NOTHING: the only Databento calls
are symbology.resolve, which is free (instrument ids -> listing dates and
raw symbols). Coinbase's public candles give the price at each expiry.
The key comes from DATABENTO_API_KEY and is never printed.
"""
import argparse
import glob
import json
import math
import os
import re
import sys
import time
import urllib.request
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

DATASET = "GLBX.MDP3"
FEE_FULL = 2.50        # dollars per bitcoin per leg at entry, full-size (5 BTC, ~$12.50 a contract)
FEE_MICRO = 35.00      # micro (0.1 BTC, ~$3.50 a contract: exchange plus broker), per bitcoin
OPT_RE = re.compile(r"\s([CP])(\d+(?:\.\d+)?)$")
LONDON = ZoneInfo("Europe/London")


def iso_day(d):
    return d.isoformat()


def files(dirpath, root):
    out = []
    for p in sorted(glob.glob(os.path.join(dirpath, "raw", f"{root}.cbbo-1m.*.dbn.zst"))):
        s = int(os.path.basename(p).split(".")[2].split("-")[0])
        out.append((datetime.fromtimestamp(s / 1000, tz=timezone.utc).date(), p))
    return out


def last_quotes(db, path):
    """instrument_id -> (bid, ask) from the last record of each instrument in the minute."""
    df = db.DBNStore.from_file(path).to_df(map_symbols=False)
    if df.empty:
        return {}
    df = df.sort_index()
    last = df.groupby("instrument_id").tail(1)
    out = {}
    for iid, b, a in zip(last["instrument_id"], last["bid_px_00"], last["ask_px_00"]):
        b = float(b) if b == b and float(b) > 0 else None
        a = float(a) if a == a and float(a) > 0 else None
        out[int(iid)] = (b, a)
    return out


def resolve_children(client, parent, start, end):
    """instrument_id -> merged listing intervals [(d0, d1)] under the parent (free symbology).
    CME REUSES instrument ids after expiry, so an id means different
    contracts at different times: always look one up on a given day."""
    r = client.symbology.resolve(dataset=DATASET, symbols=[parent], stype_in="parent",
                                 stype_out="instrument_id", start_date=start, end_date=end)
    res = r.get("result", {}) if isinstance(r, dict) else r.result
    spans = {}
    for v in res.values():
        for x in v:
            spans.setdefault(int(x["s"]), []).append((date.fromisoformat(x["d0"]), date.fromisoformat(x["d1"])))
    out = {}
    for iid, v in spans.items():
        merged = []
        for d0, d1 in sorted(v):
            if merged and d0 <= merged[-1][1]:
                merged[-1] = (merged[-1][0], max(merged[-1][1], d1))
            else:
                merged.append((d0, d1))
        out[iid] = merged
    return out


def last_listed(spans, iid, d):
    """The last day the contract id meant on day d is listed. Symbology runs a
    Friday expiry through the weekend (CME has no session then), so a
    Saturday or Sunday is read as that Friday."""
    for d0, d1 in spans.get(iid, []):
        if d0 <= d < d1:
            last = d1 - timedelta(days=1)
            return last - timedelta(days={5: 1, 6: 2}.get(last.weekday(), 0))
    return None


def resolve_raw(client, ids, start, end):
    """instrument_id -> [(d0, d1, raw symbol)], 2,000 ids a request (free)."""
    ids, out = sorted(ids), {}
    for i in range(0, len(ids), 2000):
        chunk = [str(x) for x in ids[i:i + 2000]]
        for attempt in range(5):
            try:
                r = client.symbology.resolve(dataset=DATASET, symbols=chunk, stype_in="instrument_id",
                                             stype_out="raw_symbol", start_date=start, end_date=end)
                break
            except Exception:
                if attempt == 4:
                    raise
                time.sleep(2 * 2 ** attempt)
        res = r.get("result", {}) if isinstance(r, dict) else r.result
        for k, v in res.items():
            out[int(k)] = [(date.fromisoformat(x["d0"]), date.fromisoformat(x["d1"]), x["s"]) for x in v]
    return out


def raw_on(raw, iid, d):
    return next((s for d0, d1, s in raw.get(iid, []) if d0 <= d < d1), None)


MONTHS = "FGHJKMNQUVXZ"
# CME holidays that fall on a Friday in the sample: crypto expiries move to
# the Thursday, which this rule does not model, so those weeks are skipped.
HOLIDAY_FRIDAYS = {date(2024, 3, 29), date(2025, 4, 18), date(2025, 7, 4), date(2026, 4, 3)}


def fridays(y, m):
    d = date(y, m, 1)
    d += timedelta(days=(4 - d.weekday()) % 7)
    out = []
    while d.month == m:
        out.append(d)
        d += timedelta(days=7)
    return out


def expiry_from_symbol(sym, today):
    """Expiry read from the CME symbol: W<n>E<M><Y> is the n-th Friday of that
    month, WM<M><Y> and the BTC futures the last Friday. Symbology listing
    dates cannot be used: CME hands an expired id straight to the next
    contract, so one id's listing runs across several expiries."""
    m = re.match(r"^(?:W([1-5])E|WM|BTC)([FGHJKMNQUVXZ])(\d)(?:\s|$)", sym or "")
    if not m:
        return None
    month = MONTHS.index(m.group(2)) + 1
    year = 2020 + int(m.group(3))
    if year < today.year - 1:                 # a one-digit year wraps each decade
        year += 10
    fr = fridays(year, month)
    if m.group(1):
        n = int(m.group(1))
        return fr[n - 1] if n <= len(fr) else None
    return fr[-1]


def coinbase_close(cache, t):
    """Close of Coinbase BTC-USD's one-minute candle that STARTS at t (UTC)."""
    key = t.strftime("%Y-%m-%dT%H:%M")
    if key in cache:
        return cache[key]
    if t + timedelta(minutes=1) > datetime.now(timezone.utc):   # an expiry still to come
        cache[key] = None
        return None
    s, e = t.strftime("%Y-%m-%dT%H:%M:%SZ"), (t + timedelta(minutes=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
    url = f"https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=60&start={s}&end={e}"
    for attempt in range(6):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "research-script"})
            rows = json.loads(urllib.request.urlopen(req, timeout=30).read())
            break
        except Exception:
            if attempt == 5:
                raise
            time.sleep(1.5 * 2 ** attempt)
    time.sleep(0.25)
    want = int(t.timestamp())
    val = next((float(r[4]) for r in rows if int(r[0]) == want), None)
    cache[key] = val
    return val


def expiry_utc(d):
    """4:00 pm London on day d, in UTC."""
    return datetime(d.year, d.month, d.day, 16, 0, tzinfo=LONDON).astimezone(timezone.utc)


def mid(q):
    return (q[0] + q[1]) / 2 if q and q[0] is not None and q[1] is not None else None


def nearest(strikes, x):
    return min(strikes, key=lambda k: (abs(k - x), k)) if strikes else None


def build_weeks(snap, fut_front, chains):
    """Per entry Friday: forward, chain for next Friday's expiry (strike -> {C,P: (bid, ask)})."""
    weeks, skips = [], {}
    for d in sorted(snap):
        exp = d + timedelta(days=7)
        F = fut_front.get(d)
        ch = chains.get((d, exp))
        why = None
        if exp in HOLIDAY_FRIDAYS:
            why = "expiry Friday is a CME holiday (moved to Thursday)"
        elif F is None:
            why = "no futures quote"
        elif not ch:
            why = "no weekly expiring 7 days later"
        if why:
            skips[why] = skips.get(why, 0) + 1
            continue
        weeks.append((d, exp, F, ch))
    return weeks, skips


def condor(F, ch, k1, k2, mode):
    """Credit, strikes and legs for one week; mode 'touch' (bid/ask) or 'mid'. None plus a reason if skipped."""
    both = [k for k, v in ch.items() if mid(v.get("C")) is not None and mid(v.get("P")) is not None]
    if not both:
        return None, "no strike with both sides quoted"
    katm = nearest(both, F)
    m = (mid(ch[katm]["C"]) + mid(ch[katm]["P"])) / (0.7979 * F)
    strikes = sorted(ch)
    sc, sp = nearest(strikes, F * (1 + k1 * m)), nearest(strikes, F * (1 - k1 * m))
    lc, lp = nearest(strikes, F * (1 + k2 * m)), nearest(strikes, F * (1 - k2 * m))
    if not (sp < F < sc and lp < sp and lc > sc):
        return None, "strikes collapse (move too small for the strike grid)"
    legs = [("C", sc, -1), ("P", sp, -1), ("C", lc, +1), ("P", lp, +1)]
    credit = 0.0
    for typ, k, sign in legs:
        q = ch[k].get(typ)
        if q is None:
            return None, "a leg has no record in the minute"
        if mode == "mid":
            px = mid(q)
        else:
            px = q[0] if sign < 0 else q[1]
        if px is None:
            return None, "a leg has no bid (sold) or no ask (bought)"
        credit += -sign * px
    return {"legs": legs, "credit": credit, "m": m, "katm": katm,
            "spread": sum((ch[k][t][1] - ch[k][t][0]) for t, k, _ in legs
                          if ch[k].get(t) and None not in ch[k][t])}, None


def straddle(F, ch, mode):
    both = [k for k, v in ch.items() if mid(v.get("C")) is not None and mid(v.get("P")) is not None]
    if not both:
        return None, "no strike with both sides quoted"
    k = nearest(both, F)
    c = mid(ch[k]["C"]) + mid(ch[k]["P"]) if mode == "mid" else ch[k]["C"][0] + ch[k]["P"][0]
    return {"legs": [("C", k, -1), ("P", k, -1)], "credit": c}, None


def payoff(legs, FT):
    v = 0.0
    for typ, k, sign in legs:
        v += sign * (max(FT - k, 0) if typ == "C" else max(k - FT, 0))
    return v


def stats(T):
    v = [x["pnl"] for x in T]
    n = len(v)
    if not n:
        return {"n": 0, "mean": 0, "t": 0, "worst": 0, "won": 0, "rom": 0}
    mean = sum(v) / n
    sd = math.sqrt(sum((x - mean) ** 2 for x in v) / (n - 1)) if n > 1 else 0
    risk = [x["maxloss"] for x in T if x.get("maxloss")]
    return {"n": n, "mean": mean, "t": mean / (sd / math.sqrt(n)) if sd else 0, "worst": min(v),
            "won": sum(1 for x in v if x > 0) / n, "rom": (sum(v) / sum(risk)) if risk else 0}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default="databento")
    ap.add_argument("--plumbing", action="store_true")
    ap.add_argument("--score", action="store_true")
    ap.add_argument("--options", default="BTC.OPT", help="option parents: BTC.OPT (full size) or the micro W1E.OPT,...,WM.OPT")
    a = ap.parse_args()
    parents = [p.strip() for p in a.options.split(",") if p.strip()]
    micro = parents != ["BTC.OPT"]
    FEE = FEE_MICRO if micro else FEE_FULL
    if not (a.plumbing or a.score):
        print("pass --plumbing or --score")
        return 2
    key = os.environ.get("DATABENTO_API_KEY")
    if not key:
        print("::error::DATABENTO_API_KEY is not set (needed for the free symbology lookup)")
        return 1
    import databento as db
    client = db.Historical(key)

    of = {}
    for p in parents:
        for d, path in files(a.dir, p.replace(".", "")):
            of.setdefault(d, []).append(path)
    of = sorted(of.items())
    ff = files(a.dir, "BTCFUT")
    print(f"CME WEEKLY BITCOIN CONDOR: {'SCORE' if a.score else 'PLUMBING'}; options {','.join(parents)} "
          f"({'micro, fee $' + str(FEE) + ' per BTC per leg' if micro else 'full size'}); {len(of)} option and {len(ff)} futures Fridays")
    start, end = "2024-01-01", "2026-12-02"   # Databento holds data to 2026-12-03; an option still listed then ends on a Tuesday and matches no entry Friday
    opt_last = {}
    for p in parents:
        try:
            for iid, sp in resolve_children(client, p, start, end).items():
                opt_last.setdefault(iid, []).extend(sp)
        except Exception as err:
            print(f"  {p}: symbology refused ({str(err)[:120]})")
    for iid in opt_last:
        opt_last[iid].sort()
    fut_last = resolve_children(client, "BTC.FUT", start, end)

    oq = {}
    for d, paths in of:
        q = {}
        for p in paths:
            q.update(last_quotes(db, p))
        oq[d] = q
    fq = {d: last_quotes(db, p) for d, p in ff}
    ids = set(i for q in oq.values() for i in q) | set(i for q in fq.values() for i in q)
    raw = resolve_raw(client, ids, start, end)
    print(f"  instruments with a record: {len(ids)}; raw symbols resolved: {len(raw)}")
    d0_, q0_ = next(iter(oq.items()))
    print(f"  example option symbols on {d0_}: {[raw_on(raw, i, d0_) for i in list(q0_)[:6]]}")
    d1_, q1_ = next(iter(fq.items()))
    print(f"  example futures symbols on {d1_}: {[raw_on(raw, i, d1_) for i in list(q1_)[:6]]}")

    # Expiry weekday of the options: how 'last listed day' lands.
    wd = {}
    for d, q in oq.items():
        for i in q:
            s_ = raw_on(raw, i, d)
            ll = expiry_from_symbol(s_, d) if s_ else None
            if ll:
                wd[ll.strftime("%a")] = wd.get(ll.strftime("%a"), 0) + 1
    print(f"  option records by weekday of expiry: {dict(sorted(wd.items(), key=lambda x: -x[1]))}")

    # Front future each Friday: an outright (no '-') with the nearest last listed day on or after it.
    fut_front = {}
    for d, q in fq.items():
        cands = []
        for i in q:
            r_ = raw_on(raw, i, d)
            ll = expiry_from_symbol(r_, d) if r_ and re.fullmatch(r"BTC[FGHJKMNQUVXZ]\d", r_) else None
            if ll and ll >= d and mid(q[i]) is not None:
                cands.append((ll, i))
        if cands:
            fut_front[d] = (min(cands)[1], mid(q[min(cands)[1]]))
    # Option chains per (entry Friday, expiry day)
    chains, unparsed = {}, 0
    for d, q in oq.items():
        for i, bq in q.items():
            s = raw_on(raw, i, d)
            mt = OPT_RE.search(s) if s else None
            ll = expiry_from_symbol(s, d) if mt and last_listed(opt_last, i, d) else None
            if not mt or not ll:
                unparsed += 1
                continue
            ch = chains.setdefault((d, ll), {})
            ch.setdefault(float(mt.group(2)), {})[mt.group(1)] = bq
    print(f"  option records not parsed as a single call or put: {unparsed}")
    # Shape only (symbols and dates, no prices): which roots expire how far out.
    roots, ahead = {}, {}
    for d, q in oq.items():
        for i in q:
            s_ = raw_on(raw, i, d)
            ll = expiry_from_symbol(s_, d) if s_ and OPT_RE.search(s_) and last_listed(opt_last, i, d) else None
            if ll:
                r_ = s_.split(" ")[0]
                roots[r_[:-2] if len(r_) > 2 else r_] = roots.get(r_[:-2] if len(r_) > 2 else r_, 0) + 1
                ahead[(ll - d).days] = ahead.get((ll - d).days, 0) + 1
    print(f"  option roots (symbol less its month code): {dict(sorted(roots.items(), key=lambda x: -x[1])[:15])}")
    print(f"  days from snapshot to expiry: {dict(sorted(ahead.items())[:30])}")
    last_d = max(oq)
    ex = {}
    for i in oq[last_d]:
        s_ = raw_on(raw, i, last_d)
        ll = expiry_from_symbol(s_, last_d) if s_ and OPT_RE.search(s_) and last_listed(opt_last, i, last_d) else None
        if ll:
            ex.setdefault((s_.split(" ")[0], str(ll)), 0)
            ex[(s_.split(" ")[0], str(ll))] += 1
    print(f"  on {last_d}: {sorted(ex.items(), key=lambda x: x[0][1])}")
    weeks, skips = build_weeks(oq, {d: v[1] for d, v in fut_front.items()}, chains)
    usable, why = [], dict(skips)
    for d, exp, F, ch in weeks:
        c, r = condor(F, ch, 1, 2, "touch")
        if c:
            usable.append(d)
        else:
            why[r] = why.get(r, 0) + 1
    print(f"  Fridays with a weekly expiring 7 days later: {len(weeks)}; with all four legs quoted: {len(usable)}")
    print(f"  skipped: {why}")
    cb = {}
    exps = sorted(set(exp for _, exp, _, _ in weeks))
    miss = [e for e in exps if coinbase_close(cb, expiry_utc(e) - timedelta(minutes=1)) is None
            or coinbase_close(cb, datetime(e.year, e.month, e.day, 14, 45, tzinfo=timezone.utc)) is None]
    print(f"  expiry Fridays: {len(exps)}; missing a Coinbase price: {len(miss)} {miss[:5]}")
    ok = len(usable) >= 100
    print("PLUMBING: clears" if ok else "PLUMBING FAILS (needs 100 usable Fridays)")
    if a.plumbing or not ok:
        return 0 if a.plumbing else 1

    def settle(exp):
        cb_exp = coinbase_close(cb, expiry_utc(exp) - timedelta(minutes=1))
        cb_1445 = coinbase_close(cb, datetime(exp.year, exp.month, exp.day, 14, 45, tzinfo=timezone.utc))
        ff_ = fut_front.get(exp)
        if cb_exp is None or cb_1445 is None:
            return None
        ratio = ff_[1] / cb_1445 if ff_ else 1.0
        return cb_exp * ratio

    def run(build, fee_leg=None):
        out, skipped = [], {}
        for d, exp, F, ch in weeks:
            c, r = build(F, ch)
            if not c:
                skipped[r] = skipped.get(r, 0) + 1
                continue
            FT = settle(exp)
            if FT is None:
                skipped["no settlement price"] = skipped.get("no settlement price", 0) + 1
                continue
            fee = (FEE if fee_leg is None else fee_leg) * len(c["legs"])
            pnl = c["credit"] + payoff(c["legs"], FT) - fee
            ks = {(t, s): k for t, k, s in c["legs"]}
            width = max(ks.get(("C", 1), 0) - ks.get(("C", -1), 0), ks.get(("P", -1), 0) - ks.get(("P", 1), 0))
            out.append({"d": d, "pnl": pnl, "credit": c["credit"], "maxloss": (width - c["credit"] + fee) if width > 0 else None,
                        "spread": c.get("spread"), "F": F})
        return out, skipped

    def row(label, T):
        s = stats(T)
        return (f"  {label:40s} {s['n']:4d}  ${s['mean']:9.2f}  t {s['t']:6.2f}  won {100 * s['won']:5.1f}%  "
                f"worst ${s['worst']:10.2f} ({(-s['worst'] / s['mean']) if s['mean'] > 0 else float('nan'):6.1f} avg weeks)  "
                f"{100 * s['rom']:6.2f}% of max loss")
    head = f"  {'':40s} {'n':>4s}  {'per BTC':>10s}  {'t':>8s}  {'won':>9s}  worst"
    P, ps = run(lambda F, ch: condor(F, ch, 1, 2, "touch"))
    h = len(P) // 2
    s, s1, s2 = stats(P), stats(P[:h]), stats(P[h:])
    print("\nTHE PRIMARY: sell the 1-sigma / buy the 2-sigma weekly condor, bid/ask, held to expiry; dollars per bitcoin")
    print(head)
    print(row("rule", P))
    print(row(f"  first half (to {P[h - 1]['d']})", P[:h]))
    print(row(f"  second half (from {P[h]['d']})", P[h:]))
    print(f"  skipped: {ps}")
    pass_ = s["n"] >= 100 and s["mean"] > 0 and s["t"] >= 2 and s1["mean"] > 0 and s2["mean"] > 0
    worst_n = (-s["worst"] / s["mean"]) if s["mean"] > 0 else float("inf")
    print(f"VERDICT: {'PASS' if pass_ else 'FAIL'}  (${s['mean']:.2f} per BTC a week, t {s['t']:.2f}; halves ${s1['mean']:.2f} / ${s2['mean']:.2f}; "
          f"{s['n']} trades; worst week ${s['worst']:.2f}{f', {worst_n:.1f} average weeks' if s['mean'] > 0 else ''})")
    if pass_ and worst_n > 52:
        print("  but the worst week erases more than 52 average weeks: recorded as not worth selling")

    print("\nREFERENCE ONLY (never a second chance)")
    print(head)
    print(row("at mid prices", run(lambda F, ch: condor(F, ch, 1, 2, "mid"))[0]))
    if micro:
        print(row(f"at the full-size fee (${FEE_FULL} per BTC a leg)", run(lambda F, ch: condor(F, ch, 1, 2, "touch"), FEE_FULL)[0]))
    print(row("wings at 3 sigma", run(lambda F, ch: condor(F, ch, 1, 3, "touch"))[0]))
    print(row("sold at 0.5 sigma, wings 2", run(lambda F, ch: condor(F, ch, 0.5, 2, "touch"))[0]))
    print(row("sold at 1.5 sigma, wings 3", run(lambda F, ch: condor(F, ch, 1.5, 3, "touch"))[0]))
    print(row("naked short straddle at the money (bid)", run(lambda F, ch: straddle(F, ch, "touch"))[0]))
    for y in sorted(set(x["d"].year for x in P)):
        print(row(f"  {y}", [x for x in P if x["d"].year == y]))
    sp = [x["spread"] / x["credit"] for x in P if x.get("spread") and x["credit"] > 0]
    if sp:
        sp.sort()
        print(f"\n  four legs' quoted spreads as a share of the credit: median {100 * sp[len(sp) // 2]:.0f}%, "
              f"quartiles {100 * sp[len(sp) // 4]:.0f}% / {100 * sp[3 * len(sp) // 4]:.0f}%")
    cr = sorted(x["credit"] for x in P)
    print(f"  credit per BTC: median ${cr[len(cr) // 2]:.0f}; forward median ${sorted(x['F'] for x in P)[len(P) // 2]:.0f}")
    print("\nUpper bound: a quote at 14:45 is not depth, and the micro contract may be quoted wider.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
