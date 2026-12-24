# Options income: wheel, covered calls, cash-secured puts, spreads

The user asked for this on 2026-12-23 and lifted the no-stocks rule for
this one line of work. No order is placed and nothing is spent.

**Question.** After costs, does any of these beat HOLDING the same index
or stocks over the same dates? Zero is not the benchmark.

**Seen before writing.** Published work says put- and call-writing
indexes trailed the S&P 500 after about 2010, and a search on 2026-12-23
found 24 of 24 live option-income funds behind it since their start. So
part A is expected to fail; it is run to measure by how much, and
whether the lower risk is worth anything. No return below had been
computed when this was committed.

## Part A: the published indexes (free)

- **Series** (daily files from the exchange that publishes them):
  PUT (monthly at-the-money puts), PUTY (2% out), WPUT (weekly
  at-the-money puts), BXM (monthly at-the-money covered call), BXY (2%
  out), BXMD (30-delta), BXMW (weekly), BXMC (covered
  call sized by the level of VIX), CMBO (covered combo), CLL (collar), CNDR (iron
  condor: two credit spreads), BFLY (iron butterfly). All are on the
  S&P 500. Left out: the Russell 2000 and Nasdaq versions (another
  benchmark) and PPUT (buys puts).
- **Benchmark:** S&P 500 total return. Cash: 3-month Treasury bills.
- **Months:** last value of each calendar month, through 2026-11.
- **Costs:** the indexes assume none. Taken off: 0.5% a year from
  monthly series, 1.0% from weekly ones and from CNDR and BFLY (more
  legs). Gross is shown too.
- **Periods:** by decade as far as each file goes, and 2010-01 on. The
  last is the one judged.
- **Shown:** yearly return, volatility, worst month-end drawdown, worst
  month, that drawdown in dollars on $5k, $10k and $25k.
- **Tax:** a rough after-tax yearly return, 2010 on, for someone in the
  24% federal bracket in Virginia (5.75%): index options taxed every year
  60% long-term, 40% short-term (24.35%), losses carried forward; holding
  taxed on dividends yearly and on the gain at the end (20.75%).
- **Passes** (since 2010, after cost) if EITHER it returned more than
  the S&P 500, OR its monthly excess return has positive alpha against
  the S&P 500's with t of 2 or more. The second would mean "worth it with
  leverage or as a lower-risk holding", and is reported as that, not as
  beating holding. Twelve series are tried, so one t just over 2 is weak.

Part B (the rules on real quotes, stocks included) is written into this
file, and committed, before any of its results are seen.

## Part A result (2026-12-23): 0 of 12 pass

Since 2010, after cost, against 13.85% a year for holding: PUT 7.47%,
PUTY 5.71%, WPUT 3.49%, BXM 6.56%, BXY 8.96%, BXMD 9.37%, BXMW 6.37%
(14.43% on its dates), BXMC 8.31%, CMBO 7.57%, CLL 7.83%, CNDR -0.79%,
BFLY -4.49%. Alpha is negative in all 12; WPUT, BXMW and BFLY are
clearly negative (t -3.54, -2.50, -2.05). Risk was lower (vol 6-12%
against 14%), worst drawdown was not much lower (17-28%, against 24%;
BFLY 60%). They did beat holding in 2000-09, when holding lost money.
Weekly selling is worst, and iron condors made nothing even before cost.
`scripts/options-index.py`.

An index says nothing about single stocks, so part B runs all the same.

## Part B: the rules on real quotes (committed before any result)

- **Quotes:** a free public database of end-of-day bids and asks,
  2019-02 on, taken one to three times a week, three expiries a date
  (about 2, 4 and 7 weeks), strikes from about 5 to 95 delta. Prices,
  dividends and splits from the same publisher. Looked at so far: dates,
  expiries and deltas only.
- **Names, fixed by rule:** the S&P 100 as listed on 2019-01-13 (so later
  winners are not picked), followed through renames, dropped when the
  data ends; and SPY, QQQ, IWM apart. Reported separately: the 100
  stocks, and the three funds.
