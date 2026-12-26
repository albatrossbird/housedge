# Exchange-to-exchange sports arbs: how much is there? (plan, 2026-12-19)

The user asked (2026-12-19) to look again at trading the arbs between the
sports prediction exchanges: small amounts on both legs, depth read first,
many trades a day. This plan answers the first question that decides
whether it is worth building: **how many such arbs appear, how big, and
how long they stay open**. It is a measurement of the opportunity, not a
backtest of fills.

Written and committed before any data is read.

## Data

The site's arb log (`arb_episodes`, migration 0036): every arb the sports
board reported since late November, as episodes, from scans every 2-3
minutes (every 2 since 2026-12-13). Each episode has its legs' venues, the
return when first and last seen (after the venues' taker fees as the
scanner prices them), how many scans it was seen on, and the most stake the
quoted depth allowed (`max_stake`, both legs together). Read-only, with the
service role, through the existing `Arb days` workflow. Only totals are
printed: no game, line or price.

**Exchange-only** means every leg is at Kalshi, Polymarket US, Novig or
ProphetX (`EXCHANGE_VENUES` in `lib/sportsBoard.js`). These are the venues
a bot can trade by API without account limits. Arbs with a sportsbook leg
are left out: sportsbooks limit winning accounts and cannot be automated.

## What is computed (the existing `arbDays` rules, unchanged)

- Episodes over a 10% return are left out (stale legs).
- Only episodes seen on 2+ scans count; a one-scan arb may have gone
  before both orders could be placed.
- Each arb earns the WORSE of its first and last return.
- The stake is capped at the depth the scanner saw (`max_stake`).
- Capital is held from first sight until 4 hours after the game starts.

Reported for exchange-only episodes, over the last 21 days, and split by
venue pair: arbs a day, median return, median minutes open, median
`max_stake`, and daily profit at $50, $100 and $250 per arb. The same
figures for one-scan episodes are reported separately, as the upper bound a
faster scanner could add.

## Bar (decided now)

Worth building the next step if, over full days, exchange-only arbs seen on
2+ scans pay a **median of at least $10 a day at $100 per arb**, and the
**median arb stays open at least 4 minutes**.

The next step is NOT trading. It is a recorder that reads both venues'
books for the paired games every few seconds, so we can count arbs that
open and close between the board's scans and price them at real depth. A
bot follows only if that recorder confirms the size.

**Stop rule:** under $10 a day median at $100 per arb, the exchange-only
arb is too small at our size to justify a bot; record it and stop.

## Known limits

- The board scans every 2 minutes, so any arb that lives under 2 minutes is
  invisible here. That is why one-scan episodes are reported separately.
- `max_stake` is depth at one moment and may overstate later depth.
- The scanner reads Kalshi through its odds feed and re-reads Polymarket US
  and Novig books directly; a stale Kalshi price could fake an arb. Episodes
  seen on 2+ scans are less exposed to this.
- Settlement differences: Novig settles a void at fair value, and the
  venues may grade some edge cases differently. Not measured here.

## Result (2026-12-19): FAIL for games before they start

Run: `Arb days`, 21 days back (log starts 2026-11-28), stakes $50/$100/$250,
every leg at Kalshi, Polymarket (either venue), Novig or ProphetX, Novig legs
first seen before 2026-12-12 re-priced with its pregame fee.

- 2,477 of 59,382 logged episodes were exchange-only; Novig's fee turned
  1,446 of those into losses, leaving 1,031.
- **Seen on 2+ scans: 577 episodes, median return 0.20%, median depth
  $42 for both legs together, median open 14 minutes** (97% open 4+
  minutes).
- By venue pair (2+ scans): Novig + ProphetX 446 (0.20%, $75 of depth);
  Kalshi + ProphetX 76 (0.13%, $10); Kalshi + Novig 49 (0.24%, $25);
  anything with Polymarket US 6; **Kalshi + Polymarket US: one episode in
  three weeks, seen once, $1 of depth.**
- **Median full day at $100 per arb: $2.74** (bar $10); $1.37 at $50,
  $5.86 at $250. One day of eleven reached $39 (12-12: 314 arbs, $83). That
  day is likely overstated: Novig's fee was counted by the scanner from
  partway through 12-12, and arbs earlier that day were not re-priced.
