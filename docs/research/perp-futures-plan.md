# Kalshi's perpetuals against CME futures. Plan fixed before any gap is read

Written 2026-12-25 (Queue rank 1, second test of the day: the first,
`us-rewards-plan.md`, had failed and was recorded). Public data only, no
key, no orders, no money.

## Question

A perpetual never expires. Once a day one side pays the other
("funding"), by how far Kalshi's price stood from the spot price. A dated
future carries the cost of holding in its own price instead. Where the
two charge differently, holding the perpetual one way and the future the
other way earns the difference, whatever the price does. Is that worth
having, after costs, on the money two margin accounts tie up?

- **Part A, metals, history, judged today.** Not in the Queue item; added
  by this sprint because it is the same trade and the same code, and
  because the metals have traded since September while the currencies
  cannot be judged before February.
- **Part B, currencies, forward.** The Queue item itself. Runs whatever
  Part A says.

## Why it could be there

- **Metals:** retail buyers want leverage to the upside, and whoever sells
  it to them can charge more than the futures do.
- **Currencies:** the formula (Swiss franc filing, 2026-12-20, read by us)
  makes funding zero in every second in which spot lies between Kalshi's
  bid and ask for a $1,000 order. Makers who simply quote around spot
  therefore charge nothing for the interest-rate gap, which the filing
  itself says funding should carry.

## What was read before this plan

- Contract terms, fees, hours, margin, and one look at the books
  (a holiday).
- **Funding levels already seen:** the median of the metals through 11-18
  (longs paid shorts 8.1% a year, `perps-carry-plan.md`), no metal by
  itself, nothing after 11-18. The currencies' sums through 12-24
  (`ideas.md` and the Queue): about zero on BRL, MXN and CHF.
- Kalshi's spreads at the futures' settlement minutes, and that quotes
  exist there on every day.
- Futures closes alone, to learn which minute they stand for and how
  much they move.
- **Not read:** any metal's funding since 11-18, any gap between a
  perpetual and a future, any profit of the pair.

## The rule

**Sides.** Metals: short the perpetual, long the future. BRL and MXN: long
the perpetual (dollars), long the currency future. CHF: short both. Equal
dollars on both sides.

**Prices, once a day at the future's settlement minute** (New York): gold
13:30, silver 13:25, platinum 13:05, palladium and copper 13:00, BRL
14:00, MXN and CHF 15:00. Kalshi: the middle of bid and ask at the end of
that minute (public one-minute candles). Future: the day's settlement
(the free daily close; the five-minute bar at that minute agrees with it
to about a tick). Contracts, one for the whole window: GCG27, SIH27,
PLF27, PAH27, HGH27; 6LH27, 6MH27, 6SH27. Aluminium is left out: its US
future trades a handful of times a day and its close fits no minute.

**Profit per dollar held.** Metals: the change in the future less the
change in the perpetual, per ounce or pound, over the perpetual's price at
entry, plus funding. Currencies: the perpetual is worth a fixed number of
dollars per point and the future is the reciprocal, so the perpetual is
reset to the future's dollar value each day; the day's profit is the two
returns added, less funding, and the resets pay costs. Funding: Kalshi's
published rate x its published mark, for every payment after entry up to
exit.

**Costs, each side of each trade.**
- Kalshi: the real half spread at that minute, plus the broker's taker
  fee, 0.72bp on metals and 1.68bp on currencies.
- Future: one tick plus $2.50, on the small contract we would use: 10 oz
  gold ($1 a tick), 1,000 oz silver ($5), 50 oz platinum ($5), 10 oz
  palladium ($5), 2,500 lb copper ($1.25), 100,000 reais ($5), 500,000
  pesos ($5), 12,500 francs ($1.25).
- One roll a quarter (one tick and two commissions), one a month on BRL.
- The trade is meant to be held for a quarter, so entry and exit costs are
  spread over 90 days. The result with all of them charged to the window
  is shown beside it.

**Capital per dollar held**: on each side the margin Kalshi asks today
plus three standard deviations of a five-day move (the time it takes to
move cash between two brokers), from daily settlements over the year to
2026-11-18. The future is taken to need as much as the perpetual. No
interest on any of it is counted.

| | margin | five-day buffer | both sides |
|---|---|---|---|
| gold | 6.2% | 12.5% | 37.6% |
| silver | 13.0% | 29.7% | 85.4% |
| platinum | 14.3% | 23.0% | 74.6% |
| palladium | 19.6% | 22.6% | 84.4% |
| copper | 11.9% | 11.4% | 46.6% |
| BRL | 8.0% | 6.3% | 28.6% |
| MXN | 6.0% | 4.0% | 20.0% |
| CHF | 4.6% | 3.1% | 15.4% |

## Part A: metals

1. **Choose** on data through 11-18: every metal whose pair netted at
   least 6% a year on capital from its first settlement after its first
   funding day.
2. **Test** the chosen ones, equal capital each, from the settlement of
   11-19 to that of 12-23, days whose funding has never been read.

To blunt one odd quote, a third of the position enters on each of the
window's first three settlement days and leaves on its last three.

