# USD/JPY short after the 09:55 Tokyo fix: plan, fixed before any data is read

Written 2026-12-23 from the top of the scoreboard Queue (`ideas.md`,
2026-12-18, 12-19 and 12-23). The claim: importers' dollar buying pushes
USD/JPY up into the 09:55 fix and the push reverses after it. Four public
backtests say so, with exits at 10:20, 10:25, 11:00 and 15:00 Tokyo; they
disagree on whether ordinary days work too. The exits were picked by
their authors after looking, on 2005-2026 data that covers ours. So this
is a check of a published result, not a discovery, and a pass can only
lead to a forward record.

Seen before writing: our own Gotobi test read USD/JPY at 03:00, 09:00 and
09:55 Tokyo on these files, never after 09:55. The authors' figures are in
`ideas.md`.

## Data (free)

HistData USD/JPY one-minute bid bars, 2006-01-01 to 2026-11-30, the
Gotobi test's files and cache. Only bars from 00:49 to 06:01 UTC are read.
(The files' clock is not what HistData says; see the correction below.)

## The rule (one primary cell)

- **Days:** settlement days exactly as in `gotobi-plan.md` (the 5th, 10th,
  15th, 20th, 25th and the last weekday of the month, weekend dates moved
  to the Friday before).
- **Trade:** short USD/JPY at 09:55 Tokyo (00:55 UTC), back at **10:25**
  Tokyo, each at the close of the bar ending then (or the last bar in the
  5 minutes before; none, no trade).
- **Cost:** 1.0 pip round trip, as in the Gotobi test.
- **Control:** the same trade on every other weekday.

## The bar (all four)

1. Mean after costs above zero on settlement days at **t >= 2**.
2. Settlement minus ordinary days, before costs, above zero at
   **t >= 2** (Welch).
3. Positive after costs in both 2006-2015 and 2016-2026, **and** from 2021
   on (the Gotobi test passed and was already dead in its last years).
4. At least **500** settlement-day trades.

## Reference only (never a second chance)

- Exits 11:00 and 15:00 Tokyo, the other two in the Queue. If one of them
  beats the primary, it needs t >= 2.4 (three exits tried) on points 1 and
  2 even to be called a candidate.
- The control days after costs; 2010-15 alone; by year.
- Entry one minute later (09:56); cost 0.5, 1.5 and 2.0 pips.
- Month-end alone, the 5/10/.../25 alone, no fixed-date Japanese holidays.

## Stop rule

FAIL: the post-fix short stops, and is not retried on other pairs or
exits. PASS: a forward paper record on the same rule from the next
settlement day, scored monthly beside the Gotobi one. No money either way
without the user.

## What a pass would not show

That OANDA's quote is 1 pip wide in the minutes after the fix, or that the
move has not been traded away since the posts.

## Result, 2026-12-23: FAIL, WITHDRAWN the next day

Scored +0.11 pips a trade (t 0.34 on 1,480 settlement days) and closed.
That was wrong: our loader read every summer day an hour early, 08:55 to
09:25 Tokyo instead of 09:55 to 10:25. Nothing in that table should be used.

## Corrected result, 2026-12-24: PASS

**The error.** HistData says its files keep UTC-5 all year. They do not:
the clock moves with summer time, on US dates to 2018 and on European
dates from 2019. We added five hours all year. The rule, the days and the
bar are unchanged; only the clock was fixed (`hours_to_utc` in
`scripts/gotobi.py`), and nothing is scored now unless the files' week
opens at 17:00 New York (`clock_ok`).

**Why the new clock is right**, none of it from this rule's results:

- To 2018 the week opens at 17:00 and ends at 16:59 file time in summer
  and winter alike. From 2019 it is 16:00 and 15:59 in the weeks when the
  US has changed its clocks and Europe has not (29 of 29).
- The US jobs report (08:30 New York) moves the price at 08:30 file time
  in both seasons, and at 07:30 on 5 of 5 report days in those weeks.
- The ECB's 14:15 Frankfurt rate matches the files to about 1 basis point
  where this clock puts it, in every season: 08:15 file time, and 09:15 in
  the weeks to 2018 when only the US had changed. An hour either side
  misses by 5 to 11.

`python3 -I scripts/tokyo-fix.py --score`: 5,404 weekdays priced,
2006-01-03..2026-11-13.

| short from 09:55 Tokyo, 1 pip round trip | trades | pips a trade | t |
|---|---|---|---|
| **settlement days, out 10:25** | 1,495 | **+2.21** | **7.32** |
| 2006-2015 | 713 | +1.49 | 3.91 |
| 2016-2026 | 782 | +2.86 | 6.24 |
| 2021 on | 423 | +3.86 | 5.60 |
| ordinary days, out 10:25 | 3,909 | -0.07 | -0.40 |

Settlement minus ordinary, before costs: **+2.28 pips, t 6.51**. All four
parts of the bar pass. Winter days, which were read correctly all along,
show it on their own: +2.51 pips, t 4.82 on 559.

**What it is worth, as an upper bound:** per $10,000 of USD/JPY traded,
about $1.40 a trade and $99 a year over all years, $174 a year since 2021
(72 trades a year). Worst run of losses 236 pips, about $150 per $10,000.

**Reference:** 57.8% of trades won. At 2 pips cost +1.21 (t 4.01);
entered a minute late +1.33 (t 4.74). Exit 11:00 +1.91 (t 4.44), 15:00
+4.20 (t 4.90, twice the spread of results). 2012, 2014, 2015 and 2018
lost. Without the best and worst 1% of trades, +2.13.

**What is not settled.** These are bid prices with a flat pip charged, at
one of the busiest minutes of the Tokyo day. The rule was published on
data that overlaps ours, so this confirms a published result.

**Lesson.** A public backtest had +0.70 pips on these days for 2010-15. We
got -0.48 on the same source and called the published figure wrong; with
the right clock it is +0.58. When a re-test misses a published figure on
the same data by that much, check the clock against something outside the
data before writing a verdict.

## Real-quote check: plan, fixed 2026-12-24 before any tick file is read

One question: does the rule survive the bid and ask actually quoted in
those two minutes?

- **Data:** HistData's free USD/JPY tick files (bid and ask), 2021-01 to
  2026-11, with the same clock and the same guard. Only quotes near 09:30,
  09:55 and 10:25 Tokyo are kept.
- **Trade:** the primary cell. Sell at the last bid before 09:55:00, buy
  back at the last ask before 10:25:00. No trade if either quote is over
  60 seconds old. Nothing else is charged.
- **Bar (both):** settlement days above zero at **t >= 2**, and settlement
  minus ordinary days above zero at **t >= 2**, both at real quotes.
- **Reference only:** both ends 5 and 60 seconds late; the average spread
  in the minute before 09:30, 09:55 and 10:25; the extra cost that would
  bring the result to zero, to hold against a US broker's spread.
- **FAIL:** the rule moves to the failed list and no record is kept.
  **PASS:** the forward paper record from the next settlement day, scored
  monthly on these files beside the Gotobi one. No money without the user.

This tests the cost, not the move: the days and prices are the same.

## Real-quote result, 2026-12-24: PASS

`python3 -I scripts/tokyo-fix-quotes.py --score`: 71 months of ticks,
1,524 weekdays, 2021-01-04..2026-11-13, every bid within 0.1 pip of the
minute bars. The same days as the minute test; HistData's own files stop
on 11-13.

| sold at the bid 09:55, bought at the ask 10:25 | trades | pips a trade | t | won |
|---|---|---|---|---|
| **settlement days** | 421 | **+4.26** | **6.18** | 63.2% |
| ordinary days | 1,103 | +0.01 | 0.02 | 50.0% |

Settlement minus ordinary: **+4.25 pips, t 5.35**. Every year is up: +1.69,
+6.88, +2.61, +6.12, +5.51, +2.52 for 2021 to 2026 (2023 and 2026 are not
significant alone).

- **The spread is not a problem in these files:** 0.57 pips on average in
  the minute before the fix, the same on ordinary days. That is why this
  beats the flat-pip figure (+3.86).
- **Speed matters.** Both ends 5 seconds late: +3.51 (t 5.14). A minute
  late: +2.32 (t 3.48). Read after the score, for the entry only: the
  price is flat (within 0.2 pips) over the last 10 seconds before 09:55:00
  and falls at once after it, -0.66 at 5 seconds, -1.66 at a minute. So
  being a few seconds early costs nothing and being late costs a lot.
- **In dollars, per $100,000 traded, 72 trades a year:** $30 a trade and
  $2,150 a year at these quotes, $1,627 with another pip of cost, $1,104
  with two. One trade swings about $100 either way; the worst was -$269
  and the worst losing run $714. 51 of 71 months were up.
- **What a US account pays:** OANDA US lists 1.4 pips for USD/JPY on its
  pricing page (read 2026-12-24), 0.8 more than these files. At that,
  about +3.4 pips a trade, if its spread at 09:55 is the listed one.
  Kalshi's USD/JPY perpetual costs about 8 pips a round trip to take
  (1.68bp a side is 5.4 pips, plus a 2-3 pip book), more than the whole
  move. Posting both orders would cost ~0.9 pips; whether they would fill
  is unmeasured.

Still an upper bound: the rule was published on years that overlap these,
and these quotes come from one feed, not from the broker that would fill.

## Forward record: terms, fixed 2026-12-24 before its first day

- **Same rule, days, clock and guard.** First day Friday 2026-12-25 (19:55
  New York on Christmas Eve; no quote, no trade), then 12-31, 2027-01-05,
  01-08, 01-15, 01-20, 01-25, 01-29.
- **Source:** HistData's ticks at their own bid and ask. HistData was last
  updated 2026-11-16, so until it catches up a day is scored on Kalshi's
  public USD/JPY perpetual (`KXUSDJPYPERP`, one-minute candles): the
  middle of bid and ask at 09:55 and 10:25 Tokyo, less 1 pip. HistData's
  figure replaces it. A day HistData covers without a quote at both times
  is no trade: Kalshi's market never closes, so on Christmas it would
  score a trade no currency broker would take. (The terms above already
  said so; the script did not, fixed 2026-12-25 before any counted result
  was read.) HistData had both quotes on 12-25 in 2023 and 2024, and only
  the first in 2025.
- Settlement days from 11-20 to 12-18 are unseen too, but were past when
  this was written: reported apart, never counted.
- **Judged twice.** At 36 trades (about six months): an average at or
  below zero kills it. At 72: t >= 2 confirms it, an average under +1 pip
  kills it, anything between goes on. If the true figure were +4.26 the
  first check would kill it wrongly about 1 time in 28.
- `python3 -I scripts/tokyo-fix-quotes.py --forward`, monthly, beside the
  Gotobi record. Money is the user's decision and needs a broker account.

## Broker-quote check: terms, fixed 2026-12-24 before any OANDA price is read

The last thing to know before money: what the broker itself was quoting at
those moments. OANDA's API serves bid and ask history from 2005 in
5-second candles to any account it opens, a free practice one included
(its developer pages). It needs the user's token, saved as a repository
secret, never in chat.

- **Trade:** sell at the closing bid of the 5-second candle ending 09:55:00
  Tokyo, buy at the closing ask of the one ending 10:25:00 (or the last
  candle in the minute before; none, no trade). Settlement days
  2021-01-01..2026-11-13, the same days as above.
- **Plumbing:** 95% of its bids within 1 pip of HistData's.
- **Bar:** mean above zero at t >= 2 after its own spread, settlement minus
  ordinary days at t >= 2, at least 350 trades.
- **PASS:** the forward record moves to OANDA's quotes, and the choice of a
  small live size goes to the user. **FAIL:** it is not traded there.
- Unknown: whether practice quotes equal live ones. OANDA is asked, or the
  first live fills are compared.

The other route is CME yen futures (one contract is ~$77,000 of dollar/yen,
a tick is ~1.3 pips). Their best bid and ask at one-second steps, every
expiry, 00:54-00:56 UTC on weekdays, was quoted at **$0.45 a year**
(Databento, 2026-12-24, quote only), so both minutes since 2021 would cost
about $5. Not bought; only if the broker check fails or the user prefers
futures.
