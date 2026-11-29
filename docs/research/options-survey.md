# Options and other derivatives: what a US account can automate, and what to test

Written 2026-11-29, at the user's request. The no-stock-market rule applies:
no equity options, no index options, no options on stock ETFs (a bitcoin
ETF's options trade on a stock exchange, so they are out too).

## What can be traded by API (checked 2026-11-29)

| product | venue | US retail? | automatable? |
|---|---|---|---|
| bitcoin and ether options (full and micro), daily to quarterly expiries | CME, through a futures broker | yes | yes, through a futures broker's API; fees per contract |
| options on gold, crude, natural gas, Treasuries, FX futures | CME, through a futures broker | yes | same |
| bitcoin and ether options, the deepest book (daily expiries, ~950 live BTC options) | Deribit (owned by Coinbase) | **no**: non-US only; US institutions only through Coinbase Prime | no for us |
| bitcoin options on Coinbase for US retail | Coinbase | **announced as "soon"**, no date | not yet |
| bitcoin above/below at a fixed hour (a digital option) | Kalshi `KXBTCD`, hourly | yes | yes, and already automated by the trader |
| bitcoin price ranges at a fixed hour (a digital spread) | Kalshi `KXBTC`, hourly | yes | same |

**Kalshi's hourly bitcoin markets are options.** "Bitcoin $68,000 or above
at 5pm" pays $1 if true: a digital call. It is the same bet as a tight
call spread on Deribit or CME. That gives us an options strategy on a
venue we can already trade.

**Deribit's data is free even though we cannot trade there.** Checked
2026-11-29: its public API serves its 30-day implied-volatility index
(DVOL) daily since 2021, every live option, and the full history of
option trades with each trade's implied volatility and the index price at
that moment. That is enough to price every Kalshi bitcoin digital as the
options market sees it.

## Tests, in order

1. **The bitcoin variance premium** (`vrp-plan.md`): does implied
   volatility run above the volatility that follows, after the crashes?
   Free data. It is a gate, not a trade. If it fails, selling bitcoin
   options stops before any data is bought.
2. **Kalshi's bitcoin digitals against the options market.** Deribit's
   daily options expire at 08:00 UTC. Kalshi's `KXBTCD` market closing at
   08:00 UTC asks the same question at the same moment. Price each Kalshi
   strike from Deribit's implied volatility at that strike (the smile,
   not one number) and test buying the Kalshi side that the options
   market says is cheap by more than the fee. Free data on both sides
   (Kalshi's public trade tape, Deribit's trade history). Settlement
   differs slightly: BRTI's 60-second average against Deribit's 30-minute
   average, measured before scoring.
3. **Selling bitcoin options on CME**, only if test 1 passes. Defined risk
   only (a short strangle with bought wings, an iron condor), weekly
   expiries, micro size. Needs CME options data from Databento: a `dry`
   quote first, capped spend.
4. **Kalshi's Fed markets against CME fed funds futures.** Both price the
   next rate decision. Needs fed funds futures prices (Databento, cheap at
   daily resolution).

## Other derivatives

- **CME futures trend** (metals, energy, rates, FX futures; no index
  futures) is already in the queue. Daily futures prices from Databento
  cost little.
- **Kalshi perps against spot**: already in the queue. It needs a keyed
  recorder.
- **Coinbase's US perps**: the funding-carry idea failed on Kalshi's perps
  (1.21% a year on capital). The funding is set by the big venues, so
  there is no reason to expect better here.
- **Kalshi's commodity and FX hourly markets** (gold, oil, EUR/USD at a
  fixed hour) are digital options too. Test 2's method carries over if
  it works, priced from CME options.

## Sources

- Coinbase options for non-US users, US retail "soon":
  cryptobriefing.com/coinbase-launches-crypto-options-non-us-users,
  crypto.news/coinbase-crypto-options-non-us-traders,
  crowdfundinsider.com/2026/10/316286-coinbase-rebuilds-pro-on-deribit-enabled-options-infrastructure
- CME micro bitcoin options, weekly expiries:
  cmegroup.com/markets/cryptocurrencies/micro-bitcoin-and-micro-ether-options.html
- Deribit public API, read directly on 2026-11-29.
