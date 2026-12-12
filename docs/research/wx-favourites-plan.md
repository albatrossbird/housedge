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
