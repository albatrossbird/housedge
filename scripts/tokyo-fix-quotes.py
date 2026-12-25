#!/usr/bin/env python3
"""The Tokyo-fix short at real bid and ask (docs/research/tokyo-fix-plan.md,
"Real-quote check").

  python3 -I scripts/tokyo-fix-quotes.py --test       made-up ticks
  python3 -I scripts/tokyo-fix-quotes.py --fetch      HistData tick files, month by month (~70 downloads)
  python3 -I scripts/tokyo-fix-quotes.py --plumbing   counts, clock and a match with the minute bars; no return
  python3 -I scripts/tokyo-fix-quotes.py --score
  python3 -I scripts/tokyo-fix-quotes.py --forward    the paper record since 2026-12-25

Each month's file is read once and thrown away; only the quotes near 09:30,
09:55 and 10:25 Tokyo are kept, under .gotobi-cache/ticks (gitignored).
"""
import gzip
import http.cookiejar
import io
import json
import os
import re
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from bisect import bisect_left
from datetime import date, datetime, timedelta, timezone
from statistics import mean, median

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gotobi import CACHE, PIP, clock_ok, gotobi_days, hours_to_utc, stats, welch  # noqa: E402

FIRST, LAST = (2021, 1), (2026, 11)
TICKS = os.path.join(CACHE, "ticks")
MIN = 60_000
OPEN, ENTRY, EXIT = 30 * MIN, 55 * MIN, 85 * MIN                 # 09:30, 09:55 and 10:25 Tokyo, ms into the UTC day
KEEP = [(OPEN - MIN, OPEN), (ENTRY - MIN, ENTRY + MIN), (EXIT - MIN, EXIT + MIN)]
MAX_AGE = MIN
DATA_END = date(2026, 11, 13)          # the last day the backtest saw
RECORD_FROM = date(2026, 12, 25)       # the forward record's first day
PERP = "https://external-api-read.kalshi.com/trade-api/v2/margin/markets/KXUSDJPYPERP/candlesticks"


def months(first=FIRST, last=LAST):
    y, m = first
    while (y, m) <= last:
        yield y, m
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)


def keep(lines, out):
    """Copy the wanted quotes as 'UTC date,ms into the day,bid,ask', and the
    first quote of each Sunday as 'S,<UTC stamp>' for the clock check."""
    n, sunday = 0, set()
    for line in lines:
        if len(line) < 20 or line[8] != " ":
            continue
        hour = line[9:11]
        if hour not in ("15", "16", "17", "18", "19", "20", "21"):
            continue
        d = date(int(line[:4]), int(line[4:6]), int(line[6:8]))
        ms = (int(hour) * 60 + int(line[11:13])) * MIN + int(line[13:18])
        utc = ms + 60 * MIN * hours_to_utc(d)
        if d.weekday() == 6 and d not in sunday:
            sunday.add(d)
            out.write(f"S,{(datetime(d.year, d.month, d.day) + timedelta(milliseconds=utc)).isoformat()}\n")
        t = utc - 1440 * MIN
        if any(a <= t < b for a, b in KEEP):
            bid, ask = line.split(",")[1:3]
            out.write(f"{(d + timedelta(days=1)).isoformat()},{t},{bid},{ask}\n")
            n += 1
    return n


def fetch(wanted=None, into=None):
    into = into or TICKS
    os.makedirs(into, exist_ok=True)
    for y, m in wanted or months():
        name = f"{y}{m:02d}"
        out = os.path.join(into, f"{name}.csv.gz")
        if os.path.exists(out):
            continue
        op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        op.addheaders = [("User-Agent", "Mozilla/5.0 (research script)")]
        page = f"https://www.histdata.com/download-free-forex-historical-data/?/ascii/tick-data-quotes/usdjpy/{y}/{m}"
        try:
            html = op.open(page, timeout=60).read().decode("utf-8", "replace")
            tk = re.search(r'name="tk" id="tk" value="([0-9a-f]+)"', html)
            if not tk:
                print(f"  {name}: no download token on the page", flush=True)
                continue
            body = urllib.parse.urlencode({"tk": tk.group(1), "date": y, "datemonth": name, "platform": "ASCII",
                                           "timeframe": "T", "fxpair": "USDJPY"}).encode()
            data = op.open(urllib.request.Request("https://www.histdata.com/get.php", data=body, headers={
                "Referer": page, "Content-Type": "application/x-www-form-urlencoded"}), timeout=240).read()
        except OSError as e:
            print(f"  {name}: {e}", flush=True)
            time.sleep(10)
            continue
        if not data.startswith(b"PK"):
            print(f"  {name}: not a zip ({len(data)} bytes)", flush=True)
            continue
        with zipfile.ZipFile(io.BytesIO(data)) as z, gzip.open(out + ".tmp", "wt") as g:
            n = sum(keep(io.TextIOWrapper(z.open(f), encoding="ascii", errors="replace"), g)
                    for f in z.namelist() if f.lower().endswith(".csv"))
        os.replace(out + ".tmp", out)
        print(f"  {name}: {len(data) / 1e6:.1f} MB, kept {n:,} quotes", flush=True)
        time.sleep(3)


