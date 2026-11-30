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
