#!/usr/bin/env python3
"""Kalshi home-value ladders (Zillow ZHVI) against a free-data forecast: a
FORWARD paper record (plan: docs/research/home-values-plan.md).

  python3 scripts/hv.py calibrate            # forecast error on Zillow's file only
  python3 scripts/hv.py plumbing             # terms and Zillow join, no prices
  python3 scripts/hv.py paper --state=DIR    # one daily pass: snapshot, enter, settle
  python3 scripts/hv.py score --state=DIR    # the record so far
  python3 scripts/hv.py pull|push --state=DIR  # the private copy (stream-archive/hv/)

`calibrate` and `plumbing` read no Kalshi price. `paper` writes Kalshi books
into DIR, which the workflow keeps in the PRIVATE stream-archive bucket:
recorded Kalshi data is never committed. Research code never loads
/etc/marketslap/env.
"""
import csv, io, json, math, os, re, sys, time
from datetime import datetime, timezone
from statistics import mean

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pdl import KALSHI, get, jget, phi, book, load_jsonl, append_jsonl, ym_add, ym_diff, MON, _sb  # noqa: E402

ZILLOW = "https://files.zillowstatic.com/research/public_csvs/zhvi/"
STATE_CSV = "State_zhvi_uc_sfr_tier_0.33_0.67_sm_sa_month.csv"
METRO_CSV = "Metro_zhvi_uc_sfr_tier_0.33_0.67_sm_sa_month.csv"   # holds the United States row (102001)

# Frozen by the plan (2026-12-14); do not tune on the record.
FROZEN = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "hv-sigma.json")))["series"]
ACC = 0.5              # weight on the change in monthly growth
EDGE = 0.05            # model probability minus (ask + fee), per contract
PRIMARY_H = 1
SEEN_BEFORE_PLAN = set()   # no Kalshi price was read before the plan was committed


def kget(url, tries=7):
    """Kalshi GET with a longer back-off than pdl's: 51 series in a row draw 429s."""
    for i in range(tries):
        try:
            return jget(url)
        except RuntimeError as e:
            if i == tries - 1:
                raise
            time.sleep(min(60, 4 * 2 ** i))


def zillow():
    """{region_id: {(y, m): value}} and the latest month in the file."""
    out, latest = {}, None
    for name, only in ((STATE_CSV, None), (METRO_CSV, "102001")):
        rows = list(csv.reader(io.StringIO(get(ZILLOW + name).decode())))
        h = rows[0]
        if h[:5] != ["RegionID", "SizeRank", "RegionName", "RegionType", "StateName"]:
            raise RuntimeError(f"{name}: header changed: {h[:6]}")
        months = [(int(d[:4]), int(d[5:7])) for d in h[5:]]
        latest = months[-1] if latest is None else min(latest, months[-1])
        for r in rows[1:]:
            if only and r[0] != only:
                continue
            out[r[0]] = {ym: float(v) for ym, v in zip(months, r[5:]) if v}
    want = {v["region_id"] for v in FROZEN.values()}
    if not want <= set(out):
        raise RuntimeError(f"Zillow file lacks regions {sorted(want - set(out))}")
    return out, latest


def forecast(series, latest, target):
    """Log forecast of month `target` from the file through `latest`."""
    H = ym_diff(target, latest)
    v = series
    L1, L2 = ym_add(latest, -1), ym_add(latest, -2)
    if H < 1 or not all(k in v for k in (latest, L1, L2)):
        return None, H
    g = math.log(v[latest] / v[L1])
    a = g - math.log(v[L1] / v[L2])
    return math.log(v[latest]) + sum(g + ACC * a * j for j in range(1, H + 1)), H


def fee(p, mult):  # Kalshi quadratic taker fee, one contract, direct-account precision
    return math.ceil(0.07 * mult * p * (1 - p) * 10000 - 1e-9) / 10000


def event_month(ev):
    m = re.search(r"-\d\d([A-Z]{3})(\d\d)(?:[A-Z]*)$", ev)   # KXCASTATEHOME-31DEC26, -31DEC26CMP
    return (2000 + int(m.group(2)), MON[m.group(1)]) if m else None


def region_of(m):
    g = re.search(r"Zillow region ID (\d+)", m.get("rules_primary") or "")
    return g.group(1) if g else None


def calibrate():
    z, latest = zillow()
    print(f"Zillow file through {latest}")
    for H in (1, 2):
        e = []
        for s, fr in FROZEN.items():
            v = z[fr["region_id"]]
            for t in sorted(v):
                if t < (2023, 1) or t > latest:
                    continue
                f, h = forecast(v, ym_add(t, -H), t)
                if f is not None:
                    e.append(math.log(v[t]) - f)
        print(f"H={H}: {len(e)} forecasts, RMSE {100 * math.sqrt(sum(x * x for x in e) / len(e)):.3f}%")


