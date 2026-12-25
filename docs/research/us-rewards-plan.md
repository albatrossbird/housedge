# Resting quotes for Polymarket US's rewards. Plan, fixed before any price

Written 2026-12-25, for the sprint of that day (Queue rank 1). Public
data only, no key, no orders, no money. The reward terms and the first
estimate are in `ideas.md`, "2026-12-25 (scout)"; the same idea on Kalshi
failed (`mm-plan.md`) on markets that ended.

## Question

Polymarket US pays about $39,000 a day to orders resting near the best
price on markets with no start time, filled or not. If we rest 200
contracts at the best bid and 200 at the best ask ($200 a market), do the
rewards outweigh what the fills cost, endings included?

Two parts, because past reward pools are not published:
- **Part A, history (today):** what would the fills have cost? Every
  trade since 2025-10-29 and the best bid and ask by the minute are
  public, for ended markets too.
- **Part B, forward:** what do the rewards really pay, on ordinary days?
  Only started if Part A passes.

## What was read before this plan

- The reward list, and the books of 1,708 paid markets at seven moments
  between 04:40 and 06:30 UTC on 12-25 (a holiday night).
- How many contracts the best 50 markets traded on 12-23, without the
  prices.
- Which markets were listed on 11-24, 12-10 and 12-23, and when they
  end, without the prices.
- File headers. **No trade price, settlement price, quote history or
  outcome has been read.**

Two things those readings showed, said now so they cannot be excuses
later:
- **Our date filter was off.** The listing's end date runs 15 days past
  the date the market asks about (11,061 of 13,153 paid markets with a
  date in their name). "Ends two weeks or more away" therefore let in
  markets decided within days. With the market's own date 362 markets
  pass instead of 380, and the best 50 are the same: $260 and $244 a day
  at the two readings, $255 and $237 with at most two markets an event.
- **The best-paying markets can end on any day.** 31 of the best 50 ask
  who a UFC fighter meets next, by the end of 2027. The answer comes when
  the fight is announced, so stopping two weeks before the date protects
  nothing there. Part A has to price those endings.

The pay itself is steady: the 50 markets picked at 04:52 read $255, $251,
$230, $229 and $228 a day over the next 98 minutes.

## The rule

**Days** run 17:00 to 17:00 New York, as the exchange cuts its files.

**Markets on day D**, from the exchange's market report for D-1:
- its family (the first part of its name) had a daily reward program on
  2026-12-25: 95 families, frozen in the code (`scripts/us-rewards.py`).
  The four crypto price families are left out (a resting quote there is a
  gift to anyone with a price feed);
- the date in its name is 14 days or more after D. No date in the name:
  the report's maturity date less 14 days;
- the report's own maturity date is 14 days or more after D;
- it settled D-1 between 10c and 90c.

**The quote.** In each minute, 200 contracts at the best bid and 200 at
the best ask as they stood at the end of the minute before, if the spread
is 5c or less and the middle is between 10c and 90c. The position never
passes 200 contracts either way, so a side that is full posts nothing.
The side that reduces a position is posted whatever the spread or price.

**Fills**, at our price:
- *front:* any trade in that minute at our price or worse for the taker's
  counterparty fills us, up to its size and ours;
- *back:* only trades strictly through our price;
- *both:* if the other side's best price reaches or passes our resting
  price at the end of the minute, whatever is left fills. Someone would
  have taken a stale quote, and the tape cannot show it because our quote
  was not there.

Makers pay no fee.

**Getting out.** On the first day the market fails a date rule, the
position is closed at the first quoted minute, across the spread, with
the taker fee (0.0695 x p x (1-p) a contract, the API rate). A market
that ends while we hold settles at its final value. A position left when
the price leaves 10-90c waits for its passive exit.

**Profit and loss** of a market-day: cash paid and received plus the
position marked to the report's settlement price that day. What is left
on 12-24 is marked at the last bid (long) or ask (short).

A traded market-day with no minute quotes is not dropped: it is scored as
200 contracts filled on whichever side loses more, at the day's highest
bid or lowest offer, marked to that day's settlement. The count is
printed.

