# Kalshi public-data ladders: plan, fixed before any Kalshi price is recorded

Written 2026-12-10 from the scoreboard queue (`ideas.md`, 2026-12-10
scout). Kalshi has started listing monthly ladders that settle on free
government data with years of history. The question: does a plain
forecast built from that data beat Kalshi's prices after fees? No
settled history exists yet, so this is a **forward paper record**, not a
backtest. Paper only: no order is placed and nothing is spent.

**Seen before writing.** The scout quoted prices for the November 2026
ladders of all four series (some looked rich to it). Those four events
are paper-traded by the same rule but **never scored** (`SEEN_BEFORE_PLAN`
in `scripts/pdl.py`). Every later event is scored.

## Series and settlement (read from Kalshi's rules)

| series | what | source | Kalshi counts |
|---|---|---|---|
| `KXWAUSEDTM`, `KXWAUSEDF`, `KXWAUSEDHMC` | Washington title transfers, Toyota / Ford / Honda, monthly | data.wa.gov `cdk6-5kdf` | sum of Transaction Count, Transaction Type "Transfer Title", that make, that month, **from the first dataset update that includes the month** (later filings ignored) |
| `KXTURKEYS` | US turkeys slaughtered, monthly | USDA NASS Poultry Slaughter | Turkeys Total, **first published estimate** |

Left out of this test: `KXCHICKENBREASTM` (needs the AMS weekly reports
for a month-to-date forecast) and `KXFLGRAPEFRUIT` (one quarterly event,
needs the NASS forecast archive). Either gets its own plan if this one
earns it.

## The forecasts (frozen)

Both scale by **business days** (weekdays less federal holidays, observed,
plus the day after Thanksgiving). Chosen by forecast error on the
government data alone, 2020-2026, before any Kalshi price was read:

- **Washington, make m, target month T, latest published month L
  (T - L = 1 or 2):** L's count per business day x the median, over the
  last three years, of (T per business day / L per business day) x T's
  business days. Error (log, rms): Toyota 5.6% / 6.3% at one / two months
  ahead, Ford 5.9% / 6.2%, Honda 7.0% / 7.6%; bias under 0.4%. Lockdown
  months (2020-03..08) excluded. Plain seasonal ratios without business
  days missed by 9-10%.
- **Turkeys:** the year-ago month (latest revision) per business day x the
  mean year-on-year ratio per business day of the latest three first
  prints x T's business days. Error 4.7% / 5.0% on 85 months (2018-2026).
  First prints are revised by 1.1% rms, +0.3% on average.
- **Probability:** P(count > strike) from a normal on the log forecast
  with sigma **7.0% / 7.5%** (Washington, one / two months ahead) and
  **5.0% / 5.5%** (turkeys): the worst make's error, rounded up.

The Washington errors are measured on **revised** history; Kalshi settles
on the **first** update. `paper` snapshots both sources every day, so the
gap is measured from the first new month on. If first prints differ from
later ones by more than 2% on average after three months, the record
stops and a new plan is written; the rule is never patched mid-record.

## The paper trade (one primary rule)

- **When:** the first daily run (16:41 UTC) at which an event is open, its
  month is not yet published, and its forecast exists. Each event is
  entered once and held to settlement.
- **What:** every "above" strike. Buy YES at the ask if model P minus the
  ask minus Kalshi's taker fee is at least **5c**; otherwise buy NO at the
  ask if (1 - P) minus the NO ask minus the fee is at least 5c; otherwise
  nothing. One contract per strike. The fee is Kalshi's quadratic
  (`0.07 x p(1-p)`, multiplier 1 on all four series) at a direct account's
  $0.0001 precision. Every strike's book and model P is recorded, traded
  or not.
- **Score:** P&L per contract after fees; t from per-event means
  (strikes in one ladder are not independent).

## The bar (all three)

1. At least **12 scored events** and **30 paper trades**.
2. Mean profit per contract after fees above zero at **event-clustered
   t >= 2**.
3. Positive on both families (Washington and turkeys) taken separately.

**Stop rule:** at 12 scored events, stop if the mean is at or below zero.
At 24 scored events, decide either way. A pass leads to the user's OK for
small real size, never straight to money. Books are thin (single-digit
volume on some strikes), so the size any pass supports is small.

## Reference only (never a second chance)

- Model log score against the market midpoint on every recorded strike.
- The scout's four unscored November events.

## Where it runs

`.github/workflows/public-data-ladders.yml`, daily, about a minute of
Actions time. The record (`entries.jsonl`, `settled.jsonl` and both
sources' daily snapshots) lives in the private bucket under
`stream-archive/pdl/`, never in the repo. `python3 scripts/pdl.py score`
prints the record; `calibrate` reproduces the error figures above.
