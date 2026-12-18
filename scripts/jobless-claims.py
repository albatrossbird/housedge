"""Kalshi weekly jobless claims: NO near the median a day out.
docs/research/jobless-claims-plan.md fixes every choice below before the data.

  python3 -I scripts/jobless-claims.py --plumbing   checks only, no price used
  python3 -I scripts/jobless-claims.py --score

Public reads only (Kalshi markets and hourly candles). Cached under
.jc-cache/ (gitignored): recorded Kalshi data is never committed.
"""
import json, math, os, sys, time, urllib.request, urllib.error
from datetime import datetime, timezone

ARGS = set(sys.argv[1:])
CACHE = ".jc-cache"
os.makedirs(os.path.join(CACHE, "candles"), exist_ok=True)
KB = "https://api.elections.kalshi.com/trade-api/v2"
UA = {"User-Agent": "research-script/1.0"}
QTY, H = 10, 3600

_next = [0.0]
def get(url):
    for i in range(8):
        w = _next[0] - time.time()
        if w > 0: time.sleep(w)
        _next[0] = max(time.time(), _next[0]) + 0.3
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            if e.code == 429 or e.code >= 500:
                ra = e.headers.get("Retry-After")
                time.sleep(float(ra) if ra and ra.isdigit() else 2 * 2 ** i); continue
            raise
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError):
            time.sleep(2 ** i)
    raise RuntimeError(f"GET {url[:120]}: still failing")

def cached(name, fn):
    f = os.path.join(CACHE, name)
    if os.path.exists(f):
        with open(f) as h: return json.load(h)
    v = fn()
    with open(f + ".tmp", "w") as h: json.dump(v, h)
    os.replace(f + ".tmp", f)
    return v

def ts(s): return int(datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp())

def markets(series):
    def fetch():
        out = []
        for path in ("/markets", "/historical/markets"):
            cur = ""
            for _ in range(30):
                r = get(f"{KB}{path}?series_ticker={series}&limit=1000" + (f"&cursor={cur}" if cur else "")) or {}
                out += r.get("markets", [])
                cur = r.get("cursor")
                if not cur or not r.get("markets"): break
        return out
    seen, keep = set(), []
    for m in cached(f"markets-{series}.json", fetch):
        if m["ticker"] in seen: continue
        seen.add(m["ticker"]); keep.append(m)
    return keep

def price(o):
    """A candle's close for one side, in dollars, whichever unit the endpoint used."""
    if not isinstance(o, dict): return None
    if o.get("close_dollars") is not None:
        try: return float(o["close_dollars"])
        except ValueError: return None
    if o.get("close") is not None:  # the historical archive: dollars, as a string
        return float(o["close"])
    return None

def hourly(series, m):
    t = m["ticker"]
    def fetch():
        s, e = ts(m["open_time"]), ts(m["close_time"])
        d = get(f"{KB}/series/{series}/markets/{t}/candlesticks?start_ts={s}&end_ts={e}&period_interval=60")
        if not d or not d.get("candlesticks"):
            d = get(f"{KB}/historical/markets/{t}/candlesticks?start_ts={s}&end_ts={e}&period_interval=60") or {}
        return [[k["end_period_ts"], price(k.get("yes_bid")), price(k.get("yes_ask"))] for k in d.get("candlesticks", [])]
    return cached(os.path.join("candles", f"{t}.json"), fetch)

def quote_at(series, m, d):
    """Last candle ending at or before d, carried forward; two-sided only."""
    c = [k for k in hourly(series, m) if k[0] <= d]
    if not c: return None
    _, b, a = c[-1]
    if b is None or a is None or b <= 0 or a >= 1 or b > a: return None
    return b, a

def fee(p, n=QTY):
    if p <= 0 or p >= 1: return 0.0
    return math.ceil(round(n * 0.07 * p * (1 - p) / 0.0001, 6)) * 0.0001

def stats(pnls):
    n = len(pnls)
    if n < 2: return n, (pnls[0] if pnls else float("nan")), float("nan")
    mu = sum(pnls) / n
    sd = math.sqrt(sum((x - mu) ** 2 for x in pnls) / (n - 1))
    return n, mu, mu / (sd / math.sqrt(n)) if sd > 0 else float("nan")

def line(name, tr):
    if not tr:
        print(f"{name}: 0 trades"); return None
    p = [x["pnl"] for x in tr]
    n, mu, t = stats(p)
    half = n // 2
    h1, h2 = stats(p[:half])[1], stats(p[half:])[1]
    wins = sum(1 for x in tr if x["won"])
    avgpx = sum(x["px"] for x in tr) / n
    print(f"{name}: {n} trades, mean {mu*100:+.2f}c a contract after fees, t {t:+.2f}, halves {h1*100:+.2f}c / {h2*100:+.2f}c, won {wins}/{n} at an average price {avgpx*100:.1f}c, total ${sum(p)*QTY:+.2f} at {QTY}")
    return n, mu, t, h1, h2

