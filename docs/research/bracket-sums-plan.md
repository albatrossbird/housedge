# Bracket sums on Kalshi's daily temperature ladders. Plan, fixed before the data

Written 2026-12-16, before any price in the test window was read. The
only reads so far: one open event outside the window (`KXHIGHNY-26DEC16`)
for the shape of the API, no sums computed. Nothing below changes after
the first score except by a dated note saying what changed and why.

## The idea

A daily-high event is six markets (two tails, four 2-degree buckets) of
which exactly one settles YES. So at any instant:

- **Over:** if the YES bids add to more than $1, buying NO on every leg
  that has a bid locks a profit. Cost is the sum of (1 - bid); at most
  one leg loses, so the payoff is at least (legs - 1).
  Locked profit a set = sum of bids - 1 - fees.
- **Under:** if the YES asks on all six legs add to less than $1, buying
  YES on every leg locks 1 - sum of asks - fees.

Our earlier ladder test found such gaps on the bitcoin ladders close in
about 5ms (`ladder-step2-plan.md`). The question here is whether a SLOW
market leaves them open long enough for a bot that reacts in a minute.

## Hypothesis

- **H1:** on Kalshi's daily-high ladders, bracket-sum gaps of 1c or more
  after fees are still there a minute later, often enough to lock
  **$10 a day at 10 sets a gap**.
- **H0 (what I expect):** the quoted sums sit inside the fee band almost
  all the time, and what gaps appear are gone inside a minute.

## Data

- Kalshi's public 1-minute candlesticks (`period_interval=1`): the
  closing YES bid and ask of each minute, per market. Free; cached under
  `.bsum-cache/` (gitignored; recorded Kalshi data is never committed).
- **How a quiet minute is read.** The probe showed candles with zero
  volume (quote changes with no trade) and gaps of 2 to 19 minutes
  between candles, so Kalshi emits a candle when the quote or the tape
  moves and omits the minute otherwise. A leg's quote at a minute is
  therefore its last candle at or before that minute. Plumbing checks
  this on open markets (below); if the check fails the candles cannot
  answer the question and the test stops.
- **Universe (primary):** every event of every Kalshi series in the
  "Climate and Weather" category whose ticker starts `KXHIGH`, flagged
  `mutually_exclusive`, with exactly one market settled YES, for event
  dates **2026-11-14 to 2026-12-13** (30 days). The city list is
  whatever that rule returns.
- **Seen before:** the weather-favourites test read these markets' hourly
  prices for one bucket a day (2025-06..2026-11). It never added the
  legs, so nothing about sums has been seen.
- Fees: the taker fee on every leg at 10 contracts, from each series'
  own `fee_multiplier`.

## The rule (primary cell)

1. Each minute from the first minute all six legs have a candle until
   the close, compute both gaps from the carried-forward quotes. A leg
   with no bid is left out of the over side; a leg with no ask (or an
   ask of $1) rules out the under side.
2. A gap **opens** at minute t when its locked profit is at least **1c a
   set after fees**. The bot acts on the NEXT minute's quotes: the entry
   is at minute t+1 and counts only if the gap is still at least 1c
   there. Profit is the locked figure at t+1 (the worst case over which
   leg wins), 10 sets.
3. One entry per episode: a run of consecutive minutes with the gap
   open on one side of one event. A new episode needs at least one
   minute with the gap closed.

Halves: 2026-11-14..11-28 and 2026-11-29..12-13.

## Bar

All of:
1. Locked profit at 10 sets an episode averages at least **$10 a day**
   over the 30 days.
2. At least **$5 a day in each half**.
3. At least **100 episodes**.

This is an upper bound three ways: a candle carries no size (10 sets
may not be there), all six legs are assumed filled at the quoted prices
(no legging loss), and the fee is the formula's, not a fill's.

## Reference only (never a second chance)

- No delay (entry at t), and delays of 2 and 5 minutes.
- Thresholds of 0c and 3c.
- Over and under sides apart; the last 6 hours before the close apart
  from earlier.
