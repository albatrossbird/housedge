# USD/JPY short after the 09:55 Tokyo fix: plan, fixed before any data is read

Written 2026-12-23 from the top of the scoreboard Queue (`ideas.md`,
2026-12-18, 12-19 and 12-23). The claim: importers' dollar buying pushes
USD/JPY up into the 09:55 fix and the push reverses after it. Four public
backtests say so, with exits at 10:20, 10:25, 11:00 and 15:00 Tokyo; they
disagree on whether ordinary days work too. The exits were picked by
their authors after looking, on 2005-2026 data that covers ours. So this
is a check of a published result, not a discovery, and a pass can only
lead to a forward record.

Seen before writing: our own Gotobi test read USD/JPY at 03:00, 09:00 and
09:55 Tokyo on these files, never after 09:55. The authors' figures are in
`ideas.md`.

## Data (free)

HistData USD/JPY one-minute bid bars, 2006-01-01 to 2026-11-30, the
Gotobi test's files and cache. Only bars from 00:49 to 06:01 UTC are read.

## The rule (one primary cell)

- **Days:** settlement days exactly as in `gotobi-plan.md` (the 5th, 10th,
  15th, 20th, 25th and the last weekday of the month, weekend dates moved
  to the Friday before).
- **Trade:** short USD/JPY at 09:55 Tokyo (00:55 UTC), back at **10:25**
  Tokyo, each at the close of the bar ending then (or the last bar in the
  5 minutes before; none, no trade).
- **Cost:** 1.0 pip round trip, as in the Gotobi test.
- **Control:** the same trade on every other weekday.

## The bar (all four)

1. Mean after costs above zero on settlement days at **t >= 2**.
2. Settlement minus ordinary days, before costs, above zero at
   **t >= 2** (Welch).
3. Positive after costs in both 2006-2015 and 2016-2026, **and** from 2021
   on (the Gotobi test passed and was already dead in its last years).
4. At least **500** settlement-day trades.

## Reference only (never a second chance)

- Exits 11:00 and 15:00 Tokyo, the other two in the Queue. If one of them
  beats the primary, it needs t >= 2.4 (three exits tried) on points 1 and
  2 even to be called a candidate.
- The control days after costs; 2010-15 alone; by year.
- Entry one minute later (09:56); cost 0.5, 1.5 and 2.0 pips.
- Month-end alone, the 5/10/.../25 alone, no fixed-date Japanese holidays.

## Stop rule

FAIL: the post-fix short stops, and is not retried on other pairs or
exits. PASS: a forward paper record on the same rule from the next
settlement day, scored monthly beside the Gotobi one. No money either way
without the user.

## What a pass would not show

That OANDA's quote is 1 pip wide in the minutes after the fix, or that the
move has not been traded away since the posts.

## Result, 2026-12-23: FAIL

`python3 -I scripts/tokyo-fix.py --score`, once. 5,343 weekdays priced
(1,480 settlement, 3,863 ordinary), 2006-01-03..2026-11-13; the files stop
at 11-13 and 2023 has its known gap.

| short from 09:55 Tokyo, 1 pip round trip | trades | pips a trade | t |
|---|---|---|---|
| **settlement days, out 10:25** | 1,480 | **+0.11** | **0.34** |
| 2006-2015 | 713 | -0.19 | -0.39 |
| 2016-2026 | 767 | +0.39 | 0.87 |
| 2021 on | 408 | +0.79 | 1.14 |
| ordinary days, out 10:25 | 3,863 | -0.39 | -2.08 |

Settlement minus ordinary, before costs: +0.50 pips, t 1.33. Points 1, 2
and 3 of the bar fail. A dip of about one pip is there, and one pip is
the cost; entering a minute later loses (-0.36). The published figures
for the 10:20-10:25 exits do not hold on these files at this cost.

**Reference: out at 15:00** made +2.63 pips on settlement days (t 2.92)
and +2.53 more than ordinary days (t 2.48), over the 2.4 set in advance,
so it may be called a candidate. It is not taken further:

- The stop rule closes the post-fix short on every exit.
- It is not fresh evidence: the author published this exit on data that
  overlaps ours. 2016-2026 alone is t 1.49 and 2021 on t 1.40.
- A forward record could not settle it. At this size and spread of
  results, ~71 trades a year need about ten years to reach t 2.
- On $10,000 of USD/JPY, 2.63 pips is about $1.70 a trade, ~$120 a year.

The same arithmetic applies to the Gotobi forward record: read it as a
watch for collapse, not as a test that will pass soon. The 11:00 exit:
+0.32 pips, t 0.74.
