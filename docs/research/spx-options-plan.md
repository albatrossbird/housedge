# Selling S&P 500 options (defined risk): the gate, fixed before any data is read

Written 2026-12-04. The one stock-market test the user opened (2026-12-03,
testing only). Bitcoin's version failed because spreads took ~99% of the
credit (`cme-condor-plan.md`). This is the gate, as for bitcoin
(`vrp-plan.md`): is there a premium in S&P 500 defined-risk option selling
at all, before we pay for quotes? Seen before writing: that Cboe's
benchmark index files and FRED's T-bill series download, and their first
date (CNDR and BFLY from 1986-06, PUT from 1991, BXM from 2002 in these
files). No index value has been read beyond the first row.

## Data (free)

- **Cboe S&P 500 Iron Condor Index (CNDR)**, daily closes: sells
  out-of-the-money SPX puts and calls each month and buys further
  out-of-the-money wings, held to expiry (Cboe's methodology). Priced
  from Cboe's own settlement and opening prices, with no commissions and
  no bid-ask: an upper bound on what a trader keeps.
- **Cash:** FRED 3-month T-bill (TB3MS), monthly, as the risk-free rate.

## The measure (one primary cell)

**CNDR's monthly return minus the month's T-bill return** (month-end to
month-end). If the index already credits interest on its collateral this
is its excess return; if not, the comparison is conservative.

## The bar (all three)

1. Mean monthly excess return above zero at **t >= 2**.
2. Positive in both halves (months split in two by count).
3. The worst month printed as the number of average months it erases.
   Not a pass condition, but over 24 (two years) is recorded as not
   worth selling, whatever the t (the same line as the bitcoin gate).

**PASS:** a quote for SPX/XSP option data (OPRA via Databento, quote
only) and a plan judged on real bid and ask; buying anything needs the
user. **FAIL:** S&P 500 option selling stops.

## Reference only (never a second chance)

- Cboe PutWrite (PUT), BuyWrite (BXM) and the iron butterfly (BFLY), the
  same measure.
- By decade, and 2015 onwards.
- Sharpe ratio (annualised) and the worst 12-month run.

## What a pass would not show

- That a real trader's fills match Cboe's settlement prices: the bid-ask
  is the whole question, as bitcoin showed.
- That the next crash looks like 1987, 2008 or 2020.

## Result, 2026-12-04: FAIL

`python3 -I scripts/spx-options.py --score`. Plumbing: 485 CNDR months
(1986-07..2026-11), T-bill 1934 on; PUT is continuous only from 2007 in
Cboe's file.

| CNDR minus the 3-month T-bill, monthly | months | a month | t | Sharpe | worst month |
|---|---|---|---|---|---|
| **all** | 485 | **+0.194%** | **2.13** | 0.33 | -10.45% (53.7 average months) |
| first half (to 2006-08) | 242 | +0.421% | 3.23 | 0.72 | -10.45% |
| second half (from 2006-09) | 243 | **-0.031%** | -0.25 | -0.06 | -7.96% |

- **The premium is gone since about 2010**, even at Cboe's own prices
  with no bid-ask and no commissions: 2010-19 -0.088% a month, 2020-26
  -0.091%, 2015 onwards -0.047%. Real fills could only do worse.
- **The worst month (-10.45%) erases 53.7 average months**, over the
  24-month line, so it would be recorded as not worth selling even had
  the halves passed.
- Reference rows (never a second chance): PutWrite +0.481% (t 2.39) and
  BuyWrite +0.387% (t 2.16) are mostly the stock market's own return (a
  sold put or a covered call is long the index), not an option premium.
  The iron butterfly +0.084% (t 0.59). CNDR with no T-bill taken off
  +0.451% (t 4.90); with near-zero rates for most of 2009-2021, that does
  not change the second half's picture.
- It agrees with the scout's 2026 0DTE paper: SPX iron condors lose after
  costs.

**Stop rule applied:** S&P 500 option selling stops; nothing is bought.
With bitcoin's (`cme-condor-plan.md`), defined-risk option selling is
closed on both underlyings tested.
