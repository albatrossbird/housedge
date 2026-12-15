# Kalshi 5pm bitcoin: buy the 80c+ side 6 hours out: plan, fixed before any data is read

Written 2026-12-15 from the scoreboard queue (item 1; `ideas.md`,
2026-12-11, a public repo with an independent re-computation). Claim: at
11am ET, on `KXBTCD`'s 5pm ET event, take the side priced over 80c on
strikes within 5% of spot, held to settlement: +2.48c a contract after
fees on 1,847 trades. Two other studies (12-12) found the same bias
untradeable after fees, so expect less than claimed.

**Seen before writing.** `digital-vs-options-plan.md` read every
`KXBTCD` 5pm event closing 2026-06-01..11-28, at 1, 4 and 8 hours
before the close, and its calibration table showed favourites winning
more often than Kalshi priced them (strikes the options put at 80-100%:
Kalshi 94.5%, happened 96.6%). So that period is NOT the test. The
primary period is the earlier history, which nothing here has read.

## The rule (one primary cell)

- **Market:** each day's `KXBTCD` 5pm ET event, every "above" strike.
- **Decision time:** 6 hours before the close (11:00 ET in both summer
  and winter).
- **Spot:** Coinbase BTC-USD, the open of the hourly candle starting at
  the decision. A strike counts if |K / spot - 1| <= 5%.
- **Entry:** Kalshi's quoted ask at the decision, from the market's
  hourly candle ending then (YES ask = `yes_ask` close; NO ask = 1 -
  `yes_bid` close). Buy the side whose ask is over 80c and at most 99c.
  One trade per strike per day. Amended 2026-12-15 before any data was
  read: the plan first named the first taker print in the next 10
  minutes, which needs one request per strike per decision time
  (~60,000); one hourly-candle request per strike covers every decision
  time, and an ask is what we would actually pay.
- **Size and cost:** 10 contracts, Kalshi taker fee (quadratic,
  multiplier 1, rounded up to $0.0001), held to settlement on Kalshi's
  result.
- **Period:** events closing from 2025-01-01 (or the first 5pm event, if
  later) to 2026-05-31. Halves split at the median usable day. At least
  150 usable days are needed, or the test reports "too short" and stops.

## The bar (all three)

1. Mean profit per contract after fees above zero at **t >= 2** by day
   (strikes on one day move together).
2. Positive in both halves.
3. At least **200 trades** on at least 60 days.

## Reference only (never a second chance)

- Decision 4 and 8 hours before the close.
- Thresholds 70c and 90c (instead of 80c).
- Strikes within 2.5% and 10% of spot.
- The same rule on the period already read (2026-06-01..11-28), and on
  events closing 2026-11-29 to the latest settled.

## Stop rule

A fail closes buying favourites on Kalshi's daily bitcoin markets: with
politics, sports and weather, the favourite-longshot family on Kalshi
stays shut. The digital-vs-options margin-0c candidate keeps its own
forward re-score; this result does not touch it.

A pass makes it a **candidate**, never money: a forward paper record on
events after 2026-12-15 by the same bar comes first.

## What a pass would not show

- That the ask held for 10 contracts: the candle gives the touch price,
  not its size.
- That Coinbase equals Kalshi's settlement index (CF Benchmarks' BRTI,
  an average at 5pm); it is only used to pick strikes.

## Result (2026-12-15): FAIL

Events closing 2025-01-01..2026-12-13: 712 days, every one with an
event; primary period 516 days, median 40 strikes a day, 20 quoted
within 5% of spot at the decision. Kalshi omits an hour with no
activity, so the quote is the last candle ending at or before the
decision, at most 2 hours earlier (added during plumbing, before any
score).

| primary cell (6h, >80c, within 5%, 2025-01-01..2026-05-31) | trades | days | per contract | t | won at paid |
|---|---|---|---|---|---|
| as committed | 4,622 | 516 | **-0.95c** | -1.29 | 93.3% at 93.9c |
| first half (to 2025-09-15) | 1,973 | 258 | -1.88c | -1.63 | |
| second half | 2,649 | 258 | -0.25c | -0.27 | |
| corrected: favourite on a two-sided quote | 4,547 | 516 | **+0.40c** | 0.81 | 94.8% at 94.0c |
| corrected, first half | 1,939 | 258 | -0.42c | -0.50 | |
| corrected, second half | 2,608 | 258 | +1.01c | 1.69 | |

**A flaw in the committed rule, found in scoring.** "Buy the side whose
ask is over 80c" also fires on a ONE-SIDED book: a strike 9% from spot
with no bid and a 99c YES offer passes the test on the LONGSHOT side.
75 such trades lost 96% of the time and cost ~1.3c a contract over the
cell. The corrected rule (two-sided quote, the side bought has a mid
over 50c) is what the claim means by "the side priced over 80c", but it
was written after the first score, so it could only ever be a
candidate. It fails too: t 0.81, negative first half. Either way the
verdict is the same.

Reference only (committed rule; the far-strike rows carry the same flaw):

| row | trades | per contract | t |
|---|---|---|---|
| 4h before | 3,952 | +0.43c | 0.69 |
| 8h before | 5,040 | -4.35c | -4.62 |
| 70c | 5,365 | -0.98c | -1.33 |
| 90c | 3,467 | -0.57c | -1.04 |
| within 2.5% | 2,882 | -0.32c | -0.46 |
| within 10% | 5,418 | -4.68c | -4.64 |
| period already read, 2026-06-01..11-28 | 2,494 | **+2.55c** | 4.75 |
| after it, 2026-11-29..12-13 | 167 | +2.79c | 0.76 |

By price paid (primary): 80-85c -6.22c (won 77.8% at 83.0c), 85-90c
+1.22c, 90-95c -1.58c, 95-99c -0.08c (won 98.0% at 97.9c).

**Reading.** The claimed +2.48c matches the recent half-year we had
already seen (+2.55c, t 4.75) and not the 17 months before it. Over
2025 to May 2026 the favourites were priced about right, before or
after the fix. A run of good months in one regime is what a cell chosen
from recent data looks like.

**Stop rule applied.** Buying favourites on Kalshi's daily bitcoin
markets is closed. With politics, sports and weather, the
favourite-longshot family on Kalshi stays shut. The digital-vs-options
margin-0c forward re-score is separate and continues.
