# Kalshi's daily bitcoin markets against the options market: plan, fixed before any data is read

Written 2026-11-30 (`options-survey.md`, test 2). Read before writing, for
feasibility only (no price compared with any result):
- `KXBTCD` lists hourly events. The 5pm ET event is open ~25 hours, has
  ~80 strikes $250 apart and is the busiest (2.2M contracts on 11-28).
  The 08:00 UTC event opens only an hour before its close.
- Deribit trades in the next-day expiry run ~3,000 a weekday (11-25),
  against a few dozen an hour for the same-day expiry in its last hours.
  So the next day's options price the 5pm market, not the same-day ones.

## The idea

"BTC above $K at 5pm" pays $1 if true: a digital call. The options market
prices the same thing through its implied volatility at that strike. If
Kalshi's price is off from the options market's by more than the fee,
buy the cheap side on Kalshi.

## The rule (one primary cell)

- **Market:** each day's `KXBTCD` 5pm ET event (close 22:00 UTC in winter,
  21:00 in summer), every strike.
- **Decision time:** 4 hours before the close.
- **The options price:** Deribit BTC option trades in the hour before the
  decision, in the first expiry after the Kalshi close (the next 08:00
  UTC). Each strike's implied volatility is the median of its trades'.
  Between traded strikes the volatility is linear in strike; a Kalshi
  strike outside the traded range is not priced.
- **Fair probability** at the moment of a Kalshi print:
  P = N(d2) - K x phi(d2) x sqrt(T) x dSigma/dK, with
  d2 = (ln(F/K) - sigma^2 T / 2) / (sigma sqrt(T)). Here
  - T is the time from the print to the Kalshi close;
  - sigma and its slope come from the strike's segment;
  - F is Coinbase's one-minute close for the last full minute before the
    print.
  The second term corrects for the smile. Rates and funding are ignored
  over hours.
- **Entry:** the first taker print on each strike in the 10 minutes after
  the decision, priced 5-95c:
  - a YES buy is taken if P - price - fee >= 3c a contract;
  - a NO buy is taken if (1 - P) - price - fee >= 3c.
  - One trade per strike per day.
- **Size and cost:** 10 contracts, taker fee (quadratic, multiplier 1),
  rounded up to $0.0001; held to settlement.
- **Period:** markets closing 2026-06-01 to 2026-11-28. Halves split at
  2026-09-01. If either source starts later, the period starts on the
  first day both exist, and at least 90 days are needed.

## The bar (all three)

1. Mean profit per contract after fees above zero at **t >= 2** by day.
2. Positive in both halves.
3. At least **200 trades** on at least 40 days.

Strikes on one day move together, so the t is by day, not by trade.

## Reference only (never a second chance)

- Margin 0c, 5c and 10c.
- Decision 1 hour and 8 hours before the close.
- No smile correction (the plain N(d2)).
- Near the money only (|K - F| under one standard move).
- **Calibration** over every strike with a print: the Brier score of
  Deribit's P against Kalshi's price as forecasts of the result, by
  probability bucket. This says which market forecasts better even if no
  trade passes.

## Stop rule

If it fails, the trade stops. The pricer is kept for the commodity and FX
hourly markets only if the calibration shows Deribit's P beating Kalshi's
price. If it passes, a paper record follows before anything goes to the
trader. It does not overlap the live rules (they trade the 15-minute
series).

## What a pass would not show

- Size: a print is one trade, at one moment.
- That Deribit's volatility for an expiry 10-11 hours after the Kalshi
  close is right for the hours before it. Intraday volatility is not flat.
- That the settlement indexes agree. Kalshi settles on BRTI's 60-second
  average at 5pm; Coinbase stands in for BRTI here.

## Result, 2026-11-30: FAIL (too few trades, t under 2)

Plumbing cleared: 178 of 181 days usable (3 had too few Deribit strikes).
A median day had 80 strikes, 24 inside Deribit's traded range and 14 with
a print in the 10 minutes. Deribit: a median 63 trades on 11 strikes in
the hour before.

| | trades | days | per contract | t |
|---|---|---|---|---|
| rule (4h before, 3c edge) | 161 | 80 | +4.36c | 1.51 |
| first half (to 08-31) | 90 | 42 | +4.55c | 1.18 |
| second half (09-01 on) | 71 | 38 | +4.12c | 0.93 |

- Positive in both halves, but t 1.51 and 161 trades miss the bar (t >= 2,
  200 trades). The trade stops.

**Reference rows (never a second chance):**

| row | trades | per contract | t |
|---|---|---|---|
| margin 0c | 499 | +4.18c | 2.64 |
| margin 5c | 52 | +2.48c | 0.50 |
| margin 10c | 2 | +2.54c | 0.16 |
| no smile correction | 118 | +3.28c | 1.12 |
| near the money only | 55 | +5.22c | 0.88 |
| decision 1h before | 84 | -1.81c | -0.52 |
| decision 8h before | 326 | +1.07c | 0.51 |

**Calibration** (2,516 prints, YES terms): Brier Deribit 0.0632, Kalshi
0.0638. The options market forecasts very slightly better.

| Deribit P | prints | Deribit | Kalshi | happened |
|---|---|---|---|---|
| 0.0-0.2 | 972 | 0.038 | 0.057 | 0.021 |
| 0.2-0.4 | 182 | 0.296 | 0.304 | 0.236 |
| 0.4-0.6 | 156 | 0.493 | 0.490 | 0.429 |
| 0.6-0.8 | 212 | 0.708 | 0.707 | 0.774 |
| 0.8-1.0 | 994 | 0.960 | 0.945 | 0.966 |

- The two markets agree almost everywhere. Where they differ is the
  tails: on strikes the options call under 20%, Kalshi's prints average
  5.7% against Deribit's 3.8%, and 2.1% happened. Kalshi's long shots are
  priced the richest.
- Per the stop rule, the pricer is kept (Deribit's P beats Kalshi's, if
  only just).

**Candidate, not a finding:** the margin-0c row (499 trades, t 2.64) was
picked after the fact. Its fair test is a forward re-score on events
closing after 2026-11-28 with the same bar (t >= 2, 200 trades, both
halves positive), not a second reading of this period.