- Since 2026-12-13, when the scanner began re-reading Novig's own book and
  filtering stale copies, exchange-only arbs seen on 2+ scans run 0-5 a
  day.
- One-scan episodes, the upper bound a faster scanner could add: 451 in 16
  days, median 0.36% on $57 of depth. Taking every one would add about $5
  a day.

**Reading.** Time is not the constraint: the exchange-only arbs the board
sees stay open a median 14 minutes, ample for a bot. **Size is.** The
quoted depth is tens of dollars and the edge a fifth of a percent, so a bot
taking every one would have made a few dollars a day, before the arbs that
had already gone by the time it reached them. Kalshi and Polymarket US,
the two venues with the deepest books and full APIs, almost never cross
each other before a game, which fits two exchanges priced off the same
sharp lines. The stop rule applies: record and stop for games before they
start.

**What this does not cover: games in progress.** The board is pregame only,
so in-play gaps between Kalshi and Polymarket US, where speed would
matter, have never been measured. Both venues charge takers about 1.7c a
contract each at 50c (less on Kalshi series with a 0.5 multiplier), so an
in-play cross needs the two prices to sum below about 96.5c, at depth,
before faster bots take it. Measuring it needs a recorder reading both
books for paired live games every second or two: free, and the next step
if the user wants it.

## Player props vs game lines (2026-12-19, same run, split asked by the user)

Same filters, seen on 2+ scans:

| | arbs a day | median return | median depth (both legs) | median open |
|---|---|---|---|---|
| player props | 25.8 | 0.20% | $22 | 17.5 min |
| game lines | 10.3 | 0.19% | $235 | 11 min |

Props are where most exchange-only arbs are (412 of 577; touchdowns,
points, rushing yards, assists and shots lead), almost all at Novig or
ProphetX (Kalshi in 110, Polymarket US in 4). They are more frequent and
last longer, but the depth is smaller: a median prop arb pays about 4c at
the size the books show (0.20% of $22), so all of them together come to
about $1 a day. Game lines have ten times the depth but a third of the
count. Neither changes the result.

Limit: this is what the board's scanner reads. If it misses prop markets
an exchange lists, those arbs are not here.

## Live books: Kalshi vs Polymarket US, during games (plan, 2026-12-19)

The user asked to go further (2026-12-19), "even if it's a dollar a day".
The board cannot answer this: it scans every 2 minutes and only before
games start. Written and committed before any recording exists.

**What is recorded.** Every Kalshi game market listed on both venues
(paired moneylines in `pairs`, .us slugs dated today or yesterday UTC,
`lib/xsport.js`), from the morning of the game through the end:
- Kalshi: every book change and trade from its socket, on Kalshi's clock
  (`scripts/xsport-kalshi-stream.mjs`, `xsport-kalshi/` in the private
  bucket).
- Polymarket US: every whole book and trade from its socket, on the .us
  exchange's clock, riding on the existing .us recorder because the box's
  .us key holds one socket (`scripts/pmus15-stream.mjs` with
  `PMUS_SPORTS=1`, `xsport-us/`).
Re-selected every 10 minutes. Private, like every recording.

**How it is scored** (after 14 days of recording):
- Which .us outcome a book quotes is PROVEN per market against Kalshi's
  book for each team (as `usPolyOffers` does on the site); a market whose
  side cannot be proven is left out, never guessed.
- At every Kalshi book change, pair it with the .us book current at that
  instant on the venues' own timestamps, and walk both directions (team A
  on one venue plus team B on the other) to the most profitable size, with
  each venue's taker fee as charged: Kalshi 0.07 x the series multiplier x
  C x p(1-p) rounded up to the cent per order, .us 0.0695 x C x p(1-p)
  rounded half-even per fill.
- Consecutive crossing samples are one EPISODE, worth its best moment, never
  a sum. Report episodes a day, median life, median and total dollars, by
  sport and before/during the game.
- Then the same episodes with each leg sent at the price seen and filled
  against the book +250ms and +1s later.

**Bar.** Worth a paper bot if the best-moment total is a median of at
least **$1 a day** over full days, AND it is still at least $1 a day when
both legs fill against the book 1 second later. The 1-second figure is the
one that counts: a bot on this box reads books about a second apart.

