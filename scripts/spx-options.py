#!/usr/bin/env python3
"""Selling S&P 500 options, the gate (docs/research/spx-options-plan.md).

  python3 -I scripts/spx-options.py --plumbing   coverage only
  python3 -I scripts/spx-options.py --score

Free data: Cboe benchmark index histories and FRED's 3-month T-bill.
Downloaded into .spx-cache/ (gitignored) and read only as numbers.
"""
import argparse
import math
import os
import sys
import urllib.request
from datetime import date, datetime

CACHE = ".spx-cache"
INDICES = ["CNDR", "PUT", "BXM", "BFLY"]
URL = "https://cdn.cboe.com/api/global/us_indices/daily_prices/{}_History.csv"
FRED = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=TB3MS"
END = date(2026, 11, 30)


def get(name, url):
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, name)
    if not os.path.exists(p):
        req = urllib.request.Request(url, headers={"User-Agent": "research-script"})
        data = urllib.request.urlopen(req, timeout=60).read()
        with open(p + ".tmp", "wb") as f:
            f.write(data)
        os.replace(p + ".tmp", p)
    return open(p, encoding="utf-8", errors="replace").read().splitlines()


def month_ends(sym):
    """(year, month) -> last close of the month."""
    out = {}
    for line in get(f"{sym}.csv", URL.format(sym))[1:]:
        parts = line.split(",")
        if len(parts) < 2:
            continue
        try:
            d = datetime.strptime(parts[0].strip(), "%m/%d/%Y").date()
            v = float(parts[1])
        except ValueError:
            continue
        if d <= END and v > 0:
            out[(d.year, d.month)] = v          # rows are in date order, so the last one wins
    return out


def tbill():
    out = {}
    for line in get("TB3MS.csv", FRED)[1:]:
        p = line.split(",")
        try:
            d = datetime.strptime(p[0], "%Y-%m-%d").date()
            out[(d.year, d.month)] = float(p[1]) / 100
        except (ValueError, IndexError):
            continue
    return out


def excess(sym, tb):
    me = month_ends(sym)
    keys = sorted(me)
    rows = []
    for a, b in zip(keys, keys[1:]):
        if (b[0] * 12 + b[1]) - (a[0] * 12 + a[1]) != 1 or a not in tb:
            continue
        r = me[b] / me[a] - 1
        rf = tb[a] / 12                          # last month's 3-month rate, earned over this month
        rows.append({"m": b, "r": r, "x": r - rf})
    return rows


def stats(v):
    n = len(v)
    if n < 2:
        return n, 0.0, 0.0, 0.0
    m = sum(v) / n
    sd = math.sqrt(sum((x - m) ** 2 for x in v) / (n - 1))
    return n, m, sd, (m / (sd / math.sqrt(n)) if sd else 0.0)


def worst12(v):
    w = 0.0
    for i in range(len(v) - 11):
        g = 1.0
        for x in v[i:i + 12]:
            g *= 1 + x
        w = min(w, g - 1)
    return w


def line(label, rows):
    x = [r["x"] for r in rows]
    n, m, sd, t = stats(x)
    sharpe = m / sd * math.sqrt(12) if sd else 0.0
    worst = min(x) if x else 0.0
    erase = (-worst / m) if m > 0 else float("nan")
    return (f"  {label:30s} {n:4d}  {100 * m:+6.3f}%/mo  t {t:5.2f}  Sharpe {sharpe:5.2f}  "
            f"worst {100 * worst:+7.2f}% ({erase:5.1f} avg months)  worst 12m {100 * worst12(x):+7.2f}%")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--plumbing", action="store_true")
    ap.add_argument("--score", action="store_true")
    a = ap.parse_args()
    tb = tbill()
    print(f"S&P 500 OPTION SELLING GATE: {'SCORE' if a.score else 'PLUMBING'}; T-bill months {len(tb)} "
          f"({min(tb)}..{max(tb)})")
    series = {}
    for s in INDICES:
        rows = excess(s, tb)
        series[s] = rows
        print(f"  {s}: {len(rows)} months, {rows[0]['m'] if rows else '-'} .. {rows[-1]['m'] if rows else '-'}")
    ok = len(series["CNDR"]) >= 120
    print("PLUMBING: clears" if ok else "PLUMBING FAILS (needs 120 CNDR months)")
    if not a.score or not ok:
        return 0 if ok else 1
    P = series["CNDR"]
    h = len(P) // 2
    n, m, _, t = stats([r["x"] for r in P])
    _, m1, _, _ = stats([r["x"] for r in P[:h]])
    _, m2, _, _ = stats([r["x"] for r in P[h:]])
    worst = min(r["x"] for r in P)
    erase = -worst / m if m > 0 else float("inf")
    print("\nTHE PRIMARY: CNDR (Cboe S&P 500 iron condor) monthly return minus the 3-month T-bill")
    print(line("CNDR", P))
    print(line(f"  first half (to {P[h - 1]['m']})", P[:h]))
    print(line(f"  second half (from {P[h]['m']})", P[h:]))
    ok = m > 0 and t >= 2 and m1 > 0 and m2 > 0
    print(f"VERDICT: {'PASS' if ok else 'FAIL'}  ({100 * m:+.3f}% a month over cash, t {t:.2f}; halves "
          f"{100 * m1:+.3f}% / {100 * m2:+.3f}%; worst month {100 * worst:+.2f}%, {erase:.1f} average months)")
    if ok and erase > 24:
        print("  but the worst month erases more than 24 average months: recorded as not worth selling")
    print("\nREFERENCE ONLY (never a second chance)")
    for s in ["PUT", "BXM", "BFLY"]:
        print(line(s, series[s]))
    for lo, hi in [(1986, 1990), (1990, 2000), (2000, 2010), (2010, 2020), (2020, 2027)]:
        print(line(f"  CNDR {lo}-{hi - 1}", [r for r in P if lo <= r["m"][0] < hi]))
    print(line("  CNDR 2015 onwards", [r for r in P if r["m"][0] >= 2015]))
    print(line("  CNDR raw (no T-bill taken off)", [{"x": r["r"]} for r in P]))
    print("\nUpper bound: Cboe's indices trade at its settlement and opening prices with no bid-ask and no commissions.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