- How long episodes last (median, share under 1, 5 and 30 minutes).
- The same rule on daily LOWS (`KXLOW*`), same dates.
- **Implication on a threshold ladder:** Kalshi's daily and weekly
  national gas-price ladders (`KXAAAGASD`, `KXAAAGASW`), same dates. A
  higher "above" strike bid over a lower strike's ask locks
  bid(high) - ask(low) - fees; same 1c threshold and one-minute delay.
  Skipped, and said so, if those series are not plain "above" ladders.

## Plumbing (before any sum is computed)

- The series list, events per day, legs per event, and how many events
  fail the six-legs / one-YES rule.
- Share of minutes with a candle, per leg.
- **Carry-forward check on open markets outside the window:** for 60
  open daily-high markets, read the live bid and ask, then the 1-minute
  candles; the last candle must match the live quote in at least 90% of
  them (a mismatch within the current, unfinished minute does not
  count). Below 90%: stop, the candles cannot be read this way.
- Needs at least 20 of the 30 days with 10 or more usable events a day.

## Stop rule

- **Fail:** bracket sums on Kalshi's daily ladders are closed. The
  untested shapes in the Queue item (implications between separate
  events, an earlier deadline over a later one, Polymarket US's sets)
  leave the Queue with it unless the gas-ladder reference row shows $5 a
  day or more; in that case implication violations return to the Queue
  as their own item with their own plan.
- **Pass:** a candidate, never money. Step 2 reads the weather
  recorder's own books (`wx_quotes`: every leg's touch SIZE every 10
  minutes, private, through an Actions run) for how many sets were
  really there, then a paper bot records fills on both sides before any
  message to the trader.

## What a pass would not show

- That 10 sets were on offer on all six legs at once.
- That all six orders fill: one missed leg turns a locked profit into an
  open position.
- That the gap is not a quote in the middle of being replaced (a market
  maker's cancel-and-replace seen between two updates).

## Result (2026-12-16): FAIL

Plumbing: 62 `KXHIGH*` series listed, 24 with events in the window;
**719 events on 30 days** (every day had 10 or more), one dropped for
not having exactly one YES. Fee multiplier 1 everywhere. A leg has a
candle on a median 24% of its minutes. Carry-forward check: **60 of 60**
open markets matched their last candle.

| primary cell (daily highs, 1c+ after fees, one minute later, 10 sets) | gaps | still there | days | locked | a day |
|---|---|---|---|---|---|
| rule | 18 | 12 | 8 | **$2.60** | **$0.09** |
| first half | 9 | 6 | 5 | $1.68 | $0.11 |
| second half | 9 | 6 | 3 | $0.92 | $0.06 |

The bar was $10 a day, $5 a day in each half and 100 episodes. The
market shows 18 gaps in 719 events over a month.

Reference only:

| row | gaps | still there | locked | a day |
|---|---|---|---|---|
| no delay | 18 | 18 | $3.57 | $0.12 |
| 2 minutes later | 18 | 7 | $1.20 | $0.04 |
| 5 minutes later | 18 | 2 | $0.40 | $0.01 |
| threshold 0c | 168 | 93 | $4.38 | $0.15 |
| threshold 3c | 2 | 1 | $0.77 | $0.03 |
| over side only | 2 | 1 | $0.26 | $0.01 |
| under side only | 16 | 11 | $2.34 | $0.08 |
| last 6 hours | 0 | 0 | $0 | $0 |
| daily lows (718 events) | 105 | 46 | $20.86 | $0.70 |
| gas ladders (34 events, 610 strikes), higher bid over lower ask | 0 | 0 | $0 | $0 |

A 1c+ gap lasts a median 2 minutes; 89% are gone within 5.

**Reading.** H0 held. The six quoted prices sit inside the fee band
almost all the time: the fee on six legs is several cents a set, so a
sum has to be well off $1 before anything is locked, and the market
makers keep it inside that. Daily lows show more gaps, but still 70c a
day with no size check. The gas ladders never crossed in a month.

**Stop rule applied.** Bracket sums on Kalshi's daily ladders are
closed. The gas-ladder reference row is $0, under the $5 a day that
would have kept implication violations alive, so the rest of the Queue
item (implications between separate events, an earlier deadline over a
later one, Polymarket US's exclusive sets) leaves the Queue with it.
Those shapes were not tested; they are dropped on this evidence and on
the fast-ladder result (`ladder-step2-plan.md`), not disproved.
