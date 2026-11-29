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
