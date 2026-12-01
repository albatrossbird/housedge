# The bitcoin variance premium: plan, fixed before the data is scored

Written 2026-11-29. A gate for options selling (`options-survey.md`,
test 1), not a trade. Seen before writing: nine daily DVOL values from
January 2025 (a reachability check, ~58-61). No realised volatility has
been computed and nothing has been compared.

## The question

Option sellers are paid the gap between implied volatility (what options
price in) and realised volatility (what then happens). In stock indexes
that gap is positive on average and loses badly in crashes. Is it
positive in bitcoin over 2021..2026, net of its worst months?

## Data (free)

- **Implied:** Deribit's DVOL for BTC, its 30-day implied volatility
  index, daily, from its start in 2021. The value at 00:00 UTC on day D
  (the daily candle's open).
- **Realised:** Coinbase BTC-USD daily closes. The close of UTC day D-1 is
  the price at 00:00 UTC on day D, the same moment as the DVOL reading.

## The measure

From each start day D, over the next 30 daily returns:
- realised volatility RV = sqrt(365/30 x sum of squared log returns), no
  mean subtracted, as a variance swap computes it;
- the payoff of selling 30-day variance, in volatility points:
  **(IV^2 - RV^2) / (2 x IV)**, with IV = DVOL / 100. This is a variance
  swap with vega notional 1, the cleanest stand-in for "sell options,
  hedge the rest".

**Primary:** non-overlapping 30-day blocks, starting on the first DVOL day.

## The bar (all three)

1. Mean payoff per block above zero at **t >= 2**.
2. Positive in both halves (blocks split in two by count).
3. The worst block is printed beside the mean, as the number of average
   blocks it erases. It is not a pass condition, but a premium whose worst
   month erases more than 24 average months (two years) is recorded as not
   worth selling, whatever the t.

**PASS:** test 3 (defined-risk selling on CME) goes ahead, starting with a
`dry` Databento quote. **FAIL:** bitcoin options selling stops.

## Reference only (never a second chance)

- The same on ETH (Deribit's ETH DVOL, Coinbase ETH-USD).
- Every start day (overlapping blocks), for the shape of the series.
- IV minus RV in plain volatility points.
- By calendar year.

## What a pass would not show

- That CME's bitcoin options price volatility like Deribit's.
- That a defined-risk structure keeps the premium: the bought wings cost
  part of it, and fees and spreads take more.
- That the next crash looks like the past ones.

## Result, 2026-11-29: PASS on the bar, weakening

`node scripts/vrp.mjs --score`. Plumbing cleared: 2,076 DVOL days
(2021-03-24..2026-11-28), none missing, no Coinbase price missing.

| BTC, sell 30-day variance at DVOL | blocks | payoff (vol points) | t | won | worst block |
|---|---|---|---|---|---|
| all, non-overlapping | 69 | +6.11 | 2.80 | 67% | -71.35 (11.7 average blocks) |
| first half (to 2023-12) | 34 | +10.55 | 3.27 | 71% | -26.20 |
| second half (2024-01 on) | 35 | +1.80 | 0.65 | 63% | -71.35 (39.6 of this half's average) |

- **It passes all three parts:** t 2.80, positive in both halves, and the
  worst block erases 11.7 average blocks, under the 24 limit.
- **The premium is shrinking.** The gap between implied and realised fell
  from +17.8 points (2021) to about +6.4 (2023-2025). Blocks starting in
  2026 lost on average (-3.59, t -3.06 on overlapping blocks).
- **The worst month is recent.** The block from 2026-01-27 priced 39%
  volatility and got 84%. In the second half that one block erases 40 of
  that half's average blocks.
- **ETH does not have it** (reference): +1.52, t 0.48, and its worst
  block erases 79 average blocks.

So the gate opens, narrowly: the next step is a `dry` Databento quote for
CME bitcoin options data, and a plan for a defined-risk structure judged
on 2024 onwards, where the premium is thin. Selling naked is ruled out
by the 2026-01 block. This is a variance swap with no costs; the bought
wings, fees and spreads all come out of a premium that is now a few
volatility points.

**Caveat for the CME plan (2026-11-30, from `ideas.md`):** a published
replication finds this premium falls to about zero when realised
volatility is measured from intraday ranges instead of daily closes. A
variance swap pays on closes, so this measure fits a swap. Options hedged
during the day pay on the path, so the CME test must be judged on
intraday realised volatility.

## CME options data: the quote, 2026-11-30

`scripts/databento-quote.py`, run by the quote-only workflow
"Databento options quote" (no download call; nothing bought). Run
46427752759, `GLBX.MDP3`, 2024-01-01..2026-11-28:

| parent | instruments | daily bars (`ohlcv-1d`) | quotes each minute (`cbbo-1m`) |
|---|---|---|---|
| `BTC.OPT` (options on the 5-BTC future) | 39,567 | $0.21, 21,558 bars | $1,164.16, 868M records |
| `BTC.FUT` | 843 | $0.07 | $11.32 |
| `MBT.FUT` (micro future) | 422 | $0.06 | $7.28 |

- `MBT.OPT` does not resolve: the micro options trade under other product
  codes, still to find.
- **CME bitcoin options barely trade.** 21,558 daily bars across 39,567
  instruments in three years means most options never print at all. A
  small seller would be quoting into a thin book, so the bid-ask cost
  could eat a premium of a few volatility points. That has to be measured
  from quotes, not trades.
- **The quotes are affordable only as a daily snapshot.** Every minute is
  $1,164. One minute a day is about 1/1,440 of that, roughly **$1**
  (an estimate; the per-day quote timed out at Databento's gateway). That
  is enough for a weekly-selling test marked once a day.
- **Next needs the user:** a purchase (about $1 by estimate, confirmed by
  an exact quote before buying) and a small snapshot downloader. Nothing
  is bought until the user agrees.

## CME options data: bought, 2026-12-01

The user approved up to $1.00, then Fridays only at up to $5.00.
`scripts/databento-snapshot.py` ("Databento options snapshot" workflow)
quotes first and buys nothing over the cap.

- **Every day was $10.57 exactly** (911 days, 14:45 UTC minute), not the
  ~$1 estimate: the minute holds far more records than the three-year
  average minute. Nothing was bought at that price.
- **Bought: Fridays only, $2.05** (BTC.OPT $2.03, BTC.FUT $0.02). 152
  Fridays 2024-01-05..2026-11-27, one minute from 14:45 UTC (before the
  Friday expiry at 4pm London in summer and winter), 304 raw files,
  8.4 MB, kept in the private bucket under `stream-archive/databento/`.
- **Coverage (free check):** 1,474-6,373 options listed on sample
  Fridays, 3,331-20,006 records in the minute. A cbbo-1m record prints
  only on a change, so an option nobody re-quoted that minute is missing;
  the plan must count those gaps before scoring.
- No definitions were bought ($2.67): strike and put/call come from the
  option's symbol, expiry from the free symbology lookup.

**Next:** the CME selling plan, written and committed before this data is
read: sell the weekly at a fixed delta or a defined-risk spread, Friday
to Friday, priced at the quoted bid and ask, judged on 2024 onwards with
intraday realised volatility from free Coinbase minute data.
