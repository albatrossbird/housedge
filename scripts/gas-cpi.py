"""Kalshi gasoline CPI ladder vs a forecast from EIA pump prices.
docs/research/gas-cpi-plan.md fixes every choice below before the data.

  python3 -I scripts/gas-cpi.py --plumbing   data checks, no Kalshi price compared
  python3 -I scripts/gas-cpi.py --score

Public reads only (DBnomics' BLS mirror, EIA's weekly history file, Kalshi
markets and hourly candles). Cached under .gascpi-cache/ (gitignored):
recorded Kalshi data is never committed. Needs pandas and xlrd.
"""
import json, math, os, sys, time, urllib.request, urllib.error
from datetime import datetime, timedelta, timezone
import numpy as np
import pandas as pd

ARGS = set(sys.argv[1:])
CACHE = ".gascpi-cache"
os.makedirs(os.path.join(CACHE, "candles"), exist_ok=True)
UA = {"User-Agent": "research-script/1.0"}
KB = "https://api.elections.kalshi.com/trade-api/v2"
SERIES = "KXUSGASCPI"
EIA_URL = "https://www.eia.gov/dnav/pet/hist_xls/EMM_EPM0_PTE_NUS_DPGw.xls"
DBN = "https://api.db.nomics.world/v22/series/BLS/cu/{}?observations=1&format=json"
SA_ID, NSA_ID = "CUSR0000SETB01", "CUUR0000SETB01"
FIT = ("2000-01", "2019-12")
OOS = ("2020-01", "2026-02")
SIG_FLOOR, SIG_MULT = 0.005, 1.5
EDGE, QTY = 0.05, 10
MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]

_next = [0.0]
def get(url, binary=False):
    for i in range(8):
        w = _next[0] - time.time()
        if w > 0: time.sleep(w)
        _next[0] = max(time.time(), _next[0]) + 0.22
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                b = r.read()
                return b if binary else json.loads(b)
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            if e.code == 429 or e.code >= 500:
                ra = e.headers.get("Retry-After")
                time.sleep(float(ra) if ra and ra.isdigit() else 1.5 * 2 ** i); continue
            raise
        except (urllib.error.URLError, TimeoutError):
            time.sleep(2 ** i)
    raise RuntimeError(f"GET {url[:120]}: still failing after 8 tries")

def cached(name, fn):
    f = os.path.join(CACHE, name)
    if os.path.exists(f):
        with open(f, "rb") as h: return h.read()
    b = fn()
    with open(f + ".tmp", "wb") as h: h.write(b)
    os.replace(f + ".tmp", f)
    return b

def ts(s): return int(datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp())

# ---------- sources ----------
def dbnomics(sid):
    d = json.loads(cached(f"{sid}.json", lambda: get(DBN.format(sid), binary=True)))
    doc = d["series"]["docs"][0]
    s = pd.Series([float(v) if v not in (None, "NA") else np.nan for v in doc["value"]],
                  index=pd.PeriodIndex(doc["period"], freq="M"))
    return s.dropna()

# DBnomics' mirror stops at 2025-01 (plumbing, 2026-12-17), so the index is
# read from BLS's own data table, and the mirror is only a cross-check.
def bls(sid):
    import io
    vals = {}
    for y0, y1 in ((1999, 2012), (2013, 2026)):
        url = f"https://data.bls.gov/timeseries/{sid}?output_view=data&include_graphs=false&from_year={y0}&to_year={y1}"
        h = cached(f"{sid}-{y0}.html", lambda: get(url, binary=True)).decode("utf8", "replace")
        t = [x for x in pd.read_html(io.StringIO(h)) if "Year" in x.columns and "Jan" in x.columns][0]
        for _, r in t.iterrows():
            for k, mo in enumerate(MON):
                v = r.get(mo.capitalize())
                try:
                    v = float(str(v).replace("(P)", "").strip())
                except ValueError:
                    continue
                if not math.isnan(v): vals[pd.Period(year=int(r["Year"]), month=k + 1, freq="M")] = v
    return pd.Series(vals).sort_index()

def eia_weekly():
    b = cached("eia.xls", lambda: get(EIA_URL, binary=True))
    import io; df = pd.read_excel(io.BytesIO(b), sheet_name="Data 1", skiprows=2)
    df.columns = ["date", "price"]
    df = df.dropna()
    df["date"] = pd.to_datetime(df["date"])
    return df.set_index("date")["price"].astype(float)

