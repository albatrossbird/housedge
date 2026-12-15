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
- **Spot:** Coinbase BTC-USD one-minute close for the last full minute
  before the print. A strike counts if |K / spot - 1| <= 5%.
- **Entry:** the first Kalshi taker print on each strike in the 10
  minutes after the decision **whose taker bought the side we want at
  a price over 80c and at most 99c**. A print by a taker buying that side
  is a fill at the ask, so the price is one we could have paid. Buy that
  side. One trade per strike per day.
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

- That the ask held for 10 contracts: a taker print says the touch
  traded, not its size. The runner reports the print sizes.
- That Coinbase equals Kalshi's settlement index (CF Benchmarks' BRTI,
  an average at 5pm); it is only used to pick strikes.
