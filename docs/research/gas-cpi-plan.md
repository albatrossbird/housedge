# Kalshi's gasoline CPI ladder against a pump-price forecast. Plan, fixed before the data

Written 2026-12-17, before any price, index value or pump price was read.
Read so far: the series' terms and its list of events and strikes (no
prices), and whether each data host answers (status codes only).
Nothing below changes after the first score except by a dated note
saying what changed and why.

## The market

- `KXUSGASCPI`, "US gasoline CPI in [month]": one event a month, 15-20
  "above X" strikes 2 index points apart. Quadratic taker fee,
  multiplier 1.
- Settles on BLS's **seasonally adjusted** gasoline (all types) index,
  US city average (`CUSR0000SETB01`), for the month. The rules name the
  FRED copy of that series. Trading closes at the CPI release, 8:29am ET.
- Events found: March 2026 (`-26APR10`) through December 2026
  (`-27JAN13`, open). So **nine settled events**, March to November.

## The idea

The CPI's gasoline index is a survey of the same pump prices EIA
publishes every Monday. By the last Monday of the reference month, the
month's average pump price is known, about two weeks before the CPI
release. If Kalshi's ladder is priced off something vaguer than that, a
forecast from EIA's weekly prices should beat it.

## Data (all free)

- **Index:** BLS series `CUSR0000SETB01` (seasonally adjusted, the
  settlement series) and `CUUR0000SETB01` (not adjusted), monthly, read
  through DBnomics' public mirror of BLS. FRED and BLS's own download
  hosts refuse this sandbox. Current values, not first prints. Seasonal
  factors are revised each February for five years back, so values
  before 2026 differ a little from what was first published; the 2026
  values have not been revised yet and should be the first prints the
  market settled on (checked in plumbing).
- **Pump prices:** EIA weekly US regular-plus-all-grades retail price,
  all formulations (`EMM_EPM0_PTE_NUS_DPG`, $/gallon), from EIA's public
  history file. Each value is a Monday reading, released that day.
- **Kalshi:** settled markets and hourly candlesticks (public), cached
  under `.gascpi-cache/` (gitignored; recorded Kalshi data is never
  committed).

## The forecast (frozen before any test price is read)

For a target month m:

  log SA(m) = log SA(m-1) + b * [log P(m) - log P(m-1)] + s(calendar month of m)

- P(m): the mean of EIA's Monday readings dated in month m. At the
  decision (below) every Monday of m is known.
- SA(m-1): the published seasonally adjusted index for the month before,
  which is out by then.
- b and s(1..12) are fitted by least squares on **2000-01..2019-12**.
  s carries the average change in the seasonal factor, since a pump
  price is not seasonally adjusted and the index is.
- **Error and sigma:** the forecast's log error on **2020-01..2026-02**
  (out of sample, before the first event). sigma = max(0.5%, 1.5 x that
  RMSE), frozen. P(Yes at strike K) = 1 - Phi((log K - log forecast) /
  sigma).
- If b is outside 0.5-1.5, or the 2020-2026 RMSE is over 3%, the source
  data do not pin the index and the test stops before any Kalshi price
  is read.

## The rule (primary cell)

- **Decision:** 18:00 UTC on the day after the last Monday of the
  reference month (EIA posts that Monday's price the same afternoon; the
  next day leaves a margin). The month before's index is out by then.
- **Price:** Kalshi's quoted ask from the last hourly candle ending at
  or before the decision, at most 6 hours earlier (yes ask; no ask is 1
  minus the yes bid). A quote with no bid or no ask is skipped.
- **Trade, per strike:** buy YES if P - yes ask - fee >= 5c; otherwise
  buy NO if (1 - P) - no ask - fee >= 5c. One trade per strike, 10
  contracts, taker fee, held to Kalshi's result.
- **Universe:** every settled event, March to November 2026.

## Bar

All of:
1. Mean profit per contract after fees above zero, with **t >= 2
   clustered by event** (strikes in one month move together).