**Stop rule.** Under $1 a day at +1s: record and stop. Under $1 a day even
at +0ms: the venues do not cross at any speed we could reach.

**Upper bounds, said now.** Both legs at the same instant, as a taker,
with no latency in the +0ms row; .us depth from its whole book; Kalshi
depth from its socket. No settlement-rule check (the user ruled that out
as a concern; moneylines on both venues settle on the official result).

**Not covered here: player props.** Polymarket US lists almost none, and
the prop arbs the board sees are mostly Novig and ProphetX, whose market
data needs keys: Novig's API key comes from an account's settings,
ProphetX's market-data key by request. With those keys the same recorder
shape covers props.

## Venue notes for a four-exchange bot (2026-12-20)

The user wants a live two-leg bot on the trader box across Kalshi,
Polymarket US, Novig and ProphetX, small size, no months of recording
(2026-12-19). The trader session builds it; this section is what research
knows. **From other traders' published notes and vendor docs; unverified
unless marked.** Check each against the venue before relying on it.

**Leg order.** In one vendor's study of crossed prices (NFL and college
football, 2026), the ProphetX offer was gone 30 minutes later 35% of the
time and Novig's 21%, against 3% for Kalshi and 6% for Polymarket. Send
the ProphetX or Novig leg first.

**ProphetX**
- **Fee: two models, set per account, with no way to ask the API which**
  (its fee page, read 2026-12-24). *Commission*: a percentage of net profit
  on the market, charged at settlement; **the fill's `fee` stays 0, so a
  zero there is not a free trade**. *Maker/taker*: charged on each fill,
  more for taking, shown in `fee`. One trader's own fills were on
  commission at 2% of net winnings. Assume 2% of the winning leg's profit
  until a fill shows a fee, a settled win shows the rate, or ProphetX says.
- **Rebuilt on 2027-01-06** (its migration guide, read 2026-12-24): down 2
  AM to 10 AM ET. Prices become probabilities on a ladder of 505 rungs
  (`GET /partner/v4/mm/get_price_ladder`); American odds in orders are
  refused. `fillOrKill` is only another name for `immediateOrCancel` and
  can fill partly. Positions held from before do not net against new ones.
- Self-serve keys: 1 request a second across all endpoints (measured by
  that trader); 10 a second after 500+ sandbox orders and a review.
- Its terms of use reportedly bar building a database of its prices: do
  not record ProphetX on the recorder box before reading them.
- Size an order from `value`, not the legacy `quantity`. The socket sends
  no snapshot on subscribe. `get_order` can 404 for a few seconds after an
  order is accepted. `strike_id` is the tradeable id. Prices are moving from American odds to probabilities.

**Novig** (docs.novig.com read 2026-12-19)
- Key scopes: `trading` places orders, `trading::read` cannot; the
  management key never goes on a box.
- Taker fee 0.03 x P x (1-P) pregame on game lines, 0.06 live; read
  `market.fee.preGame` and `market.fee.live` per market (docs). Dates,
  from Novig's own changelog and fee pages (read 2026-12-24): live was
  0.03 until 2026-10-15, 0.06 since; **pregame was free until 2026-12-01
  00:00 ET, 0.03 since**. The old `charged` field reads `WHEN_LIVE` on
  markets that do charge pregame: never use it. A fill is live while the
  event is `OPEN_INGAME` or `DELAYED`, judged at match time, and every
  `GOLIVE` voids all resting orders. The poster pays nothing, and earns
  back 10% of the taker's fee on live single-game fills and 50% on
  season-long futures, with no sign-up, 2026-12-01 to 2027-11-30; nothing
  on pregame fills (maker credit pages, read 2026-12-25). Season-long
  futures in the big leagues charge takers 0.06 at all times.
- **Novig's v2 API ends 2026-12-31** (every `/nbx/v2` route and v2 RFQ;
  its changelog, 2026-11-19). v3 only from then on.
- Books are bids only: the ask on one outcome is 1 minus the bid on the
  other. Match outcomes by `outcomeId`; they have no fixed order.
