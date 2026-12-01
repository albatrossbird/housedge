# Political favourites on Kalshi: plan, fixed before any data is read

Written 2026-12-01 from the scoreboard queue (`ideas.md`, 2026-11-30).
A 2026 paper (arXiv 2602.19520) finds political markets on Kalshi and
Polymarket underconfident: favourites win more often than their price
says. Sports favourites failed here after fees (`sports-late-plan.md`,
`sports-half-plan.md`), so this is the political version, tested on its
own. Read before writing, for feasibility only: Kalshi lists 2,660
Politics and 2,680 Elections series, and its daily candlesticks carry the
day's closing YES bid and ask, back into the historical tier. No price
has been compared with any result.

## The rule (one primary cell)

- **Universe:** binary markets in Kalshi's Politics and Elections series
  that settled yes or no with a close between 2025-12-01 and 2026-11-28,
  and traded at least 5,000 contracts in total.
- **Decision days:** Mondays, on the daily candle that closes that day.
  This uses only what was known then: no market's close date is used to
  time the entry, because an early close is itself news.
- **Entry:** the first Monday on which one side's ask is between **60c
  and 90c** and the YES bid-ask spread is at most **5c**. YES costs the
  YES ask; NO costs 1 - the YES bid. One trade per market, 10 contracts,
  held to settlement.
- **Cost:** the taker fee at the series' own fee multiplier (read from
  `/series`), rounded up to $0.0001.

## The bar (all three)

1. Mean profit per contract after fees above zero at **t >= 2**, with
   trades grouped by **event** (outcomes in one event resolve together,
   so they are not independent).
2. Positive in both halves (close before / from 2026-06-01).
3. At least **200 trades** across at least **60 events**.

## Reference only (never a second chance)

- Bands 50-60c and 90-97c.
- Politics and Elections separately.
- No spread limit.
- Return on capital a year: profit over the money tied up and the days
  it was tied up. Long holds can pass the bar and still beat cash by
  little.
- Days held at entry, in buckets (computed after the fact; reference
  only).
- Calibration: price against how often the favourite won, by 5c bucket.

## Stop rule

If it fails, political favourites stop, and the favourite-longshot family
on Kalshi is closed for now (sports and politics both tested). If it
passes, it needs its return on capital against cash, then a paper record
on markets closing after 2026-11-28.

## What a pass would not show

- Size: a day's closing quote is not depth.
- Survivorship: markets still open on 2026-11-28 are not in the sample,
  and the volume filter reads each market's whole-life volume.
- That 2026's political calendar repeats.
