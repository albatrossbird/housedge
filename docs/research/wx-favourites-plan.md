# Selling weather favourites late: plan, fixed before any data is read

Written 2026-12-12, Queue item 1 (ranked first that day). A 2026 paper
(arXiv 2610.13593) finds daily-high favourites about 10 points
overpriced around 6 hours before the peak, on Polymarket over one month
out of sample. Other 2026 work finds Kalshi temperature markets well
calibrated, and our own tests found Kalshi favourites overpriced in
politics (`political-favourites-plan.md`). This tests the paper's
direction on Kalshi. No weather price has been read for it; the series
list and market format are known from `wx-confirmed-plan.md`.

## The rule (one primary cell)

- **Universe:** Kalshi's US daily-high series (`KXHIGH*`) whose rules
  name a station in `lib/weather.js`, markets that settled yes or no for
  target dates **2025-06-01..2026-11-30**. Fee multiplier from `/series`.
- **Decision time:** **10:00 local standard time** on the target day,
  about 5-6 hours before the usual afternoon peak (the climate day runs
  on standard time all year).
- **Quote:** the hourly candle that ends at the decision time: its
  closing YES bid and YES ask. Both must exist, 0 < bid <= ask < 1, and
  the spread must be at most **5c**.
- **Favourite:** a market whose YES mid is between **75c and 95c**. If an
  event (one city, one day) has more than one, take the highest mid.
- **Trade:** buy **NO** at 1 - YES bid, 10 contracts, held to
  settlement. At most one trade per event.
- **Cost:** the taker fee at the series' multiplier, rounded up to
  $0.0001.

## The bar (PASS needs all three)

1. Mean profit per contract after fees above zero at **t >= 2**, with
   trades grouped by **target date** (weather on one day moves many
   cities together, so a day is the unit, not a market).
2. Positive in both halves: target dates before 2026-03-01 and from it.
3. At least **200 trades** on at least **60 dates**.

## Plumbing (no price compared with any result)

- At least 80% of events have a usable quote at the decision time.
- The primary rule finds at least 200 entries.
If either fails, the test stops as untestable, not as a fail.

## Reference only (never a second chance)

- Decision at 07:00 and 13:00 local standard time.
- Bands 65-75c and 95-98c.
- No spread limit.
- Each city; by season.
- Before and after 2026-08-01, when the daily series' settlement source
  reportedly changed to The Weather Company.
- Calibration: how often the favourite won against its mid, by 5c bucket.

## Stop rule

If it fails, selling weather favourites stops, and the
favourite-longshot family on Kalshi is closed for now (sports, politics
and weather all tested). A reference row that would pass alone is a
candidate for a fresh test on target dates after 2026-11-30, never a
finding. If it passes, the next step is a paper record from the box's
weather recorder on dates after 2026-11-30, with the book's depth at the
decision time, then the trader.

## What a pass would not show

- **Size:** a candle's closing quote is not depth.
- **A fill:** the closing bid is the last quote of the hour, not a trade.
- That the weather of these 18 months repeats.

## Result (2026-12-12): FAIL, the wrong sign

Plumbing cleared: 8,083 of 8,198 events (98.6%) had a usable 10:00 quote,
463 primary entries on 263 dates, from 49,186 settled markets across 24
US series (21,443 candle requests).

| cell | trades | dates | NO won | NO paid | per contract |
|---|---|---|---|---|---|
| PRIMARY (10:00 LST, 75-95c, spread <=5c) | 463 | 263 | 11.9% | 17.1c | -6.14c, t -4.14 |
| half 1 (before 2026-03-01) | 70 | 57 | 8.6% | 15.1c | -7.40c, t -2.37 |
| half 2 (from 2026-03-01) | 393 | 206 | 12.5% | 17.4c | -5.92c, t -3.57 |

Every reference row is negative too: 07:00 -8.43c (t -5.23), 13:00
-3.28c (t -3.76), 65-75c -6.43c, 95-98c -3.28c, no spread limit -6.72c,
before and after the 2026-08-01 settlement-source change -5.60c and
-6.81c, every season. Of 22 series, four are positive and none
significantly (best KXHIGHTPHX +12.68c, t 1.00 on 14).

Calibration at 10:00 (YES mid bucket: markets, YES won): 75-80c 199,
78.9%; 80-85c 130, 91.5%; 85-90c 111, 88.3%; 90-95c 121, 95.9%; 95-100c
101, 98.0%. Long shots run the other way: 0-5c 8,527, 1.9%; 5-10c 4,336,
6.0%. So on these 18 months Kalshi's weather favourites were, if
anything, cheap and its long shots rich: the classic favourite-longshot
bias, not the overpriced favourites the idea assumed.

Per the stop rule, selling weather favourites stops and the
favourite-longshot family on Kalshi is closed for now: buying favourites
lost in politics (-3.62c) and in sports (-1.32c, -1.18c), and selling them
loses here. The mirror trade (buy the weather favourite at the ask) is a
candidate read off the calibration table after the fact, not a finding;
it would need its own plan, fixed first, scored only on target dates
after 2026-11-30, and has to clear the full spread plus two fees.