def open_markets(series):
    ms = kget(f"{KALSHI}/markets?series_ticker={series}&status=open&limit=200").get("markets", [])
    time.sleep(0.8)
    return ms


def plumbing():
    z, latest = zillow()
    print(f"Zillow file through {latest}, {len(z)} regions")
    n_ev = n_k = bad = 0
    for s, fr in sorted(FROZEN.items()):
        ms = open_markets(s)
        for ev in sorted({m["event_ticker"] for m in ms}):
            mm = [m for m in ms if m["event_ticker"] == ev]
            rid = {region_of(m) for m in mm}
            target = event_month(ev)
            f, H = forecast(z[fr["region_id"]], latest, target)
            ks = sorted(float(m["floor_strike"]) for m in mm if m.get("strike_type") == "greater")
            ok = rid == {fr["region_id"]} and f is not None and ks and ks[0] <= math.exp(f) * 1.03 and ks[-1] >= math.exp(f) * 0.97
            bad += not ok
            n_ev += 1; n_k += len(ks)
            if not ok:
                print(f"CHECK {ev}: regions {rid} vs {fr['region_id']}, target {target}, H {H}, "
                      f"forecast {math.exp(f) if f else None}, strikes {ks[:1]}..{ks[-1:]}")
    print(f"{n_ev} open events, {n_k} strikes, {bad} needing a look")


def paper(state):
    os.makedirs(state, exist_ok=True)
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    E, S = os.path.join(state, "entries.jsonl"), os.path.join(state, "settled.jsonl")
    entries = load_jsonl(E)
    entered = {(r["event"], r["h"]) for r in entries}
    settled = {r["ticker"] for r in load_jsonl(S)}

    # 1. Snapshot Zillow's file (first print versus later prints is measured from these).
    z, latest = zillow()
    append_jsonl(os.path.join(state, "zillow_snapshots.jsonl"), [{
        "at": now, "latest": f"{latest[0]}-{latest[1]:02d}",
        "values": {fr["region_id"]: {f"{y}-{m:02d}": round(v[(y, m)], 2) for (y, m) in sorted(v)[-6:]}
                   for fr in FROZEN.values() for v in [z[fr["region_id"]]]}}])

    # 2. Enter each open event once per horizon (1 = primary, 2 = reference).
    new = []
    for s, fr in sorted(FROZEN.items()):
        ms = open_markets(s)
        if not ms:
            continue
        mult = float(kget(f"{KALSHI}/series/{s}")["series"].get("fee_multiplier") or 1)
        time.sleep(0.3)
        for ev in sorted({m["event_ticker"] for m in ms}):
            target = event_month(ev)
            if target is None:
                print(f"{ev}: cannot read the target month"); continue
            f, H = forecast(z[fr["region_id"]], latest, target)
            if f is None or H not in (1, 2) or (ev, H) in entered:
                continue
            sigma = FROZEN[s]["sigma"][str(H)]
            for m in sorted((m for m in ms if m["event_ticker"] == ev), key=lambda m: m["ticker"]):
                k = m.get("floor_strike")
                if m.get("strike_type") != "greater" or k is None:
                    continue
                if region_of(m) != fr["region_id"]:
                    raise RuntimeError(f"{m['ticker']}: region {region_of(m)}, frozen {fr['region_id']}")
                p = 1 - phi((math.log(float(k)) - f) / sigma)
                for i in range(7):
                    try:
                        b = book(m["ticker"]); break
                    except RuntimeError:
                        if i == 6:
                            raise
                        time.sleep(min(60, 4 * 2 ** i))
                time.sleep(0.4)
                side = None
                if b["yes_ask"] is not None and p - b["yes_ask"] - fee(b["yes_ask"], mult) >= EDGE:
                    side, price = "yes", b["yes_ask"]
                elif b["no_ask"] is not None and (1 - p) - b["no_ask"] - fee(b["no_ask"], mult) >= EDGE:
                    side, price = "no", b["no_ask"]
                new.append({"at": now, "event": ev, "ticker": m["ticker"], "strike": float(k), "h": H,
                            "target": f"{target[0]}-{target[1]:02d}", "latest": f"{latest[0]}-{latest[1]:02d}",
                            "forecast": round(math.exp(f), 1), "sigma": sigma, "model_p": round(p, 4),
                            "book": b, "side": side, "price": price if side else None,
                            "fee": fee(price, mult) if side else None, "close_time": m.get("close_time"),
                            "scored": ev not in SEEN_BEFORE_PLAN})
            print(f"{ev}: H={H} forecast {math.exp(f):,.0f}, "
                  f"{sum(1 for r in new if r['event'] == ev and r['h'] == H and r['side'])} paper trades")
    append_jsonl(E, new)

    # 3. Settle, once Kalshi's own expected settlement can have passed.
    done = []
    for r in entries + new:
        if r["ticker"] in settled or (r.get("target") or "9999") >= now[:7]:
            continue
        m = kget(f"{KALSHI}/markets/{r['ticker']}").get("market", {})
        time.sleep(0.3)
        if m.get("result") in ("yes", "no"):
            done.append({"at": now, "ticker": r["ticker"], "event": r["event"], "result": m["result"]})
            settled.add(r["ticker"])
    append_jsonl(S, done)
    print(f"Zillow through {latest}; entered {len(new)} strikes "
          f"({sum(1 for r in new if r['side'])} paper trades), settled {len(done)}")