def load(folder=None):
    """({day: ([ms], [bid], [ask])}, [Sunday stamps]), quotes in time order."""
    folder = folder or TICKS
    days, sundays = {}, []
    for fn in sorted(os.listdir(folder)):
        if fn.endswith(".csv.gz"):
            with gzip.open(os.path.join(folder, fn), "rt") as g:
                for line in g:
                    p = line.rstrip("\n").split(",")
                    if p[0] == "S":
                        sundays.append(datetime.fromisoformat(p[1]))
                    else:
                        days.setdefault(date.fromisoformat(p[0]), []).append((int(p[1]), float(p[2]), float(p[3])))
    return {d: tuple(zip(*sorted(v, key=lambda q: q[0]))) for d, v in days.items()}, sundays


def quote(q, at):
    """The last (bid, ask) shown before `at`, if under a minute old."""
    i = bisect_left(q[0], at) - 1
    return (q[1][i], q[2][i]) if i >= 0 and at - q[0][i] <= MAX_AGE else None


def spread(q, at):
    """Average ask minus bid over the minute before `at`, in pips."""
    i, j = bisect_left(q[0], at - MIN), bisect_left(q[0], at)
    return mean((q[2][k] - q[1][k]) / PIP for k in range(i, j)) if j > i else None


def trades(days, late=0):
    """[(day, pips after the real spread, settlement day?)]: sold at the bid, bought back at the ask."""
    marked = set().union(*(gotobi_days(y, m) for y, m in {(d.year, d.month) for d in days}))
    out = []
    for d in sorted(days):
        a, b = quote(days[d], ENTRY + late), quote(days[d], EXIT + late)
        if d.weekday() < 5 and a and b:
            out.append((d, (a[0] - b[1]) / PIP, d in marked))
    return out


