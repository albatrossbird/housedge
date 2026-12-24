#!/usr/bin/env python3
"""USD/JPY short after the 09:55 Tokyo fix (docs/research/tokyo-fix-plan.md).

  python3 -I scripts/gotobi.py --fetch         the files, shared with the Gotobi test
  python3 -I scripts/tokyo-fix.py --test       day and sign checks on made-up bars
  python3 -I scripts/tokyo-fix.py --plumbing   counts only, no return computed
  python3 -I scripts/tokyo-fix.py --score
"""
import io
import os
import sys
import tempfile
import zipfile
from datetime import date, datetime, timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gotobi import (CACHE, FIRST_YEAR, HALF, JP_FIXED, LAST, PIP, clock_check, clock_ok, gotobi_days,  # noqa: E402
                    hours_to_utc, stats, tag, welch)

ENTRY = (0, 55)                                   # 09:55 Tokyo, in UTC
EXITS = {"10:25": (1, 25), "11:00": (2, 0), "15:00": (6, 0)}
PRIMARY = "10:25"


def load(sundays=None):
    """(date, minute of the UTC day) -> close, for bars starting 00:49..06:01 UTC.
    sundays, if given, collects the UTC stamps of Sunday-evening bars for clock_ok."""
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
                    # 00:49-06:01 UTC is 19:49-01:01 on the files' winter clock and 20:49-02:01 on the summer one
                    if line[9:11] not in ("15", "16", "17", "18", "19", "20", "21", "22", "23", "00", "01", "02"):
                        continue
                    p = line.strip().split(";")
                    if len(p) < 5 or len(p[0]) != 15:
                        continue
                    d = date(int(p[0][:4]), int(p[0][4:6]), int(p[0][6:8]))
                    mins = int(p[0][9:11]) * 60 + int(p[0][11:13]) + 60 * hours_to_utc(d)
                    if sundays is not None and d.weekday() == 6 and mins < 1440:
                        sundays.append(datetime(d.year, d.month, d.day) + timedelta(minutes=mins))
                    if mins >= 1440:
                        d, mins = d + timedelta(days=1), mins - 1440
                    if 49 <= mins <= 361:
                        bars[(d, mins)] = float(p[4])
    return bars


def price_at(bars, d, hm):
    """Close of the bar ending at hm: the last bar starting in the 5 minutes before."""
    m = hm[0] * 60 + hm[1]
    return next((bars[(d, m - k)] for k in range(1, 6) if (d, m - k) in bars), None)


def trades(bars, exit_hm, entry=ENTRY):
    """Every weekday: pips made by a short from entry to exit, before costs."""
    rows, missing, gset, d = [], 0, set(), date(FIRST_YEAR, 1, 1)
    while d <= LAST:
        if d.day == 1:
            gset |= gotobi_days(d.year, d.month)
        if d.weekday() < 5:
            a, b = price_at(bars, d, entry), price_at(bars, d, exit_hm)
            if a is None or b is None:
                missing += 1
            else:
                rows.append((d, (a - b) / PIP, d in gset))
        d += timedelta(days=1)
    return rows, missing