2. Positive in at least 6 of the events that have trades.
3. At least **40 trades**.

Nine events is a short record, so this is a gate to a forward test,
not a verdict. Every figure is an upper bound: a candle gives the touch
price, not its size.

## Reference only (never a second chance)

- Decision at the middle Monday of the month (the rest of the month
  assumed flat at the latest reading), and 2 days before the release.
- Edge thresholds of 2c and 10c.
- sigma at 1x and 2x the RMSE.
- How Kalshi's own implied median compares with the forecast and the
  print: mean absolute error of each, by event.

## Plumbing (before any Kalshi price is compared with a forecast)

- DBnomics carries both index series through November 2026, and EIA's
  file through the latest Monday.
- **Settlement basis:** for each of the nine events, the November-2026
  vintage SA value must sit between the highest YES strike and the
  lowest NO strike. More than one mismatch means the market does not
  settle on the series we read, and the test stops.
- Each event has hourly candles near the decision.

## Stop rule

- **Fail:** the gasoline CPI ladder is closed, and the other CPI
  component ladders (used cars, airfares, rent, electricity) are not
  pursued on the same idea.
- **Pass:** a candidate, never money. A forward paper record starts with
  the December event (decision 2026-12-29), daily workflow like the
  home-value record, record in the private `stream-archive/gascpi/`,
  scored after 4 more events by the same bar on the pooled record.

## What a pass would not show

- That 10 contracts were on offer at the candle's price.
- That the forecast keeps working after BLS's February seasonal
  revision.
- That the market will not learn: nine months is one regime.

## Result (2026-12-17): FAIL

Run: `python3 -I scripts/gas-cpi.py --plumbing`, then `--score`.

**Plumbing (passed).**
- DBnomics' BLS mirror stops at 2025-01, so the index was read from BLS's
  own data table (1999-01..2026-11, no gaps). The two differ by up to 6.3
  index points on common months: the mirror holds older seasonal factors.
  The BLS table (current vintage) is what was used.
- Kalshi's live list held only 3 settled events; the other 6 are in its
  historical archive. With both: 188 settled markets in 9 events, March
  to November 2026.
- **Settlement basis: 9 of 9 events** settle between their highest YES
  and lowest NO strike on the BLS value we read. 0 mismatches.
- Forecast gate: b = 0.988, seasonal terms -4.5% to +2.6%; out of sample
  2020-01..2026-02, 74 months, RMSE 1.39%, mean -0.03%. sigma frozen at
  2.08%.
- Two-sided candles in the 6 hours before the decision: 112 of 188
  markets (2 of 15 in May, 4 of 23 in July).

**Primary cell.** 31 trades in 9 events: **-4.01c a contract after
fees, t -0.53** (clustered by event), positive in 3 of 9 events, -$12.42
at 10 contracts a trade. Fails every part of the bar (mean, t, events,
and 31 trades against 40).

**Reference only.**
| variant | trades | c a contract | t |
|---|---|---|---|
| mid-month decision | 35 | +4.02 | +0.40 |
| 2 days before the release | 34 | -0.23 | -0.03 |
| edge 2c | 38 | -2.16 | -0.34 |
| edge 10c | 23 | -0.97 | -0.12 |
| sigma 1x RMSE | 28 | +1.29 | +0.17 |
| sigma 2x RMSE | 31 | -3.51 | -0.50 |

Nothing near significance in any direction.

**Why.** At the decision, Kalshi's implied median missed the print by
**1.59 index points** on average; the forecast missed by **4.84**
(1.4%, as its out-of-sample error said). The month's average pump price
explains most of the index's move over decades, but not well enough to
beat traders who see the same pump prices plus whatever else tracks
BLS's own sample (daily pump data, the not-adjusted index, the seasonal
factor). The idea that pump prices are known two weeks early is true and
already priced.

**Stop rule applied.** The gasoline CPI ladder is closed, and the other
CPI-component ladders (used cars, airfares, rent, electricity) are not
pursued on the same idea. No forward record.
