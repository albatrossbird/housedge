# Kalshi home-value ladders: plan, fixed before any Kalshi price is recorded

Written 2026-12-14 from the scoreboard queue (item 1; `ideas.md`,
2026-12-12 scout). Kalshi listed monthly ladders on Zillow's home value
index for all 50 states and the US on 2026-12-10..12. The question: does
a plain forecast built from Zillow's free files beat Kalshi's prices
after fees? Nothing has settled yet, so this is a **forward paper
record**, not a backtest. Paper only: no order is placed and nothing is
spent.

**Seen before writing.** No Kalshi price or book for these series. The
scout read volumes only; this sprint read contract terms and strikes.
So every event is scored.

## Series and settlement (read from Kalshi's terms)

- **Series**: `KX<ST>STATEHOME` for the 50 states and `KXUSAHOME`, 51
  in all, each a ladder of 5-11 "above $X" strikes on December 2026
  (`-31DEC26`; Alabama's event is `-31DEC26CMP`). `KXUSAHOMEA` (December
  2027) is left out: a 13-month horizon, settling in 2028.
- **Underlying** (HOMEVALUE terms, Appendix A): the ZHVI for
  **single-family homes, middle tier, smoothed, seasonally adjusted**,
  for the Zillow region ID in the rules. Checked against the strikes:
  every one of the 51 ladders brackets the October 2026 value of that
  file (Zillow Research `State_zhvi_uc_sfr_tier_0.33_0.67_sm_sa_month.csv`,
  and the US row of the Metro file). It is not the non-seasonally-adjusted
  series the scout guessed, so there is no December seasonal dip to
  trade.
- **First print governs.** "Only the value reported in the initial,
  non-preliminary report for that month"; Zillow's later restatement does
  not count. The value on Zillow's Home Values page governs, with Zillow
  Research as the fallback. This record reads the Research file; the two
  differing is a risk this record can see only through settlements.
- Closes 2027-02-01; Kalshi expects to settle the states ~2027-01-20 and
  the US ~2027-02-03. Fee: quadratic, multiplier 1 (read per series by
  the runner).

## The forecast (frozen)

Information available at entry is Zillow's file through month L. Target
month T, horizon H = T - L months.

    log v_T = log v_L + sum over j=1..H of (g + 0.5 x a x j)
    g = log(v_L / v_{L-1}),  a = g - log(v_{L-1} / v_{L-2})

Last month's growth plus half its change. Chosen on the free file only
(targets 2023-01..2026-10, 50 states and the US, 2,346 forecasts):

| rule | RMSE, H=1 | RMSE, H=2 |
|---|---|---|
| no change | 0.38% | 0.75% |
| mean of last 3 growths | 0.26% | 0.59% |
| last growth | 0.160% | 0.431% |
| **last growth + 0.5 x change** | **0.133%** | **0.389%** |
| last growth + 1.0 x change | 0.151% | 0.484% |

The 0.5 was picked on this same history: a mild in-sample choice,
stated, and frozen.

**Probability**: a normal on the log forecast, P(above K) =
1 - Phi((ln K - forecast) / sigma). **Sigma per region and horizon** is
frozen in `scripts/hv-sigma.json`: twice that region's RMSE above
(floors 0.15% at H=1, 0.40% at H=2). Median 0.24% at H=1 (range 0.15-0.44%),
0.72% at H=2 (0.45-1.25%). Doubling covers two things the history cannot
show: the gap between first print and the revised file the RMSE was
measured on (Zillow keeps only the current vintage, and no archived copy
exists), and fat tails.

## The paper trade (one primary rule)

- **Primary entry: H = 1**, at the first daily run whose Zillow file
  holds month T - 1 (for December 2026, the first run after November's
  value is published, expected mid-December). Each event is entered
  once at H = 1.
- Per strike: buy YES if P - YES ask - fee >= 5c; else buy NO if
  (1 - P) - NO ask - fee >= 5c; else nothing. One contract per strike,
  at the ask the runner reads. Fee is Kalshi's quadratic taker fee.
- Scored on Kalshi's own result for the market, never on our read of
  Zillow.
- Later months: the same rule for every monthly event Kalshi lists on
  these 51 series, entered at H = 1.

## The bar (all of it)

Every region shares one national housing cycle, so the 51 events of a
month are close to one draw. The unit of evidence is the **target
month**, not the event.

1. At least **4 scored target months** and **100 trades**.
2. Mean P&L per contract after fees **> 0 pooled, and > 0 in at least
   3 of the first 4 months** (and in at least 75% of months after that).
3. Event-clustered t >= 2 (region-month events), as a second check
   only, since it overstates independence.

**Stop rule**: after 2 scored target months, if the pooled mean is <= 0,
stop the record and close the item. If Kalshi stops listing new monthly
events, the record ends where it is and is reported as too small.

Earliest possible verdict: four months settled, so about May 2027 if
Kalshi lists January-March 2027 ladders.

## Reference only (never a second chance)

- **H = 2 entries**: the same rule at the first run whose file holds
  T - 2 (for December 2026, the first run, with October's file). Logged
  and scored separately; never promoted.
- Revision size: the runner snapshots each region's last six months
  from the Zillow file every day, so first print versus later prints is
  measured from now on.

## Where it runs

`scripts/hv.py` (`calibrate`, `paper`, `score`, `pull`/`push`) and
`.github/workflows/home-values.yml`, daily. Reads public Kalshi books and
Zillow's free files. The record (entries, settlements, Zillow snapshots,
books) lives only in the private `stream-archive/hv/` folder, never in
the repo. About a minute of Actions time a day.
