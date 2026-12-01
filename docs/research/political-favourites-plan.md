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

## Result, 2026-12-01: FAIL, and the wrong sign

`node scripts/political-favourites.mjs --score`. Plumbing cleared: 5,339
series, 11,924 settled markets with 5,000+ contracts in 3,499 events
(7,400 from the historical tier), 89 with no daily candles, 6,328 with a
primary entry in 2,573 events.

| buy the favourite at 60-90c, hold | trades | events | won | paid | per contract | t (by event) | on capital a year | median hold |
|---|---|---|---|---|---|---|---|---|
| **rule** | 6,328 | 2,573 | 75.2% | 0.776 | **-3.62c** | **-6.14** | -16.5% | 48d |
| closes before 2026-06-01 | 1,794 | 774 | 76.8% | 0.774 | -1.73c | -1.61 | -8.9% | 42d |
| closes from 2026-06-01 | 4,534 | 1,858 | 74.5% | 0.777 | -4.36c | -6.22 | -19.0% | 51d |

- **Kalshi's political favourites are priced too high, not too low.**
  Paid 77.6c on average, won 75.2%. The paper's underconfidence does not
  appear on Kalshi's closing asks over this year; the fee and the spread
  are on top of that.
- **Every reference row loses** (never a second chance): 50-60c -5.01c,
  90-97c -1.53c (t -3.85), Politics series -1.77c, Elections -4.95c,
  no spread limit -7.49c. Longest holds (180+ days) come closest to zero
  (-0.60c, t -0.46), which is still below cash.
- **Calibration** (paid / won, by 5c bucket): 0.620 / 0.641, 0.670 /
  0.605, 0.719 / 0.708, 0.770 / 0.731, 0.821 / 0.794, 0.871 / 0.843.
  Only the lowest bucket wins more than it pays, by less than the spread.
- The mirror (buying the underdog) is not a finding: it was not the
  plan, it pays the spread too, and a reading picked from this table
  would be a candidate at most.

**Stop rule applied:** political favourites stop, and the
favourite-longshot family on Kalshi is closed for now (sports and
politics both failed).