def kalshi_markets():
    # live list plus Kalshi's historical archive (markets settled before its cutoff)
    def fetch():
        out = []
        for path in ("/markets", "/historical/markets"):
            cur = ""
            for _ in range(20):
                r = get(f"{KB}{path}?series_ticker={SERIES}&limit=1000" + (f"&cursor={cur}" if cur else "")) or {}
                out += r.get("markets", [])
                cur = r.get("cursor")
                if not cur or not r.get("markets"): break
        return json.dumps(out).encode()
    ms = json.loads(cached("markets2.json", fetch))
    seen, keep = set(), []
    for m in ms:
        if m["ticker"] in seen: continue
        seen.add(m["ticker"])
        if m.get("status") in ("finalized", "settled") and m.get("result") in ("yes", "no"): keep.append(m)
    return keep

def event_month(ev):
    # KXUSGASCPI-26APR10 -> reference month = release month - 1 = 2026-03
    t = ev.split("-")[1]
    y, mo = 2000 + int(t[:2]), MON.index(t[2:5]) + 1
    return pd.Period(year=y, month=mo, freq="M") - 1

def hourly(m):
    t = m["ticker"]
    def fetch():
        s, e = ts(m["open_time"]), ts(m["close_time"])
        base = f"/series/{SERIES}/markets/{t}/candlesticks?start_ts={s}&end_ts={e}&period_interval=60"
        d = get(KB + base)
        if not d or not d.get("candlesticks"):
            d = get(f"{KB}/historical/markets/{t}/candlesticks?start_ts={s}&end_ts={e}&period_interval=60") or {}
        out = []
        for k in d.get("candlesticks", []):
            def dol(o):
                if not isinstance(o, dict): return None
                v = o.get("close_dollars", o.get("close"))
                try:
                    v = float(v)
                except (TypeError, ValueError):
                    return None
                return v / 100 if v > 1.0001 else v
            out.append([k["end_period_ts"], dol(k.get("yes_bid")), dol(k.get("yes_ask"))])
        return json.dumps(out).encode()
    return json.loads(cached(os.path.join("candles", f"{t}.json"), fetch))

def fee(p, n=QTY, mult=1.0):
    if p is None or p <= 0 or p >= 1: return 0.0
    raw = n * 0.07 * mult * p * (1 - p)
    return math.ceil(round(raw / 0.0001, 6)) * 0.0001

# ---------- forecast ----------
def monthly_pump(w):
    return w.groupby(w.index.to_period("M")).mean()

def fit(sa, pump):
    df = pd.DataFrame({"y": np.log(sa).diff(), "x": np.log(pump).diff()}).dropna()
    tr = df.loc[FIT[0]:FIT[1]]
    X = np.column_stack([tr["x"]] + [(tr.index.month == k).astype(float) for k in range(1, 13)])
    coef, *_ = np.linalg.lstsq(X, tr["y"].values, rcond=None)
    return coef[0], coef[1:]

def predict(b, s, sa_prev, pump_m, pump_prev, month):
    return math.exp(math.log(sa_prev) + b * (math.log(pump_m) - math.log(pump_prev)) + s[month - 1])

def phi(z): return 0.5 * (1 + math.erf(z / math.sqrt(2)))

