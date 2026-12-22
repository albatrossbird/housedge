# Kalshi Mexico full-month inflation, priced from the first-half print

Plan written 2026-12-22, before any price under this rule. A **forward
paper record**: no order is placed and nothing is spent.

**The idea.** Kalshi's ladders `KXMXCPIYOY` (headline) and
`KXMXCPICOREYOY` (core) settle on Mexico's annual inflation rate for the
FULL month, at its published two decimals. INEGI publishes the index for
the FIRST HALF of the same month about two weeks earlier. The month's
index is the average of its two halves, so once the first half is out
only the second half's change is unknown, and that change is seasonal.
Does a price taken from that arithmetic beat Kalshi's after fees?

**Seen before writing.** The 12-20 scout quoted one strike of each
December ladder (core 3.7% at 43/53c, headline 4.2% at 50/62c), both
before December's first-half print, so they say nothing about the rule
below. November's headline ladder is settled and is not scored. Every
event entered after this plan is scored, starting with December 2026.

## Terms (read from Kalshi, 12-22)

"Above X%", strikes 0.1 apart, full-month rate at published precision;
quadratic taker fee, multiplier 1; closes one minute before the
release. The listed source is a data website; its November figures (3.88
and 3.65) equal INEGI's, and Kalshi settled November headline at 3.88.

## The forecast (frozen; chosen on government data alone)

Half-month indices from Banxico's table CP155 (free, no key), headline
`SP8664` and core `SP74632`, 1988 on. For month m of year y:

- second half = first half x (1 + g), where g is the mean change from
  first to second half **in the same calendar month over the previous
  five years**;
- forecast rate = average of the halves over the same month a year ago.

Walk-forward error 2012-01..2026-11, 179 months, in points:

| | rms, all | rms, 2019 on | bias | worst |
|---|---|---|---|---|
| headline, this rule | 0.092 | 0.107 | -0.001 | 0.50 |
| headline, first-half rate carried over | 0.118 | 0.136 | -0.001 | 0.55 |
| core, this rule | 0.047 | 0.049 | +0.001 | 0.19 |
| core, first-half rate carried over | 0.057 | 0.058 | 0.000 | 0.20 |

Averages over 8 or 10 years were within 0.004 either way; five was taken
for both series because its bias stays near zero in both halves.

**Chance of "above X":** add each of those 179 past errors to the
forecast, round to two decimals, and count: (k + 0.5) / (n + 1). The
error list is frozen at 2026-11.

## The paper trade (one rule)

- **When:** the first run after the month's first-half index is
  published. Each event is entered once and held to settlement. No entry
  if the first run comes more than three days after that print.
- **What:** every strike. Buy YES at the ask if the chance less the ask
  less the taker fee is at least 5c; otherwise NO by the same test;
  otherwise nothing. One contract a strike, with the size on offer
  recorded. Strikes with no ask on that side are not traded.
- **Score:** profit per contract after fees. Strikes in a month move
  together, and so do the two ladders, so t is clustered by **month**.

## The bar (all of it)

1. At least 12 months and 40 trades.
2. Mean above zero at month-clustered t of 2 or more.
3. Headline and core each positive.

**Stop rule:** at 6 months, stop if the mean is at or below zero. Decide
at 12 months either way; no extension.

A pass leads to the user's OK for small real size, never straight to
money, and the size on offer decides whether it is worth doing at all.

## Reference only

- Brier score of the chance and of Kalshi's mid, every strike.
- Dollars on offer at the entry price, per month.
- The books on every later run until the close (how long a gap lasts).

## Where it runs

`.github/workflows/mx-inflation.yml`, on the days around each print
(21st-28th) and each full-month release (6th-12th), under a minute a
run. The record is kept in the private bucket under
`stream-archive/mx/`, never in the repo.
