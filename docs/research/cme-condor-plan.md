# Selling weekly bitcoin options on CME: plan, fixed before the data is read

Written 2026-12-02. Test 3 of `options-survey.md`, opened by the variance
premium gate (`vrp-plan.md`: +6.11 vol points a month at t 2.80, but +1.80
at t 0.65 since 2024). Data: one minute of CME quotes (cbbo-1m, from 14:45
UTC) on each of 152 Fridays, 2024-01-05..2026-11-27, for every BTC.OPT
option and BTC.FUT future, bought 2026-12-01 for $2.05. Nothing in it has
been read: not a price, not a symbol.

## The rule (one primary cell)

Every Friday at the 14:45 UTC snapshot, **sell an iron condor on the
weekly option expiring the next Friday** (7 days), hold to expiry.

- **Forward F:** the mid of the front BTC future (the listed future with
  the nearest expiry on or after the option's).
- **Move size:** the at-the-money straddle mid at the strike nearest F,
  divided by 0.7979 F, is the expected one-sigma move m over the week.
- **Strikes:** sell the call at the listed strike nearest F(1 + m) and the
  put nearest F(1 - m); buy the call nearest F(1 + 2m) and the put nearest
  F(1 - 2m). The sold strikes must be outside F and the bought strikes
  further out, or the week is skipped.
- **Prices:** sold legs at their BID, bought legs at their ASK, from the
  last record of each option in the minute. A leg with no record, or no
  bid where it is sold or no ask where it is bought, skips the week.
- **Cost:** $2.50 per bitcoin per leg at entry (a CME exchange fee plus a
  broker's, about $12.50 per 5-bitcoin contract). Nothing at expiry.
- **Settlement:** at 4:00 pm London on the expiry Friday (15:00 UTC in
  British summer time, 16:00 UTC otherwise). The futures price then is
  Coinbase BTC-USD at that minute times the futures/Coinbase ratio at the
  14:45 snapshot that same Friday. Each leg pays its intrinsic value.
- **Units:** dollars per bitcoin of notional (CME quotes these options in
  dollars per bitcoin). A condor's maximum loss is the wider wing's width
  minus the credit.
- **Which options are weeklies:** an option is taken to expire on its last
  listed day in Databento's free symbology. A week whose expiry Friday has
  no listed option ending that day (a holiday) is skipped.

## The bar (all three)

1. Mean profit per condor after costs above zero at **t >= 2** (one trade
   a week, non-overlapping).
2. Positive in both halves (trades split in two by count, in date order).
3. At least **100 trades** of the 152 Fridays.

Printed beside it, not a pass condition: the worst week, as the number of
average weeks it erases. A worst week erasing more than 52 average weeks
is recorded as not worth selling, whatever the t.

## Reference only (never a second chance)

- At mid prices (no spread): how much of the result is the bid-ask.
- Each leg's quoted spread as a share of the condor's credit.
- Wings at 3m instead of 2m; sold strikes at 0.5m and 1.5m.
- The naked short straddle at the money (not defined risk).
- By calendar year, and return on maximum loss.
- How often the week was skipped, and why.

## Stop rule

FAIL: selling bitcoin options stops (Deribit and CME both measured). PASS:
it needs micro option quotes (MBT options, 0.1 bitcoin, not yet found on
Databento) before any paper record, since the full-size contract's
maximum loss is tens of thousands of dollars a condor.

## Plumbing (before any price is compared with any result)

How many Fridays have a weekly expiring 7 days later; how many of those
have all four legs quoted; raw symbols parse into strike and put/call;
Coinbase prices exist at every expiry minute. Under 100 usable Fridays
fails plumbing, and nothing is scored.

## What a pass would not show

- That the micro contract is quoted as tightly.
- That a quote at 14:45 is fillable at size.
- Path risk: held to expiry and unhedged, the condor's payoff is the
  expiry price only, so intraday volatility does not enter, but margin
  calls during the week do.
- That 2024-2026's calm and storms repeat.

## Plumbing amendment, 2026-12-02 (before any scoring)

The first plumbing run found two facts about Databento's symbology, read
from symbols and listing dates only (no price compared with a result):

- **CME reuses instrument ids after expiry.** Taking an id's latest raw
  symbol turned bitcoin options into gold, oil and rates contracts. Every
  lookup is now made on the snapshot's own day.
- **A Friday expiry's listing runs through the weekend** (the last listed
  day landed mostly on Saturday). An expiry on a Saturday or Sunday is read
  as that Friday. The rule is otherwise unchanged.

## Plumbing, 2026-12-02: FAILS on the data, not the rule

`BTC.OPT` holds only the **monthly and quarterly** options (one root,
`BTC`, with month codes). Of 150 usable Fridays, **3** had an option
expiring 7 days later, and those three were monthly expiries. The weekly
options are separate CME products, listed under their own codes, so the
$2.05 purchase cannot test this plan. No price was compared with any
result, and nothing was scored.

- The data does show 3,000-6,000 monthly options quoted each Friday.
  A monthly version of this rule gives ~35 trades in three years, under
  the 100 the bar needs, so it is not a substitute.
- The micro bitcoin options are the ones a small account would trade
  (CME's product page: Friday weeklies `W1E`-`W4E`, monthly `WM`;
  cmegroup.com/markets/cryptocurrencies/micro-bitcoin-and-micro-ether-options.html).
  `WM.OPT` resolves on Databento with bitcoin-range strikes. Quoting the
  micro Friday weeklies is the next step, and buying them needs the
  user's decision. If bought, this plan is run unchanged on them.

**Quote so far (free, 2026-12-02, cut off at 15 minutes):** over the 152
Fridays' 14:45 UTC minute, `W1E.OPT` $0.17 (124,945 records), `W2E.OPT`
$0.17 (127,698). `W3E`/`W4E` resolve but their per-day quote was refused
on a day the code had nothing listed, and `WM` did not finish. A buy needs
all of `W1E`-`W4E` (and `W5E` where a month has five Fridays) plus `WM`
for the last Friday of each month.

## Amendment, 2026-12-03 (before any price is read): the micro contract

The user approved up to $5 for the micro Friday weeklies (`W1E`-`W5E`)
and micro monthlies (`WM`, which expire on the last Friday). The rule is
unchanged and runs on them. One input changes, because it is a fact about
the contract and not about results: **the fee**. A micro option covers
0.1 bitcoin, so about $3.50 a contract (exchange plus broker, an
estimate) is **$35 per bitcoin per leg**, not the $2.50 assumed for the
5-bitcoin contract. The primary is judged at $35; the $2.50 figure is
printed as a reference row only.

## Plumbing amendment 2, 2026-12-03 (symbols and dates only, before scoring)

Micro plumbing found the right products (roots `W1E`-`W4E`, `WM`; no
`W5E` was ever listed), but almost no option 7 days from expiry: CME hands
an expired instrument id straight to the next contract, so one id's
listing dates run across several expiries. **Expiry is now read from the
symbol**: `W<n>E<month><year>` is the n-th Friday of that month, `WM` and
the futures the last Friday. Weeks whose expiry Friday is a CME holiday
(2024-03-29, 2025-04-18, 2025-07-04, 2026-04-03; the expiry moves to
Thursday) are skipped. The rule is otherwise unchanged.

## Result, 2026-12-03: FAIL

Run on the micro Friday weeklies and monthlies (bought $2.34), fee $35
per bitcoin per leg. Plumbing: 143 Fridays with a weekly expiring 7 days
later, 126 with all four legs quoted; 125 scored (the last expiry,
2026-12-04, had not happened).

| sell 1-sigma / buy 2-sigma weekly condor, held to expiry | trades | per BTC a week | t | won | worst week | on max loss |
|---|---|---|---|---|---|---|
| **rule** | 125 | **-$338.81** | **-2.80** | 68.8% | -$5,510 | -7.0% |
| first half (to 2025-05-16) | 62 | -$203.44 | -1.30 | 72.6% | -$4,800 | -4.0% |
| second half (from 2025-05-23) | 63 | -$472.02 | -2.56 | 65.1% | -$5,510 | -10.3% |

- **It loses in both halves and every year** (2024 -$225, 2025 -$392,
  2026 -$418). Winning seven weeks in ten does not cover the losing ones.
- **There is no premium to sell even before costs.** At mid prices with
  no spread it still loses (-$105.96, t -0.86), and at the full-size fee
  it loses (-$208.81, t -1.73).
- **The bid-ask takes the whole credit.** The four legs' quoted spreads
  are a median 99% of the credit taken in (quartiles 75% / 127%); the
  median credit is $420 per bitcoin on a ~$75,700 forward.
- Reference rows, all negative but one: wings at 3 sigma -$404.86, sold
  at 0.5 sigma -$170.57, sold at 1.5 sigma -$456.45 (t -3.04). The naked
  short straddle made +$88.11 at t 0.28, and its worst week erased 147
  average weeks.

**Stop rule applied:** selling bitcoin options stops. Both venues are
measured: Deribit's variance premium has shrunk to nothing since 2024
(`vrp-plan.md`), and on CME the micro contract's spreads take the whole
credit.