## Part A

**Window:** 2026-10-01 to 2026-12-24 (85 days), halves split after 11-12.
2026-07-01 to 09-30 is scored beside it and does not count: the exchange
was much smaller then.

**Which markets count.** Rewards pick the markets, so the average market
is the wrong one to judge. The bar uses the mix the rule would hold
today: the 50 best-paying markets of the 04:52 reading, at most two an
event, as weights by family: 33 UFC next opponents (`nocufc`), 7 company
figures (`kpic`), 2 each of season rankings, the US birth rate and the
date of baseball's opening day, and 1 each of four others. Each family's
fill cost is its average over its own market-days in the window. A family
with under 100 market-days or under 3 events takes the average of all
markets.

**Reward credited:** half of what was measured, for others joining:
0.5 x $255 / 50 = **$2.55 a market-day**, in proportion to the size
actually posted (a side that is full earns nothing).

**The bar, under BOTH fill counts:**
1. reward plus fills positive, t >= 2: the smaller t of two, drawing
   whole events and drawing whole days with replacement within each
   family (2,000 draws each);
2. positive in both halves;
3. still positive if endings came as often as the upper end of a 95%
   range allows (Poisson, on the number of events that ended while
   quoted; next opponents on their own, the other families together). The
   window may simply have been quiet;
4. the 50 markets together clear **$50 a day on $10,000**.

**Otherwise stop**, and Part B is not started. No other distance, band,
size or family list is tried afterwards. Reported beside the bar, never
instead of it: all markets, each family, each kind (answer on any day,
answer on a set date, a season, a number that moves daily), the worst day
and event.

## Part B, only if Part A passes

- The books of every paid market the rule allows, six times a day, by a
  scheduled job. Files stay private.
- Each day's 50: the best-paying at the first reading after 17:00 New
  York, at most two an event. Fills are replayed from the same public
  files with the same code; pay is the average share over that day's
  readings.
- **Stop after five ordinary weekdays** (from 12-28) if the 50 average
  under $100 a day of measured pay.
- **Judged after 20 days:** at half the measured pay, positive with
  t >= 2 by day and at least $50 a day. A pass is a small live trial put
  to the user, never a profit claim.

## Amendment 1 (2026-12-25, before any fill or profit was computed)

Found while checking the files; nothing about the rule or the bar
changes, only where its prices come from.
- **The report's prices are not usable.** Its offer and trade columns are
  zero on every row, and its settlement price is stale (34c on a bitcoin
  market whose book stood at 1c). So "settled D-1 between 10c and 90c"
  reads: the middle of the best bid and ask standing when D began, from
  the exchange's own price history. Holdings are marked to the middle of
  the day's last quote, and a market that ends pays the outcome the
  exchange records.
- **The exchange's coarse history looks ahead.** A 3-hour or daily point
  carries the start of its window and the price at the end of it (70 of
  70 checked, on bitcoin markets). Each is moved to the moment it could be
  known.
- A traded market-day with no minute quotes is scored at the day's own
  trades: 200 contracts bought at the highest or sold at the lowest,
  whichever loses more against the last.
- A day without a trade can still fill a stale quote if the best prices
  jumped across it. Those days are found from the coarse history and
  replayed by the minute too.
- A market missing from the report for a few days and back again (2,025
  cases, most of them on November 7 and 8) is a hole in the files, not an
  ending.
- Price history starts around 2026-07-10, so the uncounted early window
  does too.
- On a quiet day (no trade, no crossed price) the reward is credited only
  for the hours in which the rule would have had quotes up, by the coarse
  history. The code first credited the whole day.
- A position still held on 12-24 in a market nobody quotes any more takes
  the exchange's outcome, or the worst price if there is none.

Checked and fine: the trade file adds up to the report's volume on every
market of the days compared, and no trade falls outside its day. On 60
markets the rule leaves out, 84% of 4,689 trades printed exactly at the
best bid or ask of the minute before (11% outside, 5% between), so the
minute quotes and the tape agree and the replay looks at the right minute.