- **Benchmark:** the same names, equal weight, rebalanced monthly, with
  dividends, over the same months. A stock that has no quotes in a month
  leaves both sides.
- **Fit 2019-02..2022-12, judge 2023-01..2026-11.** The later period is
  scored once, after the fit table is written into this file.
- **Fills:** sell at the bid, buy at the ask, $0.65 a contract each way
  (none on an expiry worthless), $0 on shares. No quote or a zero bid
  means no trade.
- **Cash** behind puts earns 3-month bills. No margin.
- **Between quotes** an open option is marked from the implied
  volatilities quoted that day; only the monthly marks and the
  profit-taking exits lean on that. Expiry is settled on the close.

| Rule | What it does |
|---|---|
| Wheel | sell a cash-backed put; if assigned, keep the shares and sell calls until called away, then puts again |
| Puts | the same put; shares sold at the expiry close |
| Covered calls | always own the shares; sell calls; if called, buy back at that close |
| Put credit spread | sell the put, buy the listed put nearest half its delta; cash equal to the full width less the credit held behind it, a quarter of the account at risk at a time, the rest in bills |

Grid, the same for all: short delta **0.15 / 0.30 / 0.45**; days to
expiry **about 14 / 28 / 45**; exit **hold to expiry / take 50% of the
credit / take 50% or, with half the time gone, close and sell the next
one**. The wheel also with **every stock / only stocks above their
200-day average when a put is sold**. 54 + 27 + 27 + 27 = 135 settings,
all reported, for each of the two name groups.

**Choice and bar.** For each rule and group, the setting with the best
yearly return less benchmark in the fit period goes forward, plus the
one with the best alpha t. In the judged period one passes only if it
(1) returned more than the benchmark after costs, and (2) has a monthly
difference with t of 2 or more. If only its alpha has t of 2 or more it
is reported as "less risk for its return, not more money". Eight or so
rule-group pairs are judged, so a single t just over 2 is a lead for a
paper record, not a finding.

**Not tested here:** long-dated call debit spreads. The free quotes stop
at about two months. Free archives that go further need the user to open
an account; paid ones need the user's OK on a price.

### Data notes, written before the first result

- The database has no QQQ or IWM quotes. The fund group is SPY alone.
- Quotes match the same day's close by put-call parity (no date carried
  the day before's).
- Fixed: three repeated or misdated 20-for-1 splits; four bad prints in
  AT&T and Pfizer; 13 spin-off dates the split file lacks, taken as a
  split of equal value from the public adjusted series; the old Facebook
  ticker, reused by a fund in 2025. United Technologies and Raytheon
  Technologies are scored as two names; DowDuPont is left out and DuPont
  starts after its break-up. After the fixes every stock's holding return
  is within 4% of the public adjusted series over the whole period,
  except AT&T (8% low, missing dividends, which slightly favours puts).
- Early assignment is ignored, and so is any call assigned just before a
  dividend: both flatter the rules a little.

## Part B, fit period (2019-03..2022-12, 46 months), written before the judged period

Every setting is in `options-income-fit.txt`. Yearly return after costs:

| | Settings | Beat holding | Best | Median | Worst | Holding |
|---|---|---|---|---|---|---|
| 100 stocks: wheel | 54 | 0 | 5.6% | 1.9% | -14.0% | 12.3% |
| 100 stocks: puts | 27 | 0 | 2.1% | -1.2% | -13.7% | 12.3% |
| 100 stocks: covered calls | 27 | 0 | 9.7% | 3.4% | -11.8% | 12.3% |
| 100 stocks: put spreads | 27 | 0 | -4.1% | -21.1% | -89.0% | 12.3% |
| SPY: wheel | 54 | 0 | 9.1% | 3.5% | 0.5% | 10.5% |
| SPY: puts | 27 | 0 | 8.8% | 3.8% | -1.7% | 10.5% |
| SPY: covered calls | 27 | 1 | 12.5% | 6.7% | 3.3% | 10.5% |
| SPY: put spreads | 27 | 1 | 12.7% | 0.1% | -45.0% | 10.5% |

