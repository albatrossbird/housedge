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

## Result, 2026-12-24: FAIL, by 0.03 of t

| after 0.025% a trade | mean | t | won | n |
|---|---|---|---|---|
| **last three trading days, 2019-11..2026-11** | **+0.143%** | **1.97** | 56% | 85 |
| 2019-11..2023-04 | +0.174% | 1.51 | 55% | 42 |
| 2023-05..2026-11 | +0.113% | 1.24 | 58% | 43 |
| 2025-01 on | +0.081% | 0.71 | 57% | 23 |

Point 1 needed t 2 and fails. Points 2 to 4 pass: the rest of the month
lost 0.059% per three days, so the windows beat it by 0.227% (t 2.80); both
halves and 2025 on are positive; all 85 months scored. By the stop rule it
is closed.

**The number is right.** Separate code gives +0.1434% and t 1.969; log
returns give 1.94, and bills at their true yield 1.96. The windows move with
the 7- and 10-year yields at a correlation of -0.98, with no bad print. No
second price source answered from here.

**How to read it.** Before costs the gain is +0.168%, close to the ~0.19%
the paper implies, so there is no sign it went away when it was published.
The plan said a real edge of that size would pass only about half the time.
So this is unproven, not disproved. It is weakest lately: 2026 is down
0.84% over 11 trades, and 2020 and 2022 made 7.6 of the 12.2 points.

**In dollars** (one 10-year future at today's price, moving 0.79 times the
fund, $20 a trade): about +$121 a month, give or take $562 in any month;
$10,277 over the 85 trades, worst losing run $2,218. An upper bound.

### Reference rows (not a second chance)

| after costs unless said | mean | t | n |
|---|---|---|---|
| last 1 / 2 / 5 days | +0.038% / +0.084% / +0.180% | 0.87 / 1.39 / 2.08 | 85 |
| next month's first three days, no cost | -0.040% | -0.42 | 85 |
| 3-7 year fund, no cost | +0.130% | 3.02 | 85 |
| 20+ year fund, no cost | +0.136% | 0.94 | 85 |
| to 2020-12 / from 2021-01 (index at 4 p.m.) | +0.230% / +0.126% | 1.38 / 1.56 | 14 / 71 |
| quarter-ends / other months | +0.149% / +0.141% | 1.19 / 1.56 | 28 / 57 |
| refunding months / other months | +0.232% / +0.098% | 1.82 / 1.10 | 29 / 56 |
| cost 0 / 0.01% / 0.05% | +0.168% / +0.158% / +0.118% | 2.31 / 2.17 / 1.63 | 85 |
| without the best month | +0.125% | 1.75 | 84 |
| from 2019-01 | +0.165% | 2.44 | 95 |

The 10-year yield fell 1.72bp over the window (t -1.88; the paper ~2.5bp).
By year: 2020 +3.74%, 2021 +0.44%, 2022 +3.84%, 2023 +0.44%, 2024 +2.38%,
2025 +2.71%, 2026 -0.84% (11 trades).

**Seen after the fact, so a candidate at most:** the 5-year note. On the
3-7 year fund it is steadier (t 3.02 before costs, about 2.5 after $20 a
contract), and the paper also rates the 2- and 5-year best for their risk.
We read that row after the score, and the stop rule bars a second maturity
on these months. Only months from 2026-12 on could count, and at 12 a year
that takes four to five years.
