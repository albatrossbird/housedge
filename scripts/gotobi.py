#!/usr/bin/env python3
"""Gotobi USD/JPY (docs/research/gotobi-plan.md).

  python3 -I scripts/gotobi.py --fetch      download HistData's free one-minute files into .gotobi-cache/
  python3 -I scripts/gotobi.py --plumbing   data checks only, no window return computed
  python3 -I scripts/gotobi.py --score

HistData says its stamps are UTC-5 all year. They are not: the clock moves
with summer time (hours_to_utc below), and every score first checks it
against the market's own open and close. The downloaded files are third-party data: cached, gitignored, never
committed, and read only as numbers.
"""
import argparse
import calendar
import http.cookiejar
import io
import math
import os
import re
import sys
import time
import urllib.parse
import urllib.request
import zipfile
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

CACHE = ".gotobi-cache"
FIRST_YEAR, LAST = 2006, date(2026, 11, 30)
PIP = 0.01
HALF = date(2016, 1, 1)
# Fixed-date Japanese public holidays (reference row only).
JP_FIXED = {(1, 1), (2, 11), (2, 23), (4, 29), (5, 3), (5, 4), (5, 5), (8, 11), (11, 3), (11, 23)}


def fetch():
    os.makedirs(os.path.join(CACHE, "raw"), exist_ok=True)
    jobs = [(str(y), str(y), f"{y}") for y in range(FIRST_YEAR, LAST.year)]
    jobs += [(f"{LAST.year}/{m}", f"{LAST.year}{m:02d}", f"{LAST.year}{m:02d}") for m in range(1, LAST.month + 1)]
    for path, datemonth, name in jobs:
        out = os.path.join(CACHE, "raw", f"USDJPY_M1_{name}.zip")
        if os.path.exists(out) and os.path.getsize(out) > 10000:
            continue
        cj = http.cookiejar.CookieJar()
        op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
        op.addheaders = [("User-Agent", "Mozilla/5.0 (research script)")]
        page_url = f"https://www.histdata.com/download-free-forex-historical-data/?/ascii/1-minute-bar-quotes/usdjpy/{path}"
        html = op.open(page_url, timeout=60).read().decode("utf-8", "replace")
        tk = re.search(r'name="tk" id="tk" value="([0-9a-f]+)"', html)
        if not tk:
            print(f"  {name}: no download token on the page")
            continue
        body = urllib.parse.urlencode({"tk": tk.group(1), "date": path.split("/")[0], "datemonth": datemonth,
                                       "platform": "ASCII", "timeframe": "M1", "fxpair": "USDJPY"}).encode()
        req = urllib.request.Request("https://www.histdata.com/get.php", data=body,
                                     headers={"Referer": page_url, "Content-Type": "application/x-www-form-urlencoded"})
        data = op.open(req, timeout=180).read()
        if not data.startswith(b"PK"):
            print(f"  {name}: not a zip ({len(data)} bytes)")
            continue
        with open(out + ".tmp", "wb") as f:
            f.write(data)
        os.replace(out + ".tmp", out)
        print(f"  {name}: {len(data) / 1e6:.1f} MB")
        time.sleep(2)


NEW_YORK, LONDON = ZoneInfo("America/New_York"), ZoneInfo("Europe/London")
_HOURS = {}