- **There is a play-money copy of the exchange** (its environments page,
  read 2026-12-25): `https://api.paper.novig.com`, the same v3 API without
  RFQ, $10,000 of play money, no identity or location check, its own keys.
  Test the Novig leg there first. Production is `https://api.novig.com`.
- **After sending an order** (its orders page, read 2026-12-25): 201 means
  queued, not accepted. A reject can follow on the private stream, and a
  restart on their side can drop the order with no message at all. 503
  `EXCHANGE_UNAVAILABLE`: nothing happened, resend. **504
  `REQUEST_UNCONFIRMED`: it may have gone in**, so look for the `clientId`
  on the private stream before sending again. A replayed POST always places
  a second order (`clientId` is only a label). Resending a cancel is safe.
  No amend: cancel, then place. `tif: "FOK"` fills all of it or nothing.
- **Where it runs from** (its errors page, read 2026-12-25): two separate
  checks. The key holder's phone must have opened the app in a permitted
  state in the last 3 days (`GET /v3/account/geolocation` says when that
  runs out). The server's own address must not be a VPN or in Arizona,
  Michigan or Nevada, reads included; a fixed data-center address elsewhere
  is fine, so the trader box in Ohio should pass. **Stop on any 451:
  retrying one can lock the account (423), and most locks need support.**
  Send a named User-Agent; a library's default can be blocked.
- A trading key can read its own subaccount's balance
  (`GET /v3/account/subaccounts/{keyId}/balance`); this file said it could
  not, from a trader's note.

**Polymarket US**
- API orders pay the 0.0695 coefficient; app and web takers under $10,000
  of 30-day volume pay 0.11 (fee page, read 2026-12-20). The API taker
  rebate ends 12-31. The market's `feeCoefficient` now reads 0.11, the
  app rate: never use it as an API order's fee.
- **Game winners are being re-listed as `aec-<league>-<away>-<home>-
  <date>-v2`**, in 0.1c steps (were 1c on NBA and NHL, 0.25c on NFL).
  Measured 2026-12-23 14:30 UTC on every open Kalshi game that .us lists:
  NBA, tonight's 10 on the old name, all 13 from 12-25 on only as `-v2`;
  NFL, 26 with the old name expired and the `-v2` halted, waiting to open
  (only 12-24 still on the old name; later that day the trader found 27 of
  28 `-v2` winners open); NHL, all 13 on the old name. A
  halted `-v2` reads `closed: true`. Look up both names and use the open
  one.
- Size at the best price is the first level of `/book` and nothing else.
  `/bbo`'s `bidDepth`/`askDepth` count price levels and
  `bidShares`/`askShares` sum the whole book. 40 `/book` reads back to
  back drew no 429, and its best price matched `/bbo` on 40 of 40 sides.
- `price.value` is always the YES price, even when buying NO; the NO
  price does not error, it buys at the wrong price. Without
  `synchronousExecution: true` the response carries no fills. The account
  activity endpoint, not the private stream, is the record of fills.
- Whether .us delays marketable orders in live sports (the global venue
  does, ~3 seconds) is unchecked; a delay removes a live two-leg trade.
- 25 requests a second per address, across endpoints (its rate-limit page,
  read 2026-12-25). When the exchange is slow, an order it has not
  processed within 5 seconds is refused with `Order Processing Max Delay
  Exceeded` (older text: `Global Rate Limit Exceeded`). That is a delay,
  not a rate limit, and the order did not go in. Cancels are never refused
  this way.
- **Look an order up by its id once it leaves the book.**
  `GET /v1/order/{orderId}` (docs, read 2026-12-26) returns `state`,
  `cumQuantity` (contracts filled), `leavesQuantity`, `avgPx` and the fee
  collected, and 404 for an order it does not know. A cancel's reply does
  not say how much had already filled. One public bot booked 443 live
  orders as unfilled for want of this lookup (its own account).

**Kalshi**
- New API keys are Ed25519 by default. Balances sit per exchange shard,
  so an unfunded shard rejects orders.
- Reads go to `https://external-api-read.kalshi.com/trade-api/v2`, private
  ones included; writes stay on `https://external-api.kalshi.com`, which
  will stop taking GETs "in the coming weeks" (docs, read 2026-12-26). On a
  429 back off on the read host; do not retry on the trading host.

