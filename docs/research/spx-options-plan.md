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
