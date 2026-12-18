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

## Result (2026-12-18): FAIL

Run: `python3 -I scripts/jobless-claims.py --plumbing`, then `--score`.

**Plumbing (passed).** 69 settled events (one settled since the plan
was written), 688 markets, 0 inconsistent ladders, every event with a
two-sided strike at the decision. Closes at 12:25-13:30 UTC Thursday (3
on a Wednesday, holiday weeks). The 2021-22 series: 72 usable single-strike
markets.

**A unit bug, caught before recording.** The first score read Kalshi's
historical archive as cents; it returns dollars as a string (`close`),
where the live endpoint returns `close_dollars`. 642 of 762 cached files
were 100x too small, and the score was impossible (YES winning 57 of 69
at 9c). Fixed in the parser, the cache rescaled exactly, and re-scored.
The rule, bar and data did not change. (`gas-cpi.py` was not affected:
its parser treats values at or under $1 as dollars.)

**Primary cell.** 69 trades: **+9.10c a contract after fees, t +1.55**;
first half +20.98c, second half **-2.43c**; won 45 of 69 at an average
price of 54.4c; +$62.82 at 10 contracts. Fails on t and on the second
half.

**Reference only.**
| variant | trades | c a contract | t | halves |
|---|---|---|---|---|
| print below the median a day out | 37 of 51 decidable weeks | | | |
| decision 2h before | 69 | +10.32 | +1.79 | +16.91 / +3.93 |
| decision 3 days before | 65 | +9.35 | +1.55 | +20.51 / -1.47 |
| one strike up | 67 | +4.85 | +1.03 | +12.65 / -2.71 |
| one strike down | 66 | +5.50 | +0.95 | +16.52 / -5.53 |
| mirror (YES, same strike) | 69 | -21.82 | -3.85 | |
| 2021-22 single-strike, NO | 72 | -6.28 | -1.22 | -7.96 / -4.60 |

**Reading.** The claim's count holds on our data (the print came in
below the median in 37 of 51 weeks where the ladder decides it), and the
mirror loses heavily, so prices did lean high. But the profit is the
first half of the sample (mid-2025 to early 2026), it is gone in the
second, it never reaches t 2 in any variant, and on the 2021-22 markets
the claim never saw, the same trade lost 6.3c. It reads as one stretch of
prints below expectations, not a standing bias (not checked against the
claims data itself).

**Stop rule applied.** The median trade on jobless claims is closed, and
continuing claims is not pursued on the same idea. No forward record.
