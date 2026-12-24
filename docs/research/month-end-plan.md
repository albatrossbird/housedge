# Long Treasuries over the last three trading days of the month: plan, fixed before any price is read

Written 2026-12-24 from the top of the scoreboard Queue (`ideas.md`,
2026-12-24). Bond indexes are reset on the last trading day of the month
and get longer, so funds that track them must buy. The claim (SSRN
3440417, version of 2019-11-22, read by us): held only over the last three
trading days, 10-year notes made +0.25% a month over financing and 10-year
futures +0.17%, 1990-2018, before costs (Tables 1 and 8). Its five-year
blocks are all positive, 2015-18 included.

**Not fully unseen.** A second paper (SSRN 7601879, abstract only) finds
the last day still strong through 2024, so only 2025-01 on is new to
everyone. We have read no price around any month-end.

## Data (free)

- **Prices:** daily closes and dividends of IEF, the 7-10 year Treasury
  fund, from Yahoo's public chart file; IEI (3-7 years) and TLT (20+) for
  reference. Kept in `.me-cache/`, never committed. The fund stands in for
  the future: it closes at 4 p.m. New York, the time the main bond index
  has priced at since 2021-01-14 (3 p.m. before).
- **Financing:** 3-month T-bill (FRED `DTB3`), by calendar day, taken off
  the fund's total return. A future carries the same cost in its price.
- **Check on the prices:** Treasury yields (FRED `DGS7`, `DGS10`).

## The rule (one primary cell)

- **Trade:** buy at the close of the fourth-last trading day of the month,
  sell at the close of the last. Trading days are the fund's own.
- **Months:** 2019-11, the month the paper came out, to 2026-11: 85.
- **Cost:** 0.025% a round trip. That is one tick plus commission on a
  10-year future (~$20 on ~$110,000), scaled up because the fund's
  duration is about a quarter longer than the future's.
- **Control:** the rest of each month cut into three-day blocks, counted
  back from the entry, blocks inside the month only.

## The bar (all four)

1. Mean after costs above zero at **t >= 2**.
2. The month-end windows beat the control blocks at **t >= 2** (Welch,
   before costs).
3. Positive after costs in both halves (2019-11..2023-04 and
   2023-05..2026-11), **and** over 2025-01..2026-11, the months no paper
   covers.
4. All 85 months scored.

**How likely a real edge is to pass.** From the paper's own figures the
fund should move about 0.74% either way in a window and gain ~0.19% before
costs if nothing has decayed, which is t ~2.1 on 85 months. So this is a
coin flip even if the claim is right, and about 1 in 50 if it is not.

## Reference only (never a second chance)

- The last 1, 2 and 5 days; the first three days of the next month (does
  it reverse?).
- IEI and TLT; the 10-year yield's change over the window (paper: about
  -2.5bp).
- Before and after 2021-01-14; quarter-ends; the refunding months
  (February, May, August, November); by year.
- Costs of 0, 0.01% and 0.05%; without the best month; from 2019-01, the
  first month after the paper's sample.

## Plumbing, before the score

No result from 2019-11 on is printed until all three hold:

1. One close for every trading day of the New York Stock Exchange since
   2002-08; total returns rebuilt from raw closes and dividends match the
   adjusted series to 0.01% a day.
2. On days outside the last three of a month, the fund's daily return
   against the change in the 7- and 10-year yields: correlation at or
   below -0.9.
3. On the paper's own years that the fund covers (2002-08..2018-12), the
   three-day window is positive and within two standard errors of the
   paper's figure at the fund's duration (~+0.19%).

**A fix to check 1, 2026-12-24, before the score.** It first read 0.0120%
on one day in 2003, over the 0.01% line. The fault was in the check: the
file adjusts for a dividend by dividing by (previous close - dividend), and
we compared that with adding the dividend. By the file's own formula the
worst day is 0.0002%. The score still adds the dividend, which is what a
holder gets.

## Stop rule

- **FAIL:** closed. No other window, maturity, month filter or entry time
  is tried on these months. A t between 1 and 2 would mean unproven, not
  wrong, and it still closes: at 12 trades a year a forward record could
  not settle it within five years.
- **PASS:** for the same reason it does not go to a paper record. It goes
  to the user as a decision on small size (one contract, or the fund),
  with the loss stop written before the first trade. First possible entry:
  the close on Monday 2026-12-28, out on Thursday 2026-12-31. No money
  either way without the user.

## What a pass would not show

That the future gains as much as the fund at 4 p.m. (checked next, on
futures prices), what happens on days the bond market closes early
(2026-12-31 may be one), or that the effect outlives more money chasing it.