**Bar (all three):**
- the chosen metals together net at least **6% a year on capital** in the
  test, on top of whatever the cash earns (the crypto test's bar);
- at least two thirds of them net more than zero;
- price and funding together are positive in both halves of the test,
  split at the settlement of 12-07.

None chosen is a FAIL.

## Part B: currencies

A fifth of the position enters at the settlement of each day from
2027-01-04 to 01-08 and leaves four weeks later, 02-01 to 02-05. It
starts after New Year because dollars are dear over the turn of the year,
which would flatter the futures side. BRL, MXN and CHF, equal dollars
each. Everything needed stays public, so nothing has to run until then.

**Bar (all three):**
- the three together net at least 6% a year on capital;
- at least two of the three net more than zero;
- the last two weeks alone clear 6% a year before entry and exit costs
  (the gap is not closing).

## Reference rows (never a second chance)

Each contract by itself in every window; metals not chosen; the other
currencies (JPY, EUR, GBP, AUD, CAD) and the days before 2027 in Part B;
funding and the futures' own carry side by side; the worst fall of the
hedged position; full costs in the window.

## Stop rule

- **Part A fails:** hedged carry on Kalshi's metals stops. No other metal,
  side, window, contract month or threshold.
- **Part A passes:** the same trades as a paper record from the settlement
  of 2026-12-28 to that of 2027-01-27 on the same bar, and a look at the
  book on an ordinary day (one small futures contract's worth within 2bp
  of the best price). Only then a question to the user about money.
- **Part B fails:** hedged carry on Kalshi's currencies stops the same way.
- **Part B passes:** the user is asked about one contract of each.

## What a pass would not show

- That it lasts: Kalshi starts paying makers in the metals on 01-01, and
  anyone with both accounts can take the same trade.
- A margin call on one side while the other side's gain cannot be moved:
  gold and silver trade on Kalshi through the weekend, the futures do not.
- The broker's own charges on top of the exchange's, which its site does
  not let us read.
- Fills: both sides are assumed to trade at the settlement minute.

## Result, Part A (2026-12-25): PASS, on gold alone

Scored once, with the scorer committed first (`scripts/perp-futures.py`,
tests and data checks passing). Percent a year. Price, funding and costs
are of the dollars held; net, all costs in the window and the halves are
on capital, the halves before costs.

Choosing, through 11-18:

| | days | price | funding | costs | net on capital | all costs in the window |
|---|---|---|---|---|---|---|
| **gold** | 63 | -5.63% | +8.57% | 0.21% | **+7.27%** | +7.10% |
| silver | 63 | -7.52% | +7.34% | 0.31% | -0.58% | -0.70% |
| platinum | 52 | -8.67% | +9.16% | 0.47% | +0.03% | -0.38% |
| palladium | 52 | -10.86% | +8.43% | 1.16% | -4.26% | -4.99% |
| copper | 38 | -10.84% | +5.47% | 0.52% | -12.63% | -13.68% |

Only gold cleared 6%. Test, 11-19 to 12-23:

| | price | funding | costs | net on capital | all costs in the window | halves |
|---|---|---|---|---|---|---|
| **gold** | -4.00% | +9.75% | 0.23% | **+14.68%** | +13.86% | +24.9% / +4.9% |
| silver (reference) | -4.99% | +4.67% | 0.37% | -0.81% | -1.42% | -7.2% / +7.0% |
| platinum (reference) | +6.27% | +0.54% | 0.36% | +8.64% | +7.89% | -9.1% / +29.0% |
| palladium (reference) | -0.81% | +3.85% | 1.34% | +2.01% | +0.01% | +15.1% / -8.9% |
| copper (reference) | +0.74% | +2.36% | 0.54% | +5.48% | +4.02% | +23.7% / -11.9% |

- Net +14.7% a year on capital against a bar of 6%.
- One of one chosen above zero. With a single metal chosen, that second
  test says nothing.
- Both halves above zero, the second much the weaker.
- Worst fall of the hedged pair: 0.5% of capital.

**In dollars, an upper bound:** ten ounces (about $36,500 of gold, about
$13,700 tied up across two accounts) made $182, $183 and $126 on the three
entries, $164 on average for the month with every cost charged. The nine
weeks before made $204 on the same ten ounces, about $97 a month.

**What drives it.** Buyers of leverage on Kalshi paid about 84bp over the
month; holding the future cost 34bp, costs 5bp. Recomputed from the raw
files without the scorer: the same. With April or June gold instead of
February the test reads +14.4% and +13.7%.

**Why it could stop.** Funding comes in spells. From mid-September to
mid-October it averaged about 1bp a day, less than the 1.35bp the future
costs. Since 10-19 it has mostly been 3 to 5bp, but 0.5bp in the week of
12-07. Nobody has to keep paying, and Kalshi starts paying makers in this
market on 01-01.

**What it rests on:** one metal and one month. Platinum's reference figure
came from its price drifting, not from funding, and does not reopen it.

**Next, as fixed above:**
- the paper record, same contract (GCG27), in at the settlements of 12-28
  to 12-30, out 01-25 to 01-27, halves split at 01-12, the same three
  tests: `--paper`, scored in the first sprint after, 2027-01-28;
- the book on an ordinary day: `--book`. On Christmas morning it already
  held 5 to 8 ten-ounce contracts within 2bp of the best price.

Only if both hold does it go to the user with a question about money. It
would need an account for perpetuals at Kalshi's own broker and a futures
account, no program: two orders to open, two to close, and a watch on the
margin of each side.