# ---------------------------------------------------------------- storage
BUCKET, PREFIX = "stream-archive", "hv/"
STATE_FILES = ("entries.jsonl", "settled.jsonl", "zillow_snapshots.jsonl")


def remote_sizes():
    st, body = _sb(f"object/list/{BUCKET}", json.dumps({"prefix": PREFIX, "limit": 100}).encode(),
                   {"Content-Type": "application/json"})
    if st != 200:
        sys.exit(f"list {PREFIX}: {st} {body[:200]!r}")
    return {e["name"]: (e.get("metadata") or {}).get("size") for e in json.loads(body) if e.get("id")}


def sync(mode, state):
    os.makedirs(state, exist_ok=True)
    remote = remote_sizes()
    if mode == "pull":
        for name in remote:
            st, body = _sb(f"object/authenticated/{BUCKET}/{PREFIX}{name}")
            if st != 200:
                sys.exit(f"download {name}: {st}")
            open(os.path.join(state, name), "wb").write(body)
        print(f"pulled {len(remote)} files")
        return
    for name in STATE_FILES:
        path = os.path.join(state, name)
        if not os.path.exists(path):
            continue
        st, body = _sb(f"object/{BUCKET}/{PREFIX}{name}", open(path, "rb").read(),
                       {"Content-Type": "text/plain", "x-upsert": "true"})
        if st not in (200, 201):
            sys.exit(f"upload {name}: {st} {body[:200]!r}")
    after = remote_sizes()
    bad = [n for n in STATE_FILES if os.path.exists(os.path.join(state, n))
           and after.get(n) != os.path.getsize(os.path.join(state, n))]
    if bad:
        sys.exit(f"not in Storage at full size after upload: {bad}")
    print(f"pushed; Storage holds {sorted(after)}")


def score(state):
    res = {r["ticker"]: r["result"] for r in load_jsonl(os.path.join(state, "settled.jsonl"))}
    rows = load_jsonl(os.path.join(state, "entries.jsonl"))
    for H in (PRIMARY_H, 2):
        by_month, by_ev = {}, {}
        for r in rows:
            if r["h"] != H or not r["side"] or not r["scored"] or r["ticker"] not in res:
                continue
            x = (1.0 if res[r["ticker"]] == r["side"] else 0.0) - r["price"] - r["fee"]
            by_month.setdefault(r["target"], []).append(x)
            by_ev.setdefault(r["event"], []).append(x)
        trades = [x for v in by_month.values() for x in v]
        evm = [mean(v) for v in by_ev.values()]
        t = (mean(evm) / (math.sqrt(sum((x - mean(evm)) ** 2 for x in evm) / (len(evm) - 1)) / math.sqrt(len(evm)))
             if len(evm) > 2 and len(set(evm)) > 1 else float("nan"))
        label = "PRIMARY (H=1)" if H == PRIMARY_H else "reference (H=2)"
        months = ", ".join(f"{k} {100 * mean(v):+.2f}c n={len(v)}" for k, v in sorted(by_month.items()))
        print(f"{label}: {len(by_month)} target months, {len(by_ev)} events, {len(trades)} trades, "
              f"{(100 * mean(trades)) if trades else float('nan'):+.2f}c a contract, event-clustered t {t:.2f}"
              + (f"; by month: {months}" if months else ""))
    pending = sum(1 for r in rows if r["side"] and r["ticker"] not in res)
    print(f"open paper trades awaiting settlement: {pending}")


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    opt = {a.split("=")[0][2:]: a.split("=", 1)[1] for a in sys.argv[2:] if a.startswith("--") and "=" in a}
    state = opt.get("state", "hv-state")
    if mode == "calibrate":
        calibrate()
    elif mode == "plumbing":
        plumbing()
    elif mode == "paper":
        paper(state)
    elif mode in ("pull", "push"):
        sync(mode, state)
    elif mode == "score":
        score(state)
    else:
        print(__doc__); sys.exit(2)