def main():
    S = "KXJOBLESSCLAIMS"
    ms = [m for m in markets(S) if m.get("result") in ("yes", "no")]
    evs = {}
    for m in ms: evs.setdefault(m["event_ticker"], []).append(m)
    print(f"{S}: {len(ms)} settled markets in {len(evs)} events")
    bad, closes = [], {}
    for ev, mm in evs.items():
        lad = sorted((float(m["floor_strike"]), m["result"]) for m in mm)
        ys = [k for k, r in lad if r == "yes"]; ns = [k for k, r in lad if r == "no"]
        if ys and ns and max(ys) >= min(ns): bad.append(ev)
        c = datetime.fromtimestamp(ts(mm[0]["close_time"]), tz=timezone.utc)
        closes[f"{c.strftime('%a')} {c.strftime('%H:%M')}"] = closes.get(f"{c.strftime('%a')} {c.strftime('%H:%M')}", 0) + 1
    print(f"inconsistent ladders: {len(bad)} {bad}")
    print(f"close times (UTC): {closes}")
    order = sorted(evs, key=lambda e: ts(evs[e][0]["close_time"]))
    nodec = []
    for ev in order:
        d = ts(evs[ev][0]["close_time"]) - 24 * H
        if not any(quote_at(S, m, d) for m in evs[ev]): nodec.append(ev)
    print(f"events with no two-sided strike at the decision: {len(nodec)} {nodec}")
    usable = len(evs) - len(nodec) - len(bad)
    print(f"usable events: {usable} (stop if under 50)")
    old = [m for m in markets("KXJOBLESS") if m.get("result") in ("yes", "no")]
    print(f"2021-22 series: {len(old)} settled markets in {len({m['event_ticker'] for m in old})} events, strike types {sorted({str(m.get('strike_type')) for m in old})}")
    if usable < 50:
        print("STOP: too few events"); return
    if "--plumbing" in ARGS: return

    def run(hours, step=0, side="no"):
        tr = []
        for ev in order:
            if ev in bad: continue
            mm = evs[ev]; d = ts(mm[0]["close_time"]) - int(hours * H)
            q = sorted(((float(m["floor_strike"]), m, quote_at(S, m, d)) for m in mm), key=lambda x: x[0])
            q = [x for x in q if x[2]]
            if not q: continue
            i = min(range(len(q)), key=lambda j: (abs((q[j][2][0] + q[j][2][1]) / 2 - 0.5), j))
            i += step
            if not 0 <= i < len(q): continue
            K, m, (b, a) = q[i]
            yes = m["result"] == "yes"
            if side == "no":
                px = 1 - b; won = not yes
            else:
                px = a; won = yes
            tr.append({"ev": ev, "px": px, "won": won, "pnl": (1 if won else 0) - px - fee(px) / QTY})
        return tr

    prim = run(24)
    r = line("PRIMARY: NO on the strike nearest 50c, 24h before the close", prim)
    if r:
        n, mu, t, h1, h2 = r
        ok = mu > 0 and t >= 2 and h1 > 0 and h2 > 0 and n >= 40
        print("BAR:", "PASS" if ok else "FAIL", "(needs mean>0, t>=2, both halves >0, >=40 trades)")
    print("--- reference only ---")
    # the claim: print below the interpolated median a day out
    below = tot = 0
    for ev in order:
        if ev in bad: continue
        mm = evs[ev]; d = ts(mm[0]["close_time"]) - 24 * H
        pts = sorted((float(m["floor_strike"]), (q[0] + q[1]) / 2, m["result"]) for m in mm for q in [quote_at(S, m, d)] if q)
        med = None
        for (k1, p1, _), (k2, p2, _) in zip(pts, pts[1:]):
            if p1 >= 0.5 >= p2 and p1 != p2:
                med = k1 + (p1 - 0.5) / (p1 - p2) * (k2 - k1); break
        if med is None: continue
        lad = sorted((float(m["floor_strike"]), m["result"]) for m in mm)
        ys = [k for k, rr in lad if rr == "yes"]; ns = [k for k, rr in lad if rr == "no"]
        # the print is below the median if the lowest NO strike is at or under it
        if ns and min(ns) <= med: below += 1; tot += 1
        elif ys and max(ys) >= med: tot += 1
    print(f"print below the interpolated median a day out: {below} of {tot} decidable weeks")
    line("decision 2h before", run(2))
    line("decision 3 days before", run(72))
    line("one strike up", run(24, step=1))
    line("one strike down", run(24, step=-1))
    line("mirror: YES on the same strike", run(24, side="yes"))
    # 2021-22 single-strike markets: NO a day out
    oldtr = []
    for m in sorted(old, key=lambda m: ts(m["close_time"])):
        q = quote_at("KXJOBLESS", m, ts(m["close_time"]) - 24 * H)
        if not q: continue
        px = 1 - q[0]; won = m["result"] == "no"
        oldtr.append({"ev": m["event_ticker"], "px": px, "won": won, "pnl": (1 if won else 0) - px - fee(px) / QTY})
    line("2021-22 single-strike markets, NO a day out", oldtr)

main()