**Nobody has published fills from a two-leg bot across these four.** The
bot's own log (every opportunity, order, fill, fee and one-sided close)
is the first measurement.

- **Settlement terms: see the next section** (a public check logged
  2026-12-21 said Polymarket US waits two weeks on a postponed game; that
  line is in its general player and stat terms, and every NBA and NFL market
  read says 48 hours instead).

## How each exchange settles a postponed game and an absent player (2026-12-23)

The trader asked. Read at source: market texts on Polymarket US (1,316
markets on DEN-LAL and HOU-PHI) and Kalshi, contract filings at the CFTC for
Novig (Ludlow Exchange) and ProphetX, ProphetX's rulebook v5.0 and its
designation notice of 2026-12-14, Novig's API docs. NBA and NFL, regular
season.

| | Not played in time | Starts, never finishes | Player never plays | Plays first half only |
|---|---|---|---|---|
| **Polymarket US**, `astatc-` props and game lines | over 48 hours: last fair price | same | last fair price | the player's stats |
| **Polymarket US**, names starting `stcnbap-`, `stcnflp-` or `stcnflpr-` | same | same | last fair price | **pregame fair price**, unless the number was already reached |
| **Kalshi**, ordinary | over 48 hours: fair price | last fair price, unless 48 (NBA) or 55 (NFL) minutes were played or the league calls it final | fair price (NFL: the price before kickoff) | the player's stats |
| **Kalshi**, series ending `PROT` | same | same | fair price | **pregame fair price**, unless the number was already reached |
| **Novig**, ordinary | NBA over 48 hours, **NFL not in its Thursday-Wednesday week**: fair value | fair value unless it resumes within 48 hours | fair value | the player's stats |
| **Novig**, type ending `_PROTECTED` | same | same | fair value | **pregame fair value**, unless the number was already reached |
| **ProphetX** game lines first listed from 2026-12-16 | "fair market value", no time limit stated | same | n/a | n/a |
| **ProphetX** player props, and older game lines | stays open, no limit stated | NFL under 55 minutes and not finished in its week: **stake returned** | **stake returned** | the player's stats |

- Every Novig "void" pays its fair value (a 30-minute average of outside
  prices and its own midpoint), not the stake.
- **Novig may follow a postponed game to its new date instead**, in both
  leagues: its void rule does not apply where "the Exchange has updated
  <date> to a new scheduled calendar day" (NBA) or "has formally rescheduled
  <game> and updated <date>" (NFL). Then that leg stays open after the
  Kalshi or Polymarket US leg has paid its fair price.
- ProphetX props: "If it is postponed, suspended, or rescheduled, the
  Expiration Date and Time will be adjusted accordingly", with no limit.
- ProphetX's notice covers NFL, NBA, WNBA, NHL, MLB, college football and
  basketball, and soccer: moneylines, spreads, totals, team totals, halves,
  quarters. No player prop type is on the list.
- **Ties and exact lines.** NFL tie: 50c at Polymarket US, Kalshi, Novig and
  new ProphetX lines; older ProphetX lines return the stake. Exactly on a
  whole-number line: Novig fair value, new ProphetX lines 50c.
- Playoffs: Novig's window is 45 days.

**What it means for an arb, both legs ordinary.** Two exchanges that both
pay a fair price roughly cancel: about $1 in, a few cents either way. Two
cases do not cancel:
- **One side returns the stake** (ProphetX props and older game lines): the
  result is however far the other side's price moved since entry. Small
  when a player is ruled out before the game; large if a game is stopped
  midway with one side far ahead.
- **One side stays open** (Novig all NFL week, ProphetX with no stated
  limit) after the other has settled: what is left is a one-sided position
  to sell.

**The real trap is pairing a protected prop with an ordinary one.** If the
player leaves before halftime short of the number, the ordinary market
settles on the stats and the protected one pays its pregame price:
- ordinary Over + protected Under pays 0 + about 50c, against ~97c paid;
- ordinary Under + protected Over pays $1 + about 50c, and about $1 in
  every other case. That direction is a real arb with a bonus.
