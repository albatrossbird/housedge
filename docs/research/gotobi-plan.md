# Gotobi USD/JPY: plan, fixed before any data is read

Written 2026-12-03 from the scoreboard queue (`ideas.md`, 2026-12-01:
two practitioner posts, +3.54 pips after a 1-pip round trip over
2006-2025, 1,175 trades). The claim: Japanese importers buy dollars before
the 9:55 Tokyo fixing on settlement days ("gotobi": the 5th, 10th, 15th,
20th, 25th and the month's last business day), so USD/JPY rises in the
Tokyo morning on those days. Neither post tested ordinary mornings as a
control; this test does. Seen before writing: only that HistData's free
yearly USD/JPY one-minute files can be downloaded. No price has been read.

## Data (free)

HistData USD/JPY one-minute bid bars, 2006-01-01 to 2026-11-30
(timestamps in EST without daylight saving, i.e. UTC-5 all year). Cached
under `.gotobi-cache/` (gitignored), never committed.

## The rule (one primary cell)

- **Gotobi days:** the 5th, 10th, 15th, 20th, 25th of each month and the
  last weekday of the month. A gotobi date on a Saturday or Sunday moves
  to the Friday before. Japanese public holidays are not modelled (a
  reference row drops the days that fall on fixed-date ones).
- **Trade:** long USD/JPY at 03:00 Tokyo (18:00 UTC the day before) and
  out at 09:55 Tokyo (00:55 UTC), from the close of the one-minute bar
  ending at each time. No trade if either bar is missing (within 5 minutes
  before).
- **Cost:** 1.0 pip round trip (0.01 yen), OANDA US's typical USD/JPY
  spread.
- **Control:** the same window on every other weekday (not gotobi).

## The bar (all four)

1. Mean profit per gotobi trade after costs above zero at **t >= 2**.
2. Gotobi minus control, before costs, at **t >= 2** (Welch). This is the
   point of the test: the window may just drift up on every day.
3. Positive after costs in both halves (2006-2015 / 2016-2026).
4. At least **500** gotobi trades.

## Reference only (never a second chance)

- Cost 1.5 pips; exit at 09:00 Tokyo; the month-end day alone; the
  5/10/15/20/25 days alone; dropping fixed-date Japanese holidays.
- By year, and 2021 onwards alone.
- The control days after costs.

## Stop rule

FAIL: Gotobi stops. PASS: a paper record on OANDA's prices from the next
gotobi day, and the size question (pips a trade against the account).

## What a pass would not show

- That OANDA fills at the bid/ask assumed, at 18:00 UTC (thin liquidity).
- That the flow has not been arbitraged away since the posts.