def test():
    f = date(2024, 5, 24)                          # the 25th is a Saturday, so Friday the 24th settles
    bars = {(f, 54): 157.00, (f, 84): 156.90, (date(2024, 5, 23), 54): 157.0, (date(2024, 5, 23), 80): 157.05}
    rows, _ = trades(bars, EXITS["10:25"])
    got = {d: (round(p, 6), g) for d, p, g in rows}
    assert got == {f: (10.0, True), date(2024, 5, 23): (-5.0, False)}, got   # short gains when the price falls
    assert price_at({(f, 49): 1.0}, f, ENTRY) is None                        # six minutes old is too old
    # The files' clock: New York's to 2018, London's minus five hours from 2019.
    for day, want in ((date(2015, 7, 1), 4), (date(2015, 1, 15), 5), (date(2015, 3, 16), 4), (date(2006, 3, 28), 5),
                      (date(2022, 7, 1), 4), (date(2022, 1, 14), 5), (date(2022, 3, 16), 5), (date(2022, 11, 2), 5)):
        assert hours_to_utc(day) == want, (day, hours_to_utc(day))
    # A real file read end to end: 20:54 on a summer evening is 00:54 UTC, 09:54 in Tokyo; in winter it is 19:54.
    global CACHE
    keep, CACHE = CACHE, tempfile.mkdtemp()
    os.makedirs(os.path.join(CACHE, "raw"))
    with zipfile.ZipFile(os.path.join(CACHE, "raw", "x.zip"), "w") as z:
        z.writestr("x.csv", "20240701 205400;1;1;1;161.10;0\n20240701 195400;1;1;1;161.50;0\n"
                            "20240115 195400;1;1;1;145.20;0\n20240115 205400;1;1;1;145.90;0\n"
                            "20240702 015900;1;1;1;161.70;0\n20240702 020000;1;1;1;161.80;0\n"
                            "20240707 170000;1;1;1;160.70;0\n")
    sun = []
    got = load(sun)
    CACHE = keep
    assert got[(date(2024, 7, 2), 54)] == 161.10 and got[(date(2024, 1, 16), 54)] == 145.20, got
    assert (date(2024, 7, 1), 1434) not in got and got[(date(2024, 7, 2), 359)] == 161.70, got   # 23:54 UTC is not read; 05:59 is
    assert got[(date(2024, 7, 2), 360)] == 161.80, got                        # and 06:00, on the summer clock's 02:00
    assert sun == [datetime(2024, 7, 7, 21, 0)], sun                          # Sunday 17:00 New York in summer
    assert clock_check(sun) == {"from 2019, summer": (1, 1.0)}
    assert clock_check([datetime(2024, 7, 7, 22, 0)]) == {"from 2019, summer": (1, 0.0)}   # the old reading fails
    print("tokyo-fix: ok")


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    if mode == "--test":
        return test()
    sundays = []
    bars = load(sundays)
    rows, missing = trades(bars, EXITS[PRIMARY])
    years = {}
    for d, _, g in rows:
        years.setdefault(d.year, [0, 0])[0 if g else 1] += 1
    print(f"{len(bars):,} bars {min(bars)[0]}..{max(bars)[0]}; weekdays priced {len(rows)}, missing {missing}")
    print("settlement/ordinary days by year:", {y: tuple(v) for y, v in sorted(years.items())})
    if not clock_ok(sundays) or mode != "--score":
        return

    def line(label, v, cost=1.0):
        n, m, _, t = stats([x - cost for x in v])
        won = sum(x > cost for x in v) / (len(v) or 1)
        print(f"  {label:46s} {n:5d} {m:+7.2f} pips  t {t:6.2f}  won {100 * won:5.1f}%")
        return m, t, n

    def block(name, rows):
        S = [(d, p) for d, p, g in rows if g]
        C = [p for _, p, g in rows if not g]
        v = [p for _, p in S]
        print(f"\nShort 09:55 to {name} Tokyo, 1.0 pip round trip")
        m, t, n = line("settlement days", v)
        halves = [line("  " + lab, [p for d, p in S if a <= d < b])[0] for lab, a, b in (
            ("2006-2015", date(2006, 1, 1), HALF), ("2016-2026", HALF, date(2027, 1, 1)),
            ("2021 on", date(2021, 1, 1), date(2027, 1, 1)))]
        line("  2010-2015 (reference)", [p for d, p in S if 2010 <= d.year <= 2015])
        line("ordinary days", C)
        diff, td = welch(v, C)
        print(f"  settlement minus ordinary, before costs: {diff:+.2f} pips, t {td:.2f}")
        return S, C, (n >= 500 and m > 0 and t >= 2 and diff > 0 and td >= 2 and min(halves) > 0), m, t, diff, td

    S, C, ok, m, t, diff, td = block(PRIMARY, rows)
    print(f"VERDICT: {'PASS' if ok else 'FAIL'} ({m:+.2f} pips, t {t:.2f}; against ordinary days {diff:+.2f}, t {td:.2f})")
    print("\n--- REFERENCE ONLY (never a second chance) ---")
    for name in ("11:00", "15:00"):
        block(name, trades(bars, EXITS[name])[0])
    print("\nPrimary exit, settlement days")
    v = [p for _, p in S]
    for c in (0.5, 1.5, 2.0):
        line(f"cost {c} pips", v, c)
    late = trades(bars, EXITS[PRIMARY], (0, 56))[0]
    line("entry 09:56", [p for _, p, g in late if g])
    line("month-end only", [p for d, p in S if "monthend" in tag(d)])
    line("5/10/15/20/25 only", [p for d, p in S if "monthend" not in tag(d)])
    line("no fixed-date Japanese holidays", [p for d, p in S if (d.month, d.day) not in JP_FIXED])
    for y in sorted(years):
        a = stats([p - 1 for d, p in S if d.year == y])
        b = stats([p for d, p, g in rows if not g and d.year == y])
        print(f"    {y}: settlement {a[1]:+6.2f} after cost (t {a[3]:5.2f}, n {a[0]}); ordinary {b[1]:+6.2f} before cost")


if __name__ == "__main__":
    main()