The put spread that beat holding on SPY fell 76% on the way.

**Going forward** (best return; best alpha t where different):
stocks: wheel 0.15/45d/hold/trend; puts 0.45/28d/hold and 0.15/28d/hold;
calls 0.15/28d/hold and 0.45/45d/hold; spread 0.15/45d/hold and
0.45/45d/hold. SPY: wheel 0.30/14d/hold/all and 0.15/28d/half+time/all;
puts 0.45/14d/hold and 0.15/28d/half+time; calls 0.15/45d/hold; spread
0.30/14d/hold.

**A sensitivity added here, before the judged period:** the same
settings with every option filled halfway between bid and ask. Closing
quotes on single stocks can be wider than what a patient order gets, so
this is the kindest case. It is not the bar.

**Judged period shortened before it was scored:** the bulk quote file was
cut off twice (a server reset at 2026-02-10, then a restart of this
machine), so the period is 2023-01..2026-01, 37 months, not 47. The
missing months stay unread and can serve as a later check.

## Part B result (2026-12-23): FAIL. Nothing beat holding by the bar

Judged once on 2023-01..2026-01 (`options-income-judged.txt`). A pass
needed more money than holding AND t of 2 on the difference.

| Rule (setting chosen on the fit) | Judged | Holding | t | Whole 2019-03..2026-01 | Holding | Worst drawdown |
|---|---|---|---|---|---|---|
| 100 stocks: wheel 0.15/45d, trend | 10.8% | 18.0% | -1.56 | 7.9% | 14.8% | -17% |
| 100 stocks: puts 0.45/28d | 9.9% | 18.0% | -2.09 | 5.5% | 14.8% | -20% |
| 100 stocks: calls 0.15/28d | 15.4% | 18.0% | -2.58 | 12.2% | 14.8% | -24% |
| 100 stocks: put spreads 0.15/45d | 4.7% | 18.0% | -2.89 | -0.3% | 14.8% | -22% |
| SPY: wheel 0.30/14d | 17.0% | 22.8% | -1.10 | 12.5% | 15.8% | -19% |
| SPY: puts 0.45/14d | 15.7% | 22.8% | -1.46 | 11.8% | 15.8% | -20% |
| SPY: calls 0.15/45d | 22.3% | 22.8% | -0.38 | 16.8% | 15.8% | -23% |
| SPY: put spreads 0.30/14d | 46.3% | 22.8% | +1.56 | 26.6% | 15.8% | -76% |

Holding's worst drawdown was -23% (stocks) and -24% (SPY).

- **The SPY put spread is borrowed exposure, not an edge.** Its beta is
  2.2 and its alpha t 0.51 (judged) and 0.25 (whole). Holding 2.2 times
  SPY with money borrowed at bills plus 1% made 27.4% with a 49%
  drawdown, against the spread's 26.6% and 76%. (Comparison added after
  the scores.)
- **The lesser bar, "less risk for its return", was met once:** SPY puts
  at 0.15 delta, 28 days, closed at half the credit or half the time,
  alpha t 5.66 judged, 0.96 in the fit, 2.16 over the whole. It made
  10.9% against 22.8%, and 7.5% against 15.8% over the whole. The judged
  years hold no crash, which is when such a rule looks its best. Not
  more money, so not a yes.
- **Midpoint fills** (kinder than real): stock wheel 14.9%, puts 14.7%,
  calls 17.6%, all still behind 18.0%. Stock put spreads at 0.45 delta
  made 34.8% (t 2.16) with a beta of 1.93 and alpha t 0.92: borrowed
  exposure again, and at real quotes the family lost money. On single
  stocks the spread between bid and ask is most of the story.
- **Limits:** closing quotes, early assignment ignored, calls sold
  whatever the cost basis, one position a name at a time, seven mostly
  rising years. Holding wins big in such years; in 2000-09 the S&P
  indexes of part A did beat holding.

