# Gotobi USD/JPY: plan, fixed before any data is read

Written 2026-12-03 from the scoreboard queue (`ideas.md`, 2026-12-01:
two practitioner posts, +3.54 pips after a 1-pip round trip over
2006-2025, 1,175 trades). The claim: Japanese importers buy dollars before
the 9:55 Tokyo fixing on settlement days ("gotobi": the 5th, 10th, 15th,
20th, 25th and the month's last business day), so USD/JPY rises in the
Tokyo morning on those days. Neither post tested ordinary mornings as a
control; this test does. Seen before writing: only that HistData's free
yearly USD/JPY one-minute files can be downloaded. No price has been read.

## Data (free)

HistData USD/JPY one-minute bid bars, 2006-01-01 to 2026-11-30 (HistData
says UTC-5 all year; it is not, see the correction at the end). Cached
under `.gotobi-cache/` (gitignored), never committed.

## The rule (one primary cell)

- **Gotobi days:** the 5th, 10th, 15th, 20th, 25th of each month and the
  last weekday of the month. A gotobi date on a Saturday or Sunday moves
  to the Friday before. Japanese public holidays are not modelled (a
  reference row drops the days that fall on fixed-date ones).
- **Trade:** long USD/JPY at 03:00 Tokyo (18:00 UTC the day before) and
  out at 09:55 Tokyo (00:55 UTC), from the close of the one-minute bar
  ending at each time. No trade if either bar is missing (within 5 minutes
  before).
- **Cost:** 1.0 pip round trip (0.01 yen), OANDA US's typical USD/JPY
  spread.
- **Control:** the same window on every other weekday (not gotobi).

## The bar (all four)

1. Mean profit per gotobi trade after costs above zero at **t >= 2**.
2. Gotobi minus control, before costs, at **t >= 2** (Welch). This is the
   point of the test: the window may just drift up on every day.
3. Positive after costs in both halves (2006-2015 / 2016-2026).
4. At least **500** gotobi trades.

## Reference only (never a second chance)

- Cost 1.5 pips; exit at 09:00 Tokyo; the month-end day alone; the
  5/10/15/20/25 days alone; dropping fixed-date Japanese holidays.
- By year, and 2021 onwards alone.
- The control days after costs.

## Stop rule

FAIL: Gotobi stops. PASS: a paper record on OANDA's prices from the next
gotobi day, and the size question (pips a trade against the account).

## What a pass would not show

- That OANDA fills at the bid/ask assumed, at 18:00 UTC (thin liquidity).
- That the flow has not been arbitraged away since the posts.

## Result, 2026-12-03: PASS on the bar, weakening

**Superseded 2026-12-24** by the corrected figures at the end: summer days
were read an hour early here.

`python3 -I scripts/gotobi.py --score`. Plumbing: 7.4M one-minute bars
(2006-01-03..2026-11-13); 4,229 weekdays with both prices (1,261 gotobi,
2,968 control). Mondays drop out by the rule: 03:00 Tokyo Monday is 18:00
UTC Sunday, before the FX market opens. HistData's 2023 file has a gap
(132 days of the year).

| long 03:00-09:55 Tokyo, 1 pip round trip | trades | pips a trade | t | won |
|---|---|---|---|---|
| **gotobi days** | 1,261 | **+3.20** | **3.89** | 58.7% |
| 2006-2015 | 612 | +4.63 | 4.00 | 59.8% |
| 2016-2026 | 649 | +1.86 | 1.59 | 57.6% |
| control days (every other weekday) | 2,968 | -1.29 | -2.40 | 49.4% |

Gotobi minus control, before costs: **+4.49 pips, t 4.56**. All four
parts of the bar pass.

- **It is fading.** The second half is +1.86 (t 1.59), 2021 onwards +1.60
  (t 0.94), and 2024-2026 are about zero (-0.89, +0.53, +0.66). Most of
  the full-period figure comes from 2010-2014.
- **Reference rows** (never a second chance): 1.5-pip cost +2.70 (t
  3.28); exit 09:00 +2.58; the 5/10/15/20/25 days alone +4.75 (t 4.17);
  the month-end day alone -1.66 (t -0.87); dropping fixed-date Japanese
  holidays +3.47. The month-end split is a candidate at most.
- **Size:** 3 pips on USD/JPY is about $2 a trade on 10,000 dollars
  traded, with ~60 trades a year. It is small even if it holds.

**Next (stop rule):** a forward record from 2026-12-04, scored once a
month from HistData's free monthly file, on the same rule. Trading it
needs OANDA's prices and the user's decision; nothing is traded now.

## Corrected result, 2026-12-24: still PASS, still weak since 2021

The files' clock moves with summer time; we had read every summer day as
02:00-08:55 Tokyo instead of 03:00-09:55 (the proof is in
`tokyo-fix-plan.md`). Same rule and bar, clock fixed:

| long 03:00-09:55 Tokyo, 1 pip round trip | trades | pips a trade | t | won |
|---|---|---|---|---|
| **gotobi days** | 1,271 | **+3.89** | **4.68** | 59.6% |
| 2006-2015 | 611 | +4.74 | 4.07 | 59.2% |
| 2016-2026 | 660 | +3.10 | 2.62 | 59.8% |
| control days (every other weekday) | 2,977 | -0.80 | -1.47 | 50.6% |

Gotobi minus control, before costs: **+4.69 pips, t 4.72**. The second
half now holds up on its own, but 2021 onwards is +1.69 (t 1.00) and
2024-2026 made -0.60, -3.62 and +2.74. Reference: 1.5-pip cost +3.39 (t
4.08); the 5/10/15/20/25 days alone +5.14 (t 4.81); the month-end day
alone -0.61. The forward record is read with the fixed clock.
