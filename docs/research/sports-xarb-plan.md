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

## Result

(to be filled in from the run)