**Not tested here:** call debit spreads (part C, below). Scripts: `options-index.py`, `options-sim.py` (+ test).

## Live records looked for (2026-12-23)

- Funds, dividends included, from launch to 2026-12-21, recomputed here
  from public adjusted prices against SPY on the same dates: put writing
  7.9% against 14.8%; a wheel fund 9.9% against 14.7% (since 2024-05);
  S&P covered calls 8.1% against 14.0%; Nasdaq covered calls 8.1%
  against 13.4%; and eight more, all behind. A wider search found 24 of
  24 behind.
- People: no audited or broker-verified record of several years was
  found that beat holding. The best documented one, by its author's own
  table, trailed the index slightly with a smaller drawdown.
- Studies read by the search: the index premium has been near zero for
  about 15 years (a Federal Reserve bank paper, 2025); single stocks have
  shown little premium to collect in the first place.

## Part C: call debit spreads, up to nine weeks (plan, 2026-12-23, before any result)

The user asked why the site's strategies were not being tested. The wheel,
puts, covered calls and credit spreads were (above). Debit spreads were
not, because the site describes long-dated ones and the free quotes stop
at about nine weeks. This tests the ones the quotes allow.

- **Rule.** Buy a call, sell a higher call of the same expiry. 10% of the
  account is paid for each new spread (the most it can lose), the rest
  sits in bills. One spread a name at a time, a new one on the next quote
  date after the last ends.
- **Grid, all 48 reported for each group:** long delta **0.50 / 0.70**;
  short delta **0.15 / 0.30**; days to expiry **28 / 60**; exit **hold /
  take half of the most it can make / that, or close with half the time
  gone**; **every date / only above the 200-day average**.
- **Names, quotes, fills, costs, periods, benchmark:** as in part B (buy
  at the ask, sell at the bid, $0.65 a contract a leg). Early assignment
  of the short call before a dividend is ignored, which flatters it a
  little.
- **Choice:** best yearly return over holding in the fit years, and best
  alpha t. Judged once on 2023-01..2026-01.
- **Bar.** A debit spread is a bet on rising prices with built-in
  borrowing, and the judged years are known to have risen 18.0% (stocks)
  and 22.8% (SPY) a year. More money than holding would only show that. So
  a pass needs all three: more money than holding, t of 2 or more on the
  monthly difference, AND alpha t of 2 or more against the same names.
  Midpoint fills are shown as the kindest case and are not the bar.
- **Expected:** fail on alpha. Both legs are priced off the same
  volatility, so there is little premium either way, and two spreads are
  paid on each round trip.

**Also shown, never a pass: three of the site's own example stocks**
(NVDA, ORCL, GOOG; the other three have no quotes here). Every strategy at
the settings already chosen on the 100 stocks, against holding the same
three and against SPY, 2019-03..2026-01. These names are known winners, so
this only answers "how can someone say the wheel beat the market?".

### Part C, fit period (2019-03..2022-12), written before the judged period

All 48 settings are in `options-debit-fit.txt`. Yearly return after costs:

| | Settings | Beat holding | Best | Median | Worst | Holding |
|---|---|---|---|---|---|---|
| 100 stocks | 48 | 0 | 6.1% | -6.1% | -50.1% | 12.3% |
| SPY | 48 | 37 | 38.7% | 13.6% | 1.4% | 10.5% |

No setting had an alpha t of 2; the best was 1.60, on SPY. Filled halfway
between bid and ask, 14 of the 48 stock settings beat holding (median
9.9%) and 39 on SPY; still none with an alpha t of 2.

**Going forward.** Stocks: long 0.50 / short 0.15, 60 days, hold, every
date (best return); long 0.70 / short 0.15, 60 days, hold, above the
200-day average (best alpha t). SPY: long 0.50 / short 0.15, 60 days,
close at half of the most it can make, every date (best on both).

## Part C result (2026-12-23): FAIL

