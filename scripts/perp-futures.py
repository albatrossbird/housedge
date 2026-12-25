#!/usr/bin/env python3
"""Kalshi's perpetuals held against CME futures (docs/research/perp-futures-plan.md).

  python3 -I scripts/perp-futures.py --test        made-up numbers
  python3 -I scripts/perp-futures.py --plumbing    do quotes, settlements and payments line up? prints no gap, funding or profit
  python3 -I scripts/perp-futures.py --metals      Part A: choose through 11-18, test 11-19 to 12-23
  python3 -I scripts/perp-futures.py --paper       Part A's paper record, 2026-12-28 to 2027-01-27 (a verdict after that)
  python3 -I scripts/perp-futures.py --book        can the live book take one small futures contract within 2bp?
  python3 -I scripts/perp-futures.py --currencies  Part B: in 2027-01-04..08, out 02-01..05

Public data, no key. Whatever it reads is kept under .perp-futures-cache
(gitignored: it belongs to the exchanges).
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request
from collections import namedtuple
from datetime import date, datetime, timedelta, timezone
from statistics import mean
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "..", ".perp-futures-cache")
NY = ZoneInfo("America/New_York")
KALSHI = "https://external-api-read.kalshi.com/trade-api/v2/margin"
HOLD, YEAR, COMMISSION, BAR = 90, 365, 2.50, 0.06

# sym/later: the future held and a later month (for its own carry), months between them. unit: the perpetual's quote x unit
# is the future's quote (metals), or 1 / (quote x unit) is (currencies). at: settlement minute, New York. lot, tick: units
# and dollars a tick of the small future. side: +1 long the perpetual. rolls a year. capital per dollar held, both sides.
Spec = namedtuple("Spec", "name perp sym later months unit at lot tick side rolls capital kind")
Q = YEAR / HOLD
SPECS = {s.name: s for s in [
    Spec("gold", "KXGOLDPERP", "GCG27.CMX", "GCJ27.CMX", 2, 1000, (13, 30), 10, 1.00, -1, Q, .376, "metal"),
    Spec("silver", "KXSILVERPERP", "SIH27.CMX", "SIK27.CMX", 2, 10, (13, 25), 1000, 5.00, -1, Q, .854, "metal"),
    Spec("platinum", "KXPLATINUMPERP", "PLF27.NYM", "PLJ27.NYM", 3, 1000, (13, 5), 50, 5.00, -1, Q, .746, "metal"),
    Spec("palladium", "KXPALLADIUMPERP", "PAH27.NYM", "PAM27.NYM", 3, 1000, (13, 0), 10, 5.00, -1, Q, .844, "metal"),
    Spec("copper", "KXCOPPERPERP", "HGH27.CMX", "HGK27.CMX", 2, 1, (13, 0), 2500, 1.25, -1, Q, .466, "metal"),
    Spec("BRL", "KXUSDBRLPERP", "6LH27.CME", "6LJ27.CME", 1, 1, (14, 0), 100_000, 5.00, 1, 12, .286, "inverse"),
    Spec("MXN", "KXUSDMXNPERP", "6MH27.CME", "6MM27.CME", 3, 10, (15, 0), 500_000, 5.00, 1, Q, .200, "inverse"),
    Spec("CHF", "KXUSDCHFPERP", "6SH27.CME", "6SM27.CME", 3, 1, (15, 0), 12_500, 1.25, -1, Q, .154, "inverse"),
]}
FEE = {"metal": .72e-4, "inverse": 1.68e-4}
METALS = ["gold", "silver", "platinum", "palladium", "copper"]
CURRENCIES = ["BRL", "MXN", "CHF"]
FIRST_FUNDING = {"gold": date(2026, 9, 11), "silver": date(2026, 9, 11), "platinum": date(2026, 9, 23),
                 "palladium": date(2026, 9, 23), "copper": date(2026, 10, 7),
                 "BRL": date(2026, 12, 22), "MXN": date(2026, 12, 22), "CHF": date(2026, 12, 22)}
SEEN_TO, TEST, SPLIT = date(2026, 11, 18), (date(2026, 11, 19), date(2026, 12, 23)), date(2026, 12, 7)
PAPER, PAPER_SPLIT = (date(2026, 12, 28), date(2027, 1, 27)), date(2027, 1, 12)
CHOSEN = ["gold"]             # what Part A chose, 2026-12-25; the paper record is this and nothing else
FX_IN, FX_OUT = [date(2027, 1, d) for d in (4, 5, 6, 7, 8)], [date(2027, 2, d) for d in (1, 2, 3, 4, 5)]

Data = namedtuple("Data", "spec days bid ask fut fund")  # days: settlements in order; fund: [(when, rate x mark)]


# ---- arithmetic, all per dollar held at entry -------------------------------------------------------------------------

def mid(d, k):
    return (d.bid[k] + d.ask[k]) / 2


def stamp(spec, day):
    return datetime(day.year, day.month, day.day, *spec.at, tzinfo=NY)


def paid(d, a, b):
    """What one unit of the perpetual pays its short between two settlements."""
    lo, hi = stamp(d.spec, a), stamp(d.spec, b)
    return sum(x for t, x in d.fund if lo < t <= hi)


def path(d, a, b):
    """[(day, price so far, funding so far, dollars reset so far)] from the settlement of a to that of b."""
    days = [k for k in d.days if a <= k <= b]
    if len(days) < 2 or days[0] != a or days[-1] != b:
        raise ValueError(f"{d.spec.name}: no settlement on {a} or {b}")
    s, p0, out = d.spec.side, mid(d, a), [(a, 0.0, 0.0, 0.0)]
    if d.spec.kind == "metal":
        for k in days[1:]:
            gap = (mid(d, k) - p0) - (d.fut[k] - d.fut[a]) / d.spec.unit
            out.append((k, s * gap / p0, -s * paid(d, a, k) / p0, 0.0))
        return out
    held, price, fund, reset = 1.0, 0.0, 0.0, 0.0
    for x, y in zip(days, days[1:]):
        rp, rf = mid(d, y) / mid(d, x) - 1, d.fut[y] / d.fut[x] - 1
        price += s * held * (rp + rf)
        fund -= s * held * paid(d, x, y) / mid(d, x)
        reset += held * abs(rf - rp)
        held *= 1 + rf
        out.append((y, price, fund, reset))
    return out


def notional(d, k):
    return d.spec.lot * d.fut[k]


def side_cost(d, k):
    """One side of both trades at the settlement of k: half the real spread, the fee, a tick and the commission."""
    return (d.ask[k] - d.bid[k]) / 2 / mid(d, k) + FEE[d.spec.kind] + (d.spec.tick + COMMISSION) / notional(d, k)


def run(d, pairs, cuts=None):
    """Equal parts of a position, one per (in, out). cuts: for each part the day its later stretch begins."""
    P = [path(d, a, b) for a, b in pairs]
    n, days = len(pairs), mean((b - a).days for a, b in pairs)
    price, fund, reset = (mean(p[-1][i] for p in P) for i in (1, 2, 3))
    a0 = pairs[0][0]
    ends = mean(side_cost(d, a) + side_cost(d, b) for a, b in pairs)
    roll = d.spec.rolls * (d.spec.tick + 2 * COMMISSION) / notional(d, a0)
    half = mean(side_cost(d, a) for a, _ in pairs) - (d.spec.tick + COMMISSION) / notional(d, a0)
    y, cap = YEAR / days, d.spec.capital
    gross, running = (price + fund) * y, roll + reset * half * y
    r = dict(name=d.spec.name, days=days, price=price * y, fund=fund * y, gross=gross, costs=ends * YEAR / HOLD + running,
             full=gross - ends * y - running, capital=cap)
    r["net"] = (r["gross"] - r["costs"]) / cap
    r["full"] /= cap
    if cuts:
        early, late, le, ll = [], [], [], []
        for p, (a, b), c in zip(P, pairs, cuts):
            at = max((q for q in p if q[0] <= c), key=lambda q: q[0])
            early.append(at[1] + at[2]); le.append((at[0] - a).days)
            late.append(p[-1][1] + p[-1][2] - at[1] - at[2]); ll.append((b - at[0]).days)
        r["early"], r["late"] = mean(early) * YEAR / mean(le) / cap, mean(late) * YEAR / mean(ll) / cap
        r["late_running"] = r["late"] - running / cap
    level, peak, worst = {}, 0.0, 0.0
    for k in sorted({q[0] for p in P for q in p}):
        v = sum(max((q for q in p if q[0] <= k), key=lambda q: q[0], default=(0, 0, 0, 0))[i] for p in P for i in (1, 2)) / n
        level[k] = v
        peak = max(peak, v)
        worst = max(worst, peak - v)
    r["worst"] = worst / cap
    return r


def thirds(d, first, last):
    """In on the first three settlement days of a window, out on its last three."""
    days = [k for k in d.days if first <= k <= last]
    return list(zip(days[:3], days[-3:]))


def verdict_metals(rows):
    if not rows:
        return False, ["no metal chosen"]
    net, up = mean(r["net"] for r in rows), sum(r["net"] > 0 for r in rows)
    e, l = mean(r["early"] for r in rows), mean(r["late"] for r in rows)
    checks = [(net >= BAR, f"net {net:+.1%} a year on capital (bar {BAR:.0%})"),
              (3 * up >= 2 * len(rows), f"{up} of {len(rows)} above zero (bar two thirds)"),
              (e > 0 and l > 0, f"halves {e:+.1%} and {l:+.1%} a year (bar both above zero)")]
    return all(c for c, _ in checks), [("ok   " if c else "MISS ") + t for c, t in checks]


def verdict_fx(rows):
    net, up, late = mean(r["net"] for r in rows), sum(r["net"] > 0 for r in rows), mean(r["late_running"] for r in rows)
    checks = [(net >= BAR, f"net {net:+.1%} a year on capital (bar {BAR:.0%})"),
              (up >= 2, f"{up} of {len(rows)} above zero (bar 2)"),
              (late >= BAR, f"last two weeks {late:+.1%} a year before entry and exit (bar {BAR:.0%})")]
    return all(c for c, _ in checks), [("ok   " if c else "MISS ") + t for c, t in checks]


# ---- reading ----------------------------------------------------------------------------------------------------------

def get(url):
    for i in range(9):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (research script)"}), timeout=25))
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or i == 8:
                raise
            time.sleep(1.2 * (i + 1))


def cached(name, make, fresh=False):
    os.makedirs(CACHE, exist_ok=True)
    f = os.path.join(CACHE, name)
    if not fresh and os.path.exists(f):
        return json.load(open(f))
    out = make()
    json.dump(out, open(f, "w"))
    return out


def closes(sym, today):
    def make():
        r = get(f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}?interval=1d&range=6mo")["chart"]["result"][0]
        q = zip(r["timestamp"], r["indicators"]["quote"][0]["close"])
        return {str(datetime.fromtimestamp(t, NY).date()): c for t, c in q if c}
    return {date.fromisoformat(k): v for k, v in cached(f"closes_{sym}_{today}.json", make).items() if k < str(today)}


def quotes(spec, days):
    """{day: [bid, ask] at the end of the minute before, the settlement minute and the one after}."""
    f = f"quotes_{spec.perp}.json"
    have = cached(f, dict)
    for k in days:
        if str(k) in have:
            continue
        t = int(stamp(spec, k).timestamp())
        c = get(f"{KALSHI}/markets/{spec.perp}/candlesticks?start_ts={t - 120}&end_ts={t + 60}&period_interval=1").get("candlesticks") or []
        have[str(k)] = {str((x["end_period_ts"] - t) // 60): [float(x["bid"]["close"] or 0), float(x["ask"]["close"] or 0)] for x in c}
        time.sleep(.1)
    json.dump(have, open(os.path.join(CACHE, f), "w"))
    return {date.fromisoformat(k): v for k, v in have.items()}


def funding(spec, today):
    def make():
        r = get(f"{KALSHI}/funding_rates/historical?ticker={spec.perp}")["funding_rates"]
        return [[x["funding_time"], float(x["funding_rate"]), float(x["mark_price"])] for x in r if x["market_ticker"] == spec.perp]
    rows = cached(f"funding_{spec.perp}_{today}.json", make)
    return sorted((datetime.fromisoformat(t.replace("Z", "+00:00")), r, m) for t, r, m in rows)


def load(name, since, until, today, sym=None):
    s = SPECS[name]
    if sym:
        s = s._replace(sym=sym)
    F = closes(s.sym, today)
    days = sorted(k for k in F if since <= k <= until)
    qs = quotes(s, days)
    good = [k for k in days if 0 < qs[k].get("0", [0, 0])[0] < qs[k]["0"][1]]
    fund = [(t, r * m) for t, r, m in funding(s, today)]
    return Data(s, good, {k: qs[k]["0"][0] for k in good}, {k: qs[k]["0"][1] for k in good}, F, fund)


# ---- commands ---------------------------------------------------------------------------------------------------------

def plumbing(today):
    ok = True
    windows = {n: (FIRST_FUNDING[n] + timedelta(1), TEST[1]) for n in METALS}
    windows.update({n: (FIRST_FUNDING[n], TEST[1]) for n in CURRENCIES})
    for n, (a, b) in windows.items():
        s, d = SPECS[n], load(n, a, b, today)
        qs, want = quotes(s, d.days), sorted(k for k in closes(s.sym, today) if a <= k <= b)
        units = [mid(d, k) * s.unit / d.fut[k] if s.kind == "metal" else mid(d, k) * s.unit * d.fut[k] for k in d.days]
        units_ok = all(abs(u - 1) < .03 for u in units)
        due = {FIRST_FUNDING[n] + timedelta(i) for i in range((b - FIRST_FUNDING[n]).days + 1)}
        got = [t.astimezone(NY).date() for t, _, _ in funding(s, today)]
        missing = sorted(due - set(got))
        double = len(got) - len(set(got))
        jumps = [abs(sum(qs[k][m]) / sum(qs[k]["0"]) - 1) * 1e4 for k in d.days for m in ("-1", "1") if m in qs[k] and min(qs[k][m]) > 0]
        bars = five_minute(s)
        off = [abs(d.fut[k] / bars[k] - 1) * 1e4 for k in d.days if k in bars]
        odd = [str(k)[5:] for k in d.days if k in bars and abs(d.fut[k] / bars[k] - 1) > .0015]
        good = units_ok and not missing and not double and len(d.days) == len(want)
        ok &= good
        print(f"{n:10}{len(d.days):3} of {len(want)} settlements with a two-sided quote | units {'agree' if units_ok else 'DISAGREE'} | "
              f"payments: {len(due) - len(missing)} of {len(due)} days, {double} doubled | next-minute quote moves {sorted(jumps)[len(jumps) // 2]:.1f}bp, "
              f"most {max(jumps):.0f}bp | close against the bar at that minute, {len(off)} days: {sorted(off)[len(off) // 2]:.1f}bp, most {max(off):.0f}bp"
              + (f", over 15bp on {', '.join(odd)}" if odd else ""))
    print("PLUMBING", "OK" if ok else "FAILS")
    return ok


def five_minute(s):
    """The last five-minute close at or before the settlement minute, by day (60 days)."""
    r = get(f"https://query1.finance.yahoo.com/v8/finance/chart/{s.sym}?interval=5m&range=60d")["chart"]["result"][0]
    out = {}
    for t, c in zip(r["timestamp"], r["indicators"]["quote"][0]["close"]):
        w = datetime.fromtimestamp(t + 300, NY)
        if c and (w.hour, w.minute) <= s.at:
            out[w.date()] = c
    return out


def show(r, own=None):
    print(f"  {r['name']:10}{r['days']:5.1f} days | price {r['price']:+7.2%} funding {r['fund']:+7.2%} costs {-r['costs']:7.2%} a year | "
          f"net on capital {r['net']:+7.2%} (all costs in the window {r['full']:+7.2%}) | halves "
          + (f"{r['early']:+7.1%} {r['late']:+7.1%}" if "early" in r else "-") + f" | worst fall {r['worst']:.2%}"
          + (f" | futures' own carry {own:+.2%}" if own is not None else ""))


def own_carry(name, days, today):
    s = SPECS[name]
    a, b = closes(s.sym, today), closes(s.later, today)
    x = [(b[k] / a[k] - 1) * 12 / s.months for k in days if k in a and k in b]
    return mean(x) if x else None


def metals(today):
    print(f"Choosing, data through {SEEN_TO} (percent a year of the dollars held unless stated)")
    chosen = []
    for n in METALS:
        d = load(n, FIRST_FUNDING[n] + timedelta(1), SEEN_TO, today)
        w = thirds(d, FIRST_FUNDING[n] + timedelta(1), SEEN_TO)
        r = run(d, w)
        show(r, own_carry(n, d.days, today))
        if r["net"] >= BAR:
            chosen.append(n)
    print(f"  chosen: {', '.join(chosen) or 'none'}\nTest, {TEST[0]} to {TEST[1]}")
    rows = {}
    for n in METALS:
        d = load(n, *TEST, today)
        w = thirds(d, *TEST)
        rows[n] = run(d, w, [SPLIT] * 3)
        show(rows[n], own_carry(n, d.days, today))
    ok, lines = verdict_metals([rows[n] for n in chosen])
    print("\n".join("  " + x for x in lines) + f"\nPART A: {'PASS' if ok else 'FAIL'}")
    return chosen, rows, ok


def paper(today):
    rows, done = [], today > PAPER[1]
    for n in CHOSEN:
        d = load(n, *PAPER, today)
        w = thirds(d, *PAPER)
        if len(d.days) < 6:
            print(f"  {n}: {len(d.days)} settlements since {PAPER[0]}, nothing to show before the sixth")
            return None
        rows.append(run(d, w, [PAPER_SPLIT] * 3 if d.days[-1] > PAPER_SPLIT else None))
        show(rows[-1], own_carry(n, d.days, today))
    if not done:
        print(f"so far, not the verdict: that comes after the settlement of {PAPER[1]}")
        return None
    ok, lines = verdict_metals(rows)
    print("\n".join("  " + x for x in lines) + f"\nPAPER RECORD: {'PASS' if ok else 'FAIL'}")
    return ok


def near_best(levels, bp):
    """Dollars resting within bp of the best price, on one side of a book."""
    best = levels[0][0]
    return sum(p * q for p, q in levels if abs(p / best - 1) <= bp / 1e4 + 1e-12)


def book(today):
    print(f"{datetime.now(NY):%a %Y-%m-%d %H:%M} New York; one small futures contract on each side")
    for n in CHOSEN + CURRENCIES:
        s = SPECS[n]
        b = get(f"{KALSHI}/markets/{s.perp}/orderbook?depth=0")["orderbook"]
        bids = sorted(((float(p), float(q)) for p, q in b["bids"]), reverse=True)
        asks = sorted((float(p), float(q)) for p, q in b["asks"])
        if not bids or not asks:
            print(f"  {n}: a side is empty")
            continue
        f = closes(s.sym, today)
        lot = s.lot * f[max(f)]
        x, y = near_best(bids, 2) / lot, near_best(asks, 2) / lot
        print(f"  {n:6} spread {1e4 * (asks[0][0] / bids[0][0] - 1):5.2f}bp | within 2bp: {x:6.1f} contracts bid, {y:6.1f} offered (${lot:,.0f} each) | {'ok' if min(x, y) >= 1 else 'TOO THIN'}")


def currencies(today):
    rows = []
    for n in CURRENCIES:
        d = load(n, FX_IN[0], FX_OUT[-1], today)
        r = run(d, list(zip(FX_IN, FX_OUT)), [b - timedelta(14) for b in FX_OUT])
        show(r, own_carry(n, d.days, today))
        rows.append(r)
    ok, lines = verdict_fx(rows)
    print("\n".join("  " + x for x in lines) + f"\nPART B: {'PASS' if ok else 'FAIL'}")


# ---- tests ------------------------------------------------------------------------------------------------------------

def test():
    near = lambda a, b, e=1e-12: abs(a - b) < e
    D = [date(2026, 3, 2), date(2026, 3, 3), date(2026, 3, 4)]
    at = lambda k, h: datetime(k.year, k.month, k.day, h, 0, tzinfo=NY)
    m = SPECS["gold"]
    # A metal: the perpetual goes 4.00 -> 4.10, the future 4,010 -> 4,105; short the perpetual, long the future loses $5 an ounce.
    d = Data(m, D[:2], {D[0]: 3.999, D[1]: 4.098}, {D[0]: 4.001, D[1]: 4.102}, {D[0]: 4010.0, D[1]: 4105.0},
             [(at(D[0], 10), 9.0), (at(D[1], 10), .0008), (at(D[1], 14), 9.0)])
    p = path(d, *D[:2])[-1]
    assert near(p[1], -.005 / 4) and near(p[2], .0008 / 4), p          # paid before entry and after exit do not count
    long = path(d._replace(spec=m._replace(side=1)), *D[:2])[-1]
    assert near(long[1], .005 / 4) and near(long[2], -.0008 / 4)
    assert near(side_cost(d, D[0]), .001 / 4 + .72e-4 + 3.5 / 40100)
    # A currency, long both: 5.0 -> 5.1 (+2%), 0.20 -> 0.197 (-1.5%), then 5.1 -> 5.0, 0.197 -> 0.2.
    c = SPECS["BRL"]
    x = Data(c, D, {D[0]: 4.99, D[1]: 5.09, D[2]: 4.99}, {D[0]: 5.01, D[1]: 5.11, D[2]: 5.01}, {D[0]: .2, D[1]: .197, D[2]: .2},
             [(at(D[1], 11), .001), (at(D[2], 11), -.002)])
    a, b, e = path(x, D[0], D[2])
    assert near(b[1], .02 - .015) and near(b[2], -.001 / 5) and near(b[3], .035)
    r2 = .985 * ((5 / 5.1 - 1) + (.2 / .197 - 1))
    assert near(e[1], .005 + r2) and near(e[2], -.001 / 5 + .985 * .002 / 5.1) and e[1] > 0   # there and back leaves a gain
    short = path(x._replace(spec=c._replace(side=-1)), D[0], D[2])[-1]
    assert near(short[1], -e[1]) and near(short[2], -e[2]) and near(short[3], e[3])
    try:
        path(x, D[0], date(2026, 3, 5))
        raise SystemExit("a missing settlement went unnoticed")
    except ValueError:
        pass
    # A year of flat prices with 1bp a day paid to shorts: 3.65% a year, less costs, over capital.
    days = [date(2026, 1, 1) + timedelta(i) for i in range(91)]
    flat = Data(m, days, {k: 4.0 for k in days}, {k: 4.0 for k in days}, {k: 4000.0 for k in days}, [(at(k, 10), .0004) for k in days])
    w = thirds(flat, days[0], days[-1])
    assert w == [(days[0], days[88]), (days[1], days[89]), (days[2], days[90])]
    r = run(flat, w, [days[45]] * 3)
    ends = 2 * (.72e-4 + 3.5 / 40000)
    costs = ends * YEAR / HOLD + Q * 6 / 40000
    assert near(r["gross"], .0365) and near(r["costs"], costs) and near(r["net"], (.0365 - costs) / .376)
    assert near(r["early"], .0365 / .376) and near(r["late"], .0365 / .376) and near(r["worst"], 0)
    assert near(r["full"], (.0365 - ends * YEAR / 88 - Q * 6 / 40000) / .376)
    # One bad day in the middle shows as the worst fall, over capital: 1% less what was paid that day.
    down = flat._replace(fut={k: 4000.0 if k < days[50] else 3960.0 for k in days})
    assert near(run(down, w)["worst"], (.01 - .0001) / .376)
    good = dict(net=.07, early=.1, late=.1, late_running=.07)
    assert verdict_metals([good, good, dict(good, net=.05)])[0] and not verdict_metals([])[0]
    assert not verdict_metals([dict(good, net=.05)])[0] and not verdict_metals([dict(good, late=-.01)])[0]
    assert not verdict_metals([dict(good, net=.5), dict(good, net=-.1)])[0]
    assert verdict_fx([good, good, dict(good, net=.05)])[0] and not verdict_fx([dict(good, net=.5), dict(good, net=-.1), dict(good, net=-.1)])[0]
    assert not verdict_fx([dict(good, late_running=.05)] * 3)[0]
    assert near(near_best([(100.0, 2), (99.98, 3), (99.97, 50)], 2), 200 + 299.94) and near(near_best([(5.0, 1), (5.001, 1), (5.0011, 9)], 2), 10.001)
    # The windows of the plan fall on weekdays, in pairs four weeks apart, and nothing chosen on seen days reaches the test.
    assert all(k.weekday() < 5 for k in FX_IN + FX_OUT + list(TEST) + list(PAPER)) and all((b - a).days == 28 for a, b in zip(FX_IN, FX_OUT))
    assert SEEN_TO < TEST[0]
    print("ok")


if __name__ == "__main__":
    arg = sys.argv[1] if len(sys.argv) > 1 else ""
    now = datetime.now(NY).date()
    if arg == "--test":
        test()
    elif arg == "--plumbing":
        sys.exit(0 if plumbing(now) else 1)
    elif arg == "--metals":
        metals(date(2026, 12, 25))
    elif arg == "--paper":
        paper(now)
    elif arg == "--book":
        book(now)
    elif arg == "--currencies":
        if now <= FX_OUT[-1]:
            sys.exit(f"not before the settlement of {FX_OUT[-1]}")
        currencies(now)
    else:
        print(__doc__)