def main():
    sa, nsa, w = bls(SA_ID), bls(NSA_ID), eia_weekly()
    pump = monthly_pump(w)
    print(f"SA {sa.index[0]}..{sa.index[-1]} ({len(sa)})  NSA {nsa.index[0]}..{nsa.index[-1]}  EIA weekly {w.index[0].date()}..{w.index[-1].date()} ({len(w)})")
    dn = dbnomics(SA_ID)
    both = sa.index.intersection(dn.index)
    print(f"BLS table vs DBnomics mirror, SA: {len(both)} common months, max abs diff {float((sa[both] - dn[both]).abs().max()):.3f}")
    gaps = [p for p in pd.period_range("1999-01", sa.index[-1], freq="M") if p not in sa.index]
    print(f"SA months missing 1999..end: {gaps}")
    b, s = fit(sa, pump)
    errs = []
    for p in pd.period_range(OOS[0], OOS[1], freq="M"):
        if p in sa.index and p - 1 in sa.index and p in pump.index and p - 1 in pump.index:
            f = predict(b, s, sa[p - 1], pump[p], pump[p - 1], p.month)
            errs.append(math.log(sa[p]) - math.log(f))
    rmse = float(np.sqrt(np.mean(np.square(errs))))
    sigma = max(SIG_FLOOR, SIG_MULT * rmse)
    print(f"fit {FIT[0]}..{FIT[1]}: b={b:.3f}  seasonal terms {min(s):+.4f}..{max(s):+.4f}")
    print(f"out of sample {OOS[0]}..{OOS[1]}: n={len(errs)} RMSE={rmse:.4%} mean={np.mean(errs):+.4%}  sigma={sigma:.4%}")
    if not (0.5 <= b <= 1.5) or rmse > 0.03:
        print("STOP: forecast gate failed (b outside 0.5-1.5 or RMSE over 3%)"); return

    ms = kalshi_markets()
    evs = {}
    for m in ms: evs.setdefault(m["event_ticker"], []).append(m)
    print(f"Kalshi: {len(ms)} settled markets in {len(evs)} events")
    mism, rows = 0, []
    for ev in sorted(evs, key=lambda e: event_month(e)):
        mm = evs[ev]; ref = event_month(ev)
        ks = sorted((float(m["floor_strike"]), m["result"]) for m in mm if m.get("floor_strike") is not None)
        ys = [k for k, r in ks if r == "yes"]; ns = [k for k, r in ks if r == "no"]
        lo, hi = (max(ys) if ys else -1e9), (min(ns) if ns else 1e9)
        val = sa.get(ref)
        ok = val is not None and lo < val <= hi + 1e-9
        mism += 0 if ok else 1
        # decision time: 18:00 UTC the day after the month's last Monday
        mondays = [d for d in w.index if d.to_period("M") == ref]
        dec = (max(mondays) + timedelta(days=1)).replace(hour=18).tz_localize("UTC") if mondays else None
        rows.append((ev, ref, mm, val, lo, hi, ok, dec, mondays))
        print(f"  {ev}  ref {ref}  strikes {len(ks)}  settled between {lo:g} and {hi:g}  BLS SA now {val}  {'ok' if ok else 'MISMATCH'}  last Monday {max(mondays).date() if mondays else None}")
    print(f"settlement basis mismatches: {mism} (stop if more than 1)")
    if mism > 1:
        print("STOP: settlement basis"); return

    # candles near the decision
    cov = []
    for ev, ref, mm, val, lo, hi, ok, dec, mondays in rows:
        d = int(dec.timestamp()); have = 0
        for m in mm:
            c = hourly(m)
            q = [k for k in c if d - 6 * 3600 <= k[0] <= d and k[1] is not None and k[2] is not None]
            have += 1 if q else 0
        cov.append((ev, have, len(mm)))
    print("markets with a two-sided candle in the 6 hours before the decision:", ", ".join(f"{e.split('-')[1]} {h}/{n}" for e, h, n in cov))
    if "--plumbing" in ARGS: return

    def run(dec_of, edge=EDGE, sig=sigma, label=""):
        trades = []
        for ev, ref, mm, val, lo, hi, ok, dec, mondays in rows:
            dt = dec_of(ref, dec, mm)
            if dt is None: continue
            d = int(dt.timestamp())
            known = w[w.index.tz_localize("UTC") + timedelta(hours=17) <= dt]
            month_obs = known[known.index.to_period("M") == ref]
            if not len(month_obs): continue
            pm = month_obs.mean() if dt >= dec else (month_obs.sum() + month_obs.iloc[-1] * (len([x for x in w.index if x.to_period('M') == ref]) - len(month_obs))) / len([x for x in w.index if x.to_period('M') == ref])
            prev_known = ref - 1
            if prev_known not in sa.index: continue
            f = predict(b, s, sa[prev_known], pm, pump[ref - 1], ref.month)
            for m in mm:
                K = float(m["floor_strike"])
                c = [k for k in hourly(m) if d - 6 * 3600 <= k[0] <= d]
                if not c: continue
                _, bid, ask = c[-1]
                if bid is None or ask is None or bid <= 0 or ask >= 1: continue
                P = 1 - phi((math.log(K) - math.log(f)) / sig)
                win_yes = m["result"] == "yes"
                ey = P - ask - fee(ask) / QTY
                nask = 1 - bid
                en = (1 - P) - nask - fee(nask) / QTY
                if ey >= edge:
                    pnl = (1 if win_yes else 0) - ask - fee(ask) / QTY; side = "YES"
                elif en >= edge:
                    pnl = (0 if win_yes else 1) - nask - fee(nask) / QTY; side = "NO"
                else: continue
                trades.append((ev, K, side, pnl, f))
        return trades

    def report(name, tr):
        if not tr:
            print(f"{name}: 0 trades"); return
        df = pd.DataFrame(tr, columns=["ev", "K", "side", "pnl", "f"])
        g = df.groupby("ev")["pnl"]
        evm = g.sum() / g.count()
        n_ev = len(evm)
        mean = df["pnl"].mean()
        # event-clustered t
        resid = df["pnl"] - mean
        cl = resid.groupby(df["ev"]).sum()
        se = math.sqrt((cl ** 2).sum()) / len(df) * math.sqrt(n_ev / max(1, n_ev - 1))
        t = mean / se if se > 0 else float("nan")
        pos = int((g.sum() > 0).sum())
        print(f"{name}: {len(df)} trades in {n_ev} events, mean {mean*100:+.2f}c a contract after fees, t {t:+.2f} (event-clustered), positive events {pos}/{n_ev}, total ${df['pnl'].sum()*QTY:+.2f} at {QTY} a trade, YES {int((df.side=='YES').sum())} / NO {int((df.side=='NO').sum())}")
        return df, t, pos, n_ev

    prim = run(lambda ref, dec, mm: dec)
    r = report("PRIMARY (day after last Monday, edge 5c)", prim)
    if r:
        df, t, pos, n_ev = r
        passed = df["pnl"].mean() > 0 and t >= 2 and pos >= 6 and len(df) >= 40
        print("BAR:", "PASS" if passed else "FAIL", f"(needs mean>0, t>=2, positive in >=6 events, >=40 trades)")
        for ev, gg in df.groupby("ev"):
            print(f"    {ev}: {len(gg)} trades, {gg.pnl.sum()*100/len(gg):+.1f}c avg, forecast {gg.f.iloc[0]:.2f}")
    print("--- reference only ---")
    def mid_month(ref, dec, mm):
        mons = sorted(d for d in w.index if d.to_period("M") == ref)
        if len(mons) < 2: return None
        return (mons[len(mons) // 2] + timedelta(days=1)).replace(hour=18).tz_localize("UTC")
    def pre_release(ref, dec, mm):
        return datetime.fromtimestamp(ts(mm[0]["close_time"]) - 2 * 86400, tz=timezone.utc)
    report("mid-month decision", run(mid_month))
    report("2 days before release", run(pre_release))
    report("edge 2c", run(lambda r, d, m: d, edge=0.02))
    report("edge 10c", run(lambda r, d, m: d, edge=0.10))
    report("sigma 1x RMSE", run(lambda r, d, m: d, sig=max(SIG_FLOOR, rmse)))
    report("sigma 2x RMSE", run(lambda r, d, m: d, sig=max(SIG_FLOOR, 2 * rmse)))
    # Kalshi implied median vs forecast vs print
    print("event: forecast / Kalshi implied median at decision / BLS print")
    ae_f, ae_k = [], []
    for ev, ref, mm, val, lo, hi, ok, dec, mondays in rows:
        d = int(dec.timestamp())
        pts = []
        for m in mm:
            c = [k for k in hourly(m) if d - 6 * 3600 <= k[0] <= d]
            if c and c[-1][1] is not None and c[-1][2] is not None and c[-1][2] < 1:
                pts.append((float(m["floor_strike"]), (c[-1][1] + c[-1][2]) / 2))
        pts.sort()
        med = None
        for (k1, p1), (k2, p2) in zip(pts, pts[1:]):
            if p1 >= 0.5 >= p2 and p1 != p2:
                med = k1 + (p1 - 0.5) / (p1 - p2) * (k2 - k1); break
        known = w[(w.index.to_period("M") == ref)]
        f = predict(b, s, sa[ref - 1], known.mean(), pump[ref - 1], ref.month)
        if med is not None: ae_k.append(abs(med - val))
        ae_f.append(abs(f - val))
        print(f"  {ref}: {f:.2f} / {med if med is None else round(med, 2)} / {val:.3f}")
    print(f"mean abs error: forecast {np.mean(ae_f):.2f} pts, Kalshi median {np.mean(ae_k) if ae_k else float('nan'):.2f} pts ({len(ae_k)} events)")

main()
