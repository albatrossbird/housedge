# Kalshi inflation and GDP favourites, bought only where a free nowcast agrees. Plan, fixed before the data

Written 2026-12-21, before any Kalshi price or result was read. Read so
far: the series' terms and counts (events, strikes, strike types, close
dates), and the layout of the two nowcast archives (field names, date
coverage, a few rows of nowcast values to learn the format). Nothing
below changes after the first score except by a dated note saying what
changed and why.

## The idea (a public repo, logged 2026-12-15)

Buy the favourite side of a Kalshi economic-release market when it costs
80-99c, but only where a free nowcast puts its chance 3c or more above
the price. Claimed: +$6.73 per $100 on 141 bets over 340 releases,
2021-2026, taker fees included, while the same band without the nowcast
lost about $5. The band was picked after looking, and the repo's way of
turning a nowcast into a chance is not published, so the model below is
ours, fixed here.

What we already know (all read before this plan):
- Kalshi's CPI, unemployment and Fed price bins are calibrated (a Fed
  economists' paper), so the plain band should be about fair before fees.
- The day before a release Kalshi's own median beats the Cleveland Fed
  nowcast on CPI and PCE and ties GDPNow on GDP (a think-tank study).
- Across 181 CPI and GDP releases, 2022-2026, four ways of correcting
  Kalshi's bucket prices all failed out of sample (SSRN 7771381, logged
  2026-12-21).
- A rule that buys whatever the Cleveland nowcast calls cheap was
  rejected by its own author (logged 2026-12-14).

So the expected result is a fail. The test is run because it is free and
settles the "nowcast as a filter" family in one pass.

The claim's sample is the window we hold, so this is a replication: a
pass leads to a forward record, never to money.

## Markets

Every settled event of these series (threshold markets, YES if the
published one-decimal figure is above the strike):

| series | what | nowcast | events listed |
|---|---|---|---|
| `KXCPI` | CPI, month on month | Cleveland Fed, monthly CPI | 78 |
| `KXCPICORE` | core CPI, month on month | Cleveland Fed, monthly core CPI | 56 |
| `KXCPIYOY` | CPI, year on year | Cleveland Fed, yearly CPI | 60 |
| `KXCPICOREYOY` | core CPI, year on year | Cleveland Fed, yearly core CPI | 48 |
| `KXPCECORE` | core PCE, month on month | Cleveland Fed, monthly core PCE | 28 |
| `KXPCEHEAD` | PCE, month on month | Cleveland Fed, monthly PCE | 4 |
| `KXGDP` | real GDP, advance estimate | Atlanta Fed GDPNow | 26 |

Counts include open events, which are not scored. A market whose strike
type is not a plain "above" threshold is skipped and counted. CPI
component ladders have no nowcast and are out. `KXECONSTAT*` could not be
listed and is out.

Fees: quadratic taker fee, multiplier 1 on every series
(0.07 x p x (1 - p) a contract, rounded up to $0.0001 on the order).

## Nowcasts (both free, both dated)

- **Cleveland Fed inflation nowcasting**: the chart files behind its page
  (`nowcast_month.json`, `nowcast_year.json`), one block per target month
  since 2013-07, with the nowcast for each business day and the actual on
  its release date.
- **Atlanta Fed GDPNow**: `GDPTrackingModelDataAndForecasts.xlsx`, sheets
  `TrackingArchives` and `TrackingDeepArchives` (every nowcast by date,
  2011 on) and `TrackRecord` (advance estimate and release date).

## The rule (primary cell)

- **Decision:** 24 hours before the event's close (`close_time`).
- **Price:** Kalshi hourly candles, carried forward: the last candle
  ending at or before the decision, however old. A market needs a bid
  above 0 and an ask below $1 there.
- **Nowcast used:** the last one dated before the decision's date in New
  York (the same day's is published mid-morning, after an 8:30 decision).
- **Chance from the nowcast:** take every earlier target period whose
  actual was released before the decision. For each, error = actual minus
  the last nowcast dated at least two days before that release (the same
  lead as ours). Add each error to today's nowcast and round to one
  decimal, half up: that is one possible print. With k of n possible
  prints above the strike, chance of YES = (k + 0.5) / (n + 1). Needs
  n >= 24 for inflation and n >= 12 for GDP, or the market is skipped.
- **Favourite:** the side (YES or NO) whose mid is above 50c. It is in
  the band if its ask is 80c to 99c inclusive (NO ask = 1 minus YES bid).
- **Filter:** the nowcast's chance for that side is at least 3c above its
  ask.
- **Trade:** buy that side at its ask, 10 contracts, taker fee, held to
  Kalshi's result. Every market that qualifies, in every series.

## Scoring

Markets on one release move together, and CPI, core CPI and their
year-on-year twins come out at the same minute. So trades are grouped by
release date (the close date), and the t is cluster-robust on those
groups: mean m = total profit / trades; variance =
C/(C-1) x sum over groups of (group profit - group trades x m)^2 /
trades^2.

## Bar

All of:
1. At least **80 filtered trades on at least 30 release dates**.
2. Mean profit per contract after fees above zero with **t >= 2**.
3. Positive in both halves of the release dates, split by date.
4. Filtered mean **above the mean of the rest of the band** (favourites
   the filter turned down), the Queue's stated bar.

Figures are upper bounds: a candle gives the touch price, not its size.

## Reference only (never a second chance)

- The whole band with no filter; the rest of the band; the gap between
  filtered and the rest with its clustered t.
- The mirror: favourites the nowcast puts 3c or more BELOW the ask.
- Filter at 0c and 5c; band 70-99c and 90-99c.
- Decision 2 hours and 3 days before the close.
- By family: CPI month on month, core CPI, the two year-on-year series,
  PCE, GDP; inflation alone and GDP alone.
- Is the model honest: in the band, the nowcast's average chance against
  how often the side won; and the Brier score of the nowcast's chance
  against the Kalshi mid on every two-sided market at the decision.

## Plumbing (before any price is used)

- Each event maps to its target month or quarter from its title, and the
  nowcast archive's release date for that period is within one day of the
  event's close. Events that do not match are listed and skipped.
- Every settled event's results form a consistent ladder (no YES above a
  NO).
- Count the skipped strike types, and events with no nowcast at the lead
  or too few earlier errors.
- Stop if fewer than 150 events survive.

## Stop rule

- **Fail:** nowcast-filtered favourites on inflation and GDP are closed.
  No second band, threshold, decision time or error model is tried on
  this sample.
- **Pass:** a candidate, never money. A forward paper record starts with
  the next release, scored by the same bar on releases after 2026-12-21.

## Notes before the first score (2026-12-21)

Made while building the runner, from the markets' terms only; no price
or result had been read.

- Older markets carry no strike fields. The strike is read from the
  ticker (`T0.3`; `TN0.3` and `T-0.3` are -0.3; `T.5` is 0.5) and checked
  against the label; one market whose fields disagree is skipped.
- Events are matched to the nowcast archive by release date (within a
  day of the close) and then checked against the month or quarter in the
  title: the same check as planned, in the other order.
- Candles are read from 60 days before the close, so "however old" means
  up to 60 days.
- The Cleveland file's "actual" may be a later vintage than the first
  print for seasonally adjusted series. It is used only for the spread
  of past errors; the outcome is Kalshi's result.