Judged once on 2023-01..2026-01, real quotes:

| Setting | Judged | Holding | t | Alpha t | Beta | Holding, same swing* |
|---|---|---|---|---|---|---|
| Stocks: 0.50/0.15, 60d, hold | 10.5% | 18.0% | -2.97 | -3.35 | 1.08 | 19.0% |
| Stocks: 0.70/0.15, 60d, hold, trend | 6.8% | 18.0% | -3.46 | -3.28 | 0.60 | 12.7% |
| SPY: 0.50/0.15, 60d, half | 29.0% | 22.8% | +0.78 | -1.71 | 2.27 | 45.2% |

*The same names held at that beta, the extra borrowed at bills plus 1%.

- **SPY made more money and still fails**: it swung 2.3 times as hard as
  SPY, and plain borrowing at that size made 45.2% with a smaller drawdown
  (-20% against -28%). Over 2019-03..2026-01 it made 34.3% against 15.8%
  with alpha t 1.42, but it was picked as the best of 48 on the first four
  of those years, so that figure flatters it.
- **Midpoint fills:** the stock setting chosen that way made 33.9% against
  18.0% (t 2.09, alpha t 1.02, beta 1.70), so even the kindest case misses
  the bar; SPY 30.2% (alpha t -1.61). On single stocks the bid-ask spread
  is again the difference between making and losing money.
- **Not tested: long-dated spreads (6 months and more), which is what the
  site describes.** Free quote-only checks (2026-12-23) of daily settlement
  prices plus contract lists for all S&P 500 futures options: $2.58 for
  2012, $5.23 for 2024, $2.95 for June to November 2026. One day a month is enough, so
  2010-2026 would cost under $5. Not bought; the user is asked.

**The site's example stocks** (NVDA, ORCL, GOOG, 2019-03..2026-01, yearly):
holding the three 43.7%, SPY 15.8%. At the settings chosen on the 100
stocks: debit spreads 38.5%, covered calls 33.1%, puts 17.3%, wheel 8.3%,
put spreads 5.3%. Added afterwards: over every setting of every rule (183),
one beat holding the three, and 68 beat SPY; the best of the 54 wheels made
21.2%. So "I beat the market with the wheel" can be true and come entirely
from the stocks.

Scripts: `options-debit.py` (+ test).

## What 5% a month would take (2026-12-24, after the scores)

The user was told of someone making 5% a month this way (80% a year;
$10,000 becomes $3.5 million in ten years). This describes results already
read; it is not a test and has no pass. Compounded monthly, 2019-03 to
2026-01, real quotes:

- **SPY and the 100 stocks: 0 of 183 settings reached 5% a month**, at real
  quotes or at midpoint. Best with hindsight: SPY debit spreads 0.50/0.15,
  28 days, half: 3.11% with a 47% drawdown. Holding: 1.23% (SPY), 1.16%
  (stocks). At 2.2 times the size that best one reaches 5.0% with an 81%
  drawdown; the next four never reach it at any size.
- **One name at a time (99 stocks and SPY, 18,300 pairs): 1 reached it**,
  put spreads on NVDA at 0.45 delta, 28 days, hold: 5.34% with a 70%
  drawdown. Owning NVDA made 4.82%. Of all pairs, 1,251 beat holding the
  same name (7%); at midpoint fills 5,387 did, and 33 reached 5%.
- **Premium is not profit.** One 28-day cash-backed put at a time on NVDA
  at 0.45 delta took in 5.60% of the cash a month and won 79% of the time;
  2.02% a month was kept. ORCL 3.43% in, 0.27% kept; GOOG 3.31%, 0.86%;
  SPY 1.95%, 0.67% (interest on the cash not counted). Winning put spreads
  made 34-48% on the money at risk; all trades together -5% to +17%.

So a 5% month is easy to report from premium or from winning trades, and
nothing here made it on a whole account without losing most of the money
on the way. What would settle a claim: a broker's statement or a trade log,
scored against holding the same stocks.