def perp_pips(day, candles):
    """The same trade on Kalshi's USD/JPY perpetual (1.6153 is 161.53 yen): middle
    to middle at 09:55 and 10:25 Tokyo, less 1 pip. None without both quotes."""
    base = int(datetime(day.year, day.month, day.day, tzinfo=timezone.utc).timestamp())
    ends, mids = {c["end_period_ts"]: c for c in candles}, []
    for at in (ENTRY, EXIT):
        c = ends.get(base + at // 1000) or {}
        b, a = (float((c.get(k) or {}).get("close") or 0) for k in ("bid", "ask"))
        if not 0 < b < a:
            return None
        mids.append(50 * (a + b))
    return (mids[0] - mids[1]) / PIP - 1


def perp_candles(day):
    base = int(datetime(day.year, day.month, day.day, tzinfo=timezone.utc).timestamp())
    url = f"{PERP}?start_ts={base + 50 * 60}&end_ts={base + 90 * 60}&period_interval=1"
    for i in range(8):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (research script)"}), timeout=20) as r:
                return json.load(r).get("candlesticks") or []
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            time.sleep(2 + i)
    raise OSError("Kalshi kept refusing")


def scorer(day, real, last):
    """Who scores a day. HistData decides once its files reach past it, even by
    having no quote: Kalshi's perpetual trades when currency brokers are shut
    (Christmas), and a trade nobody could make is no trade."""
    return "histdata" if day in real else "none" if last and day < last else "perp"


def forward():
    """Every settlement day the backtest never saw: HistData's own quotes when it
    has published them, Kalshi's perpetual until then. Only RECORD_FROM on counts."""
    now = datetime.now(timezone.utc)
    with tempfile.TemporaryDirectory() as tmp:
        fetch(list(months((2026, 11), (now.year, now.month))), tmp)
        ticks, sundays = load(tmp)
    ticks = {d: q for d, q in ticks.items() if d > DATA_END}
    if ticks and not clock_ok(sundays):
        return
    real = {d: p for d, p, g in trades(ticks) if g} if ticks else {}
    print(f"HistData after {DATA_END}: {len(ticks)} days")
    due = sorted(d for y, m in months((2026, 11), (now.year, now.month)) for d in gotobi_days(y, m)
                 if d > DATA_END and datetime(d.year, d.month, d.day, 1, 30, tzinfo=timezone.utc) < now)
    count = []
    for d in due:
        who = scorer(d, real, max(ticks, default=None))
        p, src = ((real[d], "HistData bid and ask") if who == "histdata" else
                  (None, "HistData has later days and no quote here, so no trade") if who == "none" else
                  (perp_pips(d, perp_candles(d)), "Kalshi perpetual, less 1 pip"))
        print(f"  {d}  {'no quote' if p is None else f'{p:+6.1f} pips'}  {src}{'' if d >= RECORD_FROM else '  (before the record, not counted)'}")
        if p is not None and d >= RECORD_FROM:
            count.append(p)
        time.sleep(1)
    if len(count) > 1:
        n, m, _, t = stats(count)
        print(f"RECORD: {n} trades, {m:+.2f} pips a trade, t {t:.2f} (judged at 36 and 72)")
    else:
        print(f"RECORD: {len(count)} trades so far (judged at 36 and 72)")


def test():
    stamp = "{} {}{}{:03d},{:.3f},{:.3f},0\n".format
    raw = [stamp("20240701", "2054", "59", 900, 161.100, 161.104),    # summer: 00:54:59.9 UTC, the entry quote
           stamp("20240701", "2055", "00", 0, 161.300, 161.304),      # at 00:55:00.000: one tick too late to be the entry
           stamp("20240701", "2124", "30", 0, 161.040, 161.047),      # 01:24:30, the exit quote
           stamp("20240701", "1954", "59", 0, 150.000, 150.001),      # 23:54:59 UTC: an hour early, not kept
           stamp("20240115", "1954", "10", 0, 145.500, 145.510),      # winter: 00:54:10
           stamp("20240115", "2023", "59", 0, 145.300, 145.310),      # 01:23:59: over a minute before the exit
           stamp("20240707", "1700", "04", 0, 160.7, 160.8)]          # Sunday open, summer: 21:00:04 UTC
    global TICKS
    kept, TICKS = TICKS, tempfile.mkdtemp()
    with gzip.open(os.path.join(TICKS, "x.csv.gz"), "wt") as g:
        assert keep(raw, g) == 4, "four quotes fall in the wanted minutes"
    days, sundays = load()
    TICKS = kept
    assert sundays == [datetime(2024, 7, 7, 21, 0, 4)], sundays
    q = days[date(2024, 7, 2)]
    assert quote(q, ENTRY) == (161.100, 161.104) and quote(q, ENTRY + 5000) == (161.300, 161.304)
    assert quote(q, EXIT) == (161.040, 161.047) and quote(q, OPEN) is None
    assert quote(days[date(2024, 1, 16)], ENTRY) == (145.500, 145.510)
    assert quote(q, EXIT + 31_000) is None, "a quote 61 seconds old is no quote"
    r = trades(days)
    assert len(r) == 1 and r[0][0] == date(2024, 7, 2) and abs(r[0][1] - 5.3) < 1e-6 and r[0][2] is False, r
    assert abs(spread(q, ENTRY) - 0.4) < 1e-6 and spread(q, OPEN) is None
    five = {date(2024, 7, 5): ((ENTRY - 1, EXIT - 1), (161.0, 161.2), (161.01, 161.21))}
    assert trades(five)[0][2] is True and abs(trades(five)[0][1] + 21) < 1e-6, "the 5th is a settlement day; a rise loses"
    assert list(months())[0] == (2021, 1) and list(months())[-1] == (2026, 11) and len(list(months())) == 71
    b = int(datetime(2026, 12, 31, tzinfo=timezone.utc).timestamp())
    c = [{"end_period_ts": b + 55 * 60, "bid": {"close": "1.6153"}, "ask": {"close": "1.6157"}},
         {"end_period_ts": b + 54 * 60, "bid": {"close": "1.7000"}, "ask": {"close": "1.7001"}},
         {"end_period_ts": b + 85 * 60, "bid": {"close": "1.6148"}, "ask": {"close": "1.6150"}}]
    assert abs(perp_pips(date(2026, 12, 31), c) - 5) < 1e-6, "161.55 to 161.49 is 6 pips, less 1"
    assert perp_pips(date(2026, 12, 31), c[:2]) is None and perp_pips(date(2026, 12, 30), c) is None
    c[2]["ask"] = {"close": None}
    assert perp_pips(date(2026, 12, 31), c) is None, "an empty side is no quote"
    assert list(months((2026, 11), (2027, 1))) == [(2026, 11), (2026, 12), (2027, 1)]
    xmas, eve = date(2026, 12, 25), date(2026, 12, 31)
    assert scorer(eve, {eve: 1.0}, eve) == "histdata"
    assert scorer(xmas, {}, None) == "perp" and scorer(xmas, {}, xmas) == "perp", "not published, or cut off that day: the stand-in"
    assert scorer(xmas, {eve: 1.0}, eve) == "none", "published past it with no quote at the fix: no trade"
    print("tokyo-fix-quotes: ok")


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    if mode == "--test":
        return test()
    if mode == "--fetch":
        return fetch()
    if mode == "--forward":
        return forward()
    days, sundays = load()
    rows = trades(days)
    have = {fn[:6] for fn in os.listdir(TICKS) if fn.endswith(".csv.gz")}
    print(f"tick files {len(have)} of 71, missing {[f'{y}{m:02d}' for y, m in months() if f'{y}{m:02d}' not in have]}; "
          f"weekdays priced {len(rows)} ({sum(g for *_, g in rows)} settlement), {rows[0][0]}..{rows[-1][0]}")
    import importlib.util
    spec = importlib.util.spec_from_file_location("fix", os.path.join(os.path.dirname(os.path.abspath(__file__)), "tokyo-fix.py"))
    fix = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(fix)
    bars = fix.load()
    gap = [abs(quote(days[d], at)[0] - bars[(d, at // MIN - 1)]) / PIP for d, _, _ in rows for at in (ENTRY, EXIT)
           if (d, at // MIN - 1) in bars]
    same = sum(g < 0.11 for g in gap) / len(gap)
    print(f"  bids against the minute bars: {len(gap)} compared, {100 * same:.1f}% within 0.1 pip, worst {max(gap):.1f} pips")
    if not clock_ok(sundays) or same < 0.95 or mode != "--score":
        return None

    def line(label, v):
        n, m, _, t = stats(v)
        print(f"  {label:44s} {n:5d} {m:+7.2f} pips  t {t:6.2f}  won {100 * sum(x > 0 for x in v) / n:5.1f}%")
        return m, t
    print("\nShort 09:55 to 10:25 Tokyo, sold at the bid and bought back at the ask, 2021-01 on")
    S, C = [p for _, p, g in rows if g], [p for _, p, g in rows if not g]
    m, t = line("settlement days", S)
    line("ordinary days", C)
    diff, td = welch(S, C)
    print(f"  settlement minus ordinary: {diff:+.2f} pips, t {td:.2f}")
    print(f"VERDICT: {'PASS' if m > 0 and t >= 2 and diff > 0 and td >= 2 else 'FAIL'}")
    print("\nREFERENCE ONLY")
    for lab, late in (("both ends 5 seconds late", 5000), ("both ends 60 seconds late", MIN)):
        line(lab, [p for _, p, g in trades(days, late) if g])
    for y in range(2021, 2027):
        line(f"  {y}", [p for d, p, g in rows if g and d.year == y])
    for lab, at in (("09:30", OPEN), ("09:55", ENTRY), ("10:25", EXIT)):
        for who, flag in (("settlement", True), ("ordinary", False)):
            v = [x for d, _, g in rows if g is flag for x in [spread(days[d], at)] if x is not None]
            print(f"  spread in the minute before {lab}, {who} days: average {mean(v):.2f} pips, median {median(v):.2f}")
    print(f"  extra round-trip cost that brings settlement days to zero: {m:.2f} pips")
    return None


if __name__ == "__main__":
    main()