Kalshi's protected series are live next to the ordinary ones
(`KXNBAPTSPROT` beside `KXNBAPTS`; 15 such series open today). Novig's docs say
`_PROTECTED` types are in its test system with no production date set.
Polymarket US offers protection as a parlay leg on Yes sides: 240 of 712
markets on one NBA game carry `protectedMarketAvailable: true`, which says a
twin exists, not that the market itself is protected. The twins
(`stcnbap-den-lal-...` for `astatc-nba-den-lal-...`) answer on `/book` with
an empty book and are not in the event's list. Its protected rule is read
from the withdrawn NFL filing of 2026-12-02 and its site's text.
ProphetX has no protected filing. So: match ordinary with ordinary only.

Sources: cftc.gov/filings `ptc10232635939` (Novig NBA prop),
`ptc10132632890` (Novig NFL prop), `ptc10292637921` (Novig NFL protected),
`ptc09292630399` (Novig NBA winner), `ptc07232611458` (Novig NFL winner),
`rules08042613795`, `ptc0710269365`, `ptc0710269372`, `ptc07142610188`
(ProphetX), `ptc12092667238`, `ptc12092667223`, `ptc12022661552` (Polymarket
US, exchange code QCEX); Kalshi contract terms BASKETBALLGAMEWIN, FOOTBALLGAMEWIN,
BASKETBALLSPREADS, FOOTBALLSPREAD, NBAPLAYERSTAT, NBAPLAYERSTATCOVERED,
FOOTBALLENTITYSTAT.

## When an exchange can undo a trade (2026-12-26)

Read by us in the four rulebooks as filed with the CFTC. Each works out a
fair price for the moment of the trade and sets a range around it. A trade
inside the range stands. Outside it the exchange may cancel or re-price,
and none of them has to.

| | Trades that stand | Asking for a review | Rule |
|---|---|---|---|
| **Kalshi** | within 20c of fair | within 15 minutes, $10,000 up front; whoever caused a cancelled trade pays $3,000 | 5.11, since 2025-08-22 |
| **Polymarket US** | within 20c | within 15 minutes, $5,000 | 5.7, since 2026-09-30 |
| **Novig** | within 50c ("generally be no cancellation"), except in extraordinary circumstances | within 15 minutes | 5.8, filed 2026-11-24 |
| **ProphetX** | within 40% **of the fair price** (was 15%) | may accept later requests | 4.6, since 2026-10-23 |

- A trader's own mistake is not a ground at Kalshi or Polymarket US. A
  decision is final at Kalshi, Polymarket US and Novig.
- **ProphetX's range shrinks with the price**: a contract fairly worth 50c
  is safe from 30c to 70c, one worth 10c only from 6c to 14c. It no longer
  cancels a trade merely because the event was already decided.
- **For the bot:** an ordinary arb leg, a few cents from fair, sits inside
  every range. Skip a leg that is further from the other exchanges'
  middle price than its own exchange allows. In practice that is a cheap
  leg on ProphetX, or a stale quote after a score.

Sources: cftc.gov/filings/orgrules `rules08212529129` (Kalshi),
`rules09162626609` (Polymarket US), `rules11242658173` (Novig),
`rules10082632763` (ProphetX).

## In-play rules for the bot (2026-12-20, the trader asked)

**The board log has no in-play arbs.** Checked 2026-12-20: of 2,506
exchange-only episodes with a start time, none was first seen after the
start and none was last seen after it. The scanner stops at the start, so
this research has NO measurement of live gaps, their life or their depth.

What others report (unverified, mostly the global Polymarket): live gaps
close in seconds (median ~9s, 96% within 30s in one log; ~4s median with
24% lasting 10s+ in another; on Polymarket US, 2 of 12,481 rows, gone
within 25s); Kalshi leads on ~80% of large in-game moves by ~7s; one
analyst puts in-game depth 76% below pregame.

So the in-play numbers sent to the trader are judgment, not findings, and
the bot's log is the measurement: both legs at once as immediate-or-cancel
(no thin-leg-first wait), an unmatched fill closed at once with a
1-second limit, one-sided for at most 3 seconds, a 1c minimum edge after
live fees, books from sockets under 500ms old, no trade while either
market is paused or within 5 seconds of a 3c+ move on either book, and a
smaller cap with its own loss stop. Review in-play separately after 50
completed arbs.
