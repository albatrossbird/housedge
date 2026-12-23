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