## Amendment 2 (2026-12-25, still before any fill or profit)

The window holds 294,000 market-days and 199,000 of them need minute
quotes: over three hours of requests to a public service, mostly for
markets that weigh a tenth of the bar. So the families of the mix are read
in full, except season champions (`aachc`, one of the 50), and every other
family by a random fifth of its events, drawn by a hash of the event's
name (210 of 1,072). "The average of all markets" is taken over drawn
events only. Nothing else changes.

Those families of the mix are also read by the minute on days without a
trade or a crossed price, so nothing the bar rests on hangs on the
three-hour history (a price that jumped and came back between two of its
points would not show). Added at 07:38 UTC on 12-25, before any result.

Also fixed before any result: the replay skipped the day a market ended.
The report stops listing a market once it is over, and the code took that
as "nothing quoted". 30 markets had quotes up when their last day began.
That day is now replayed up to the last quote point, and what is held is
paid at the outcome.

## Result (2026-12-25): FAIL, stopped

Part A failed every line of its bar under both fill counts, by a wide
margin. Part B is not started and nothing is tried in its place.

| | front of the queue | back of the queue |
|---|---|---|
| net a market-day, the mix of 50 | **-$7.00** | **-$6.41** |
| t, by event and by day | -13.5, -11.6 | -12.9, -10.6 |
| to 11-12, from 11-13 | -$7.30, -$7.16 | -$6.54, -$6.74 |
| endings at the upper 95% | -$7.12 | -$6.52 |
| 50 markets, $10,000 in orders | -$350 a day | -$321 a day |

2,543 markets, 64,481 market-days. The reward credited came to $1.56 a
market-day (half of what the books read, for the 61% of the size that was
up on average); it would have to be more than five times that to break
even. None of the 30 largest families made money on its fills: next UFC
opponents -$9.10 a market-day, season winners -$11.12, company figures
-$5.15.

**Endings were not the problem** ($0.12 a market-day for next opponents, 6
events). Ordinary price moves were: about once a day a market's best
prices move clean past a resting quote, by 8.3c on average. On 200
contracts one such move costs more than three days of the full reward.

**Is that loss real?** Looked at after the verdict, to rule out bad data:
- 89% of the loss comes from the best price passing our quote inside one
  minute (54,286 times), 6% from trades on the tape, 4% from minutes in
  which the price history shows an impossible quote (bid at or above the
  ask, 3.6% of minutes).
- In 38% of those moves a trade went through our price in the same
  minute. An hour later 78% of these prices still stood nearer the new
  level, and 86% of the next trades printed nearer it. In nearly all the
  others nothing traded; 64% still stood and 67% of the next trades
  agreed.
- **The verdict rests on stale quotes being taken.** With the replay's two
  "crossed" fills switched off, so that only trades that really happened
  fill us, the mix nets +$0.01 a market-day first in line and +$1.33 last
  in line ($66 a day for the 50, t 10). That case cannot happen in full: a
  new bid at or above our offer trades with it.

So how fast would a program have to be? Quotes here move once a minute; one
that reacts within a second would dodge some of the moves, and no public
history is fine enough to say how many. By these figures it would have to
dodge about 5 of every 6 to break even and 23 of 24 to reach the bar, and
that is last in line; first in line, all of them. Read after the verdict,
so a candidate at most, and too thin a one to join the Queue.

**Not run:** the uncounted early window (July to September). It needed
another 27,000 requests to a public service and could not change the
verdict.

**Lesson.** A 1c spread on a slow market is not calm. The best prices are
small orders, many of them there for the same reward, and after a trade
sweeps them the book is 10c wide. With the Kalshi failure (`mm-plan.md`),
resting quotes for rewards are closed on both exchanges.

## What this cannot show

- How others answer our orders, or the exchange cutting a pool.
- Someone taking a stale quote inside a minute without the best prices
  crossing it. News is where that happens, so the real cost of an ending
  is at least what is counted.
- Whether the pools paid today were paid in October.