def hours_to_utc(day):
    """Hours to add to a HistData stamp on this date to get UTC: 5 in winter,
    4 in summer. The files keep New York's clock to 2018 and London's minus
    five hours from 2019, so the change dates differ. Found 2026-12-24;
    until then every summer day was read an hour early."""
    if day not in _HOURS:
        noon = datetime(day.year, day.month, day.day, 12)
        if day.year <= 2018:
            _HOURS[day] = -int(noon.replace(tzinfo=NEW_YORK).utcoffset().total_seconds() // 3600)
        else:
            _HOURS[day] = 5 - int(noon.replace(tzinfo=LONDON).utcoffset().total_seconds() // 3600)
    return _HOURS[day]


def season(day):
    noon = datetime(day.year, day.month, day.day, 12)
    us = bool(noon.replace(tzinfo=NEW_YORK).dst())
    return "clocks apart" if us != bool(noon.replace(tzinfo=LONDON).dst()) else "summer" if us else "winter"


def clock_check(stamps):
    """The spot FX week opens at 17:00 New York on Sunday. stamps: UTC minutes
    with a bar. Returns {era and season: (Sundays, share opening 16:30-17:30)};
    a clock error is a whole hour, so anything under 90% means it changed again."""
    first = {}
    for t in stamps:
        if t.weekday() == 6 and t.hour >= 12 and (t.date() not in first or t < first[t.date()]):
            first[t.date()] = t
    out = {}
    for d, t in first.items():
        ny = t.replace(tzinfo=ZoneInfo("UTC")).astimezone(NEW_YORK)
        n, ok = out.get(k := ("to 2018, " if d.year <= 2018 else "from 2019, ") + season(d), (0, 0))
        out[k] = (n + 1, ok + (990 <= ny.hour * 60 + ny.minute <= 1050))
    return {k: (n, ok / n) for k, (n, ok) in sorted(out.items())}


def clock_ok(stamps):
    c = clock_check(stamps)
    print("  week opens at 17:00 New York:", ", ".join(f"{k} {100 * s:.0f}% of {n}" for k, (n, s) in c.items()))
    bad = [k for k, (n, s) in c.items() if s < 0.9 and n >= 3]
    if bad or not c:
        print("CLOCK CHECK FAILS: the files' clock is not what hours_to_utc assumes; nothing is scored", bad)
    return bool(c) and not bad


def load():
    """minute (UTC, as a datetime) -> close, for every bar."""
    bars = {}
    raw = os.path.join(CACHE, "raw")
    for fn in sorted(os.listdir(raw)):
        if not fn.endswith(".zip"):
            continue
        with zipfile.ZipFile(os.path.join(raw, fn)) as z:
            for member in z.namelist():
                if not member.lower().endswith(".csv"):
                    continue
                for line in io.TextIOWrapper(z.open(member), encoding="ascii", errors="replace"):
                    p = line.strip().split(";")
                    if len(p) < 5 or len(p[0]) != 15:
                        continue
                    try:
                        t = datetime.strptime(p[0], "%Y%m%d %H%M%S")
                        bars[t + timedelta(hours=hours_to_utc(t.date()))] = float(p[4])
                    except ValueError:
                        continue
    return bars


def price_at(bars, t):
    """Close of the bar ending at t: the last bar starting in [t-5m, t-1m]."""
    for k in range(1, 6):
        v = bars.get(t - timedelta(minutes=k))
        if v is not None:
            return v
    return None


def gotobi_days(y, m):
    last = calendar.monthrange(y, m)[1]
    out = set()
    for d in (5, 10, 15, 20, 25):
        x = date(y, m, d)
        while x.weekday() >= 5:
            x -= timedelta(days=1)
        out.add(x)
    x = date(y, m, last)
    while x.weekday() >= 5:
        x -= timedelta(days=1)
    out.add(x)
    return out


def tag(x):
    kinds = []
    if x.day in (5, 10, 15, 20, 25):
        kinds.append("fifth")
    last = date(x.year, x.month, calendar.monthrange(x.year, x.month)[1])
    while last.weekday() >= 5:
        last -= timedelta(days=1)
    if x == last:
        kinds.append("monthend")
    return kinds


def trades(bars, exit_h=0, exit_m=55):
    G, C, missing = [], [], 0
    gset = set()
    d = date(FIRST_YEAR, 1, 1)
    while d <= LAST:
        if d.day == 1:
            gset |= gotobi_days(d.year, d.month)
        if d.weekday() < 5:
            t0 = datetime(d.year, d.month, d.day) - timedelta(hours=6)             # 18:00 UTC the day before = 03:00 Tokyo
            t1 = datetime(d.year, d.month, d.day, exit_h, exit_m)                  # 00:55 UTC = 09:55 Tokyo
            a, b = price_at(bars, t0), price_at(bars, t1)
            if a is None or b is None:
                missing += 1
            else:
                row = {"d": d, "pips": (b - a) / PIP, "g": d in gset}
                (G if row["g"] else C).append(row)
        d += timedelta(days=1)
    return G, C, missing


def stats(v):
    n = len(v)
    if n < 2:
        return n, 0.0, 0.0, 0.0
    m = sum(v) / n
    sd = math.sqrt(sum((x - m) ** 2 for x in v) / (n - 1))
    return n, m, sd, m / (sd / math.sqrt(n)) if sd else 0.0


def welch(a, b):
    na, ma, sa, _ = stats(a)
    nb, mb, sb, _ = stats(b)
    se = math.sqrt(sa ** 2 / na + sb ** 2 / nb)
    return ma - mb, (ma - mb) / se if se else 0.0


def main():
    ap = argparse.ArgumentParser()
    for f in ("fetch", "plumbing", "score"):
        ap.add_argument(f"--{f}", action="store_true")
    a = ap.parse_args()
    if a.fetch:
        fetch()
        return 0
    bars = load()
    print(f"GOTOBI USD/JPY: {'SCORE' if a.score else 'PLUMBING'}; {len(bars):,} one-minute bars "
          f"({min(bars).date() if bars else '-'} .. {max(bars).date() if bars else '-'})")
    G, C, missing = trades(bars)
    per_year = {}
    for r in G + C:
        per_year[r["d"].year] = per_year.get(r["d"].year, 0) + 1
    print(f"  weekdays with both prices: {len(G) + len(C)} ({len(G)} gotobi, {len(C)} control); missing a price: {missing}")
    print(f"  days by year: {dict(sorted(per_year.items()))}")
    ok = len(G) >= 500
    ok = clock_ok(bars) and ok
    print("PLUMBING: clears" if ok else "PLUMBING FAILS (needs 500 gotobi days and a right clock)")
    if not a.score or not ok:
        return 0 if ok else 1

    def line(label, v, cost=1.0):
        n, m, sd, t = stats([x - cost for x in v])
        won = sum(1 for x in v if x - cost > 0) / (len(v) or 1)
        return f"  {label:44s} {n:5d}  {m:+7.2f} pips  t {t:6.2f}  won {100 * won:5.1f}%"
    g = [r["pips"] for r in G]
    c = [r["pips"] for r in C]
    g1 = [r["pips"] for r in G if r["d"] < HALF]
    g2 = [r["pips"] for r in G if r["d"] >= HALF]
    n, m, _, t = stats([x - 1.0 for x in g])
    diff, tdiff = welch(g, c)
    _, m1, _, _ = stats([x - 1.0 for x in g1])
    _, m2, _, _ = stats([x - 1.0 for x in g2])
    print("\nTHE PRIMARY: long USD/JPY 03:00-09:55 Tokyo on gotobi days, 1.0 pip round trip")
    print(line("gotobi days", g))
    print(line("  2006-2015", g1))
    print(line("  2016-2026", g2))
    print(line("control days (same window, every other weekday)", c))
    print(f"  gotobi minus control, before costs: {diff:+.2f} pips, t {tdiff:.2f} (Welch)")
    ok = n >= 500 and m > 0 and t >= 2 and tdiff >= 2 and m1 > 0 and m2 > 0
    print(f"VERDICT: {'PASS' if ok else 'FAIL'}  ({m:+.2f} pips a trade after 1 pip, t {t:.2f}; vs control {diff:+.2f}, t {tdiff:.2f}; "
          f"halves {m1:+.2f} / {m2:+.2f}; {n} trades)")

    print("\nREFERENCE ONLY (never a second chance)")
    print(line("cost 1.5 pips", g, 1.5))
    G9, C9, _ = trades(bars, 0, 0)
    print(line("exit 09:00 Tokyo", [r["pips"] for r in G9]))
    print(line("month-end day only", [r["pips"] for r in G if "monthend" in tag(r["d"])]))
    print(line("5/10/15/20/25 only", [r["pips"] for r in G if "fifth" in tag(r["d"]) and "monthend" not in tag(r["d"])]))
    print(line("dropping fixed-date Japanese holidays", [r["pips"] for r in G if (r["d"].month, r["d"].day) not in JP_FIXED]))
    print(line("2021 onwards", [r["pips"] for r in G if r["d"].year >= 2021]))
    for y in sorted(set(r["d"].year for r in G)):
        gy = [r["pips"] for r in G if r["d"].year == y]
        cy = [r["pips"] for r in C if r["d"].year == y]
        _, mg, _, tg = stats([x - 1.0 for x in gy])
        _, mc, _, _ = stats(cy)
        print(f"    {y}: gotobi {mg:+6.2f} pips after cost (t {tg:5.2f}, n {len(gy)}); control {mc:+6.2f} before cost")
    print("\nUpper bound: HistData bid closes, a fixed 1-pip cost, no slippage at 18:00 UTC.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
