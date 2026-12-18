# Kalshi weekly jobless claims: NO near the median a day out. Plan, fixed before the data

Written 2026-12-18, before any price or result was read. Read so far: the
series' terms and the list of its events and strikes (counts, strike
type, close times), no prices, no results. Nothing below changes after
the first score except by a dated note saying what changed and why.

## The market

- `KXJOBLESSCLAIMS`, "Weekly initial jobless claims", weekly, settles on
  the Department of Labor's Thursday release. Quadratic taker fee,
  multiplier 1. Strikes are `greater_or_equal` (YES if claims are at or
  above the strike), ~10 a week.
- 70 events listed, 2025-06-12 to 2026-12-23: 68 settled, 2 open (60 in
  Kalshi's historical archive, the rest in the live list).
- An older series (`KXJOBLESS`, events named `JOBLESS-...`) has 69
  weekly events 2021-07 to 2022-12, nearly all ONE strike a week.

## The idea (from a research page, logged 2026-12-16)

The print came in below the market's median, a day before the close, in
49 of 68 weeks (2025-06..2026-12). A think-tank study calls claims
Kalshi's weakest market against its own scale. If true, NO on the strike
nearest the median should win more often than its price says.

The claim was found on exactly the window we hold, so this is a
replication, not an out-of-sample test. A pass leads to a forward record,
never to money.

## The rule (primary cell)

- **Decision:** 24 hours before the event's close (`close_time`).
- **Price:** Kalshi hourly candles, carried forward: the last candle
  ending at or before the decision, however old (Kalshi omits hours with
  no quote or trade change; carrying forward was checked exact in
  `bracket-sums-plan.md`). A strike needs a bid above 0 and an ask below
  $1 there.
- **Strike:** the one whose YES mid is nearest 50c (a tie goes to the
  lower strike).
- **Trade:** buy NO at the NO ask (1 minus the YES bid), 10 contracts,
  taker fee, held to Kalshi's result. One trade a week.
- **Universe:** every settled `KXJOBLESSCLAIMS` event.

## Bar

All of:
1. Mean profit per contract after fees above zero with **t >= 2** (one
   trade a week, so a plain t).
2. Positive in both halves of the sample, split by date.
3. At least **40 trades**.

Figures are upper bounds: a candle gives the touch price, not its size.

## Reference only (never a second chance)

- The claim itself: how often the print fell below the market's median,
  interpolated between the strikes either side of 50c.
- Decision 2 hours and 3 days before the close.
- The strike one step above and one below.
- The mirror: YES on the same strike.
- **The 2021-22 single-strike markets** (`JOBLESS-...`): NO at the ask a
  day before the close. This is the only data the claim did not see.

## Plumbing (before any price is used)

- Every settled event has results that form a consistent ladder (no YES
  above a NO).
- Close times sit at the Thursday 8:30 ET release (12:30 or 13:30 UTC).
- Each event has a two-sided candle for at least one strike by the
  decision; report how many do not.
- Stop if fewer than 50 events survive.

## Stop rule

- **Fail:** the median trade on jobless claims is closed, and continuing
  claims (`KXCONTCLAIMS`) is not pursued on the same idea.
- **Pass:** a candidate, never money. A forward paper record starts with
  the next weekly event (daily workflow, private `stream-archive/jc/`),
  scored by the same bar after 26 more weeks.
