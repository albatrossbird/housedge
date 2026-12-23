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
