# Ideas log

The daily strategy scout appends here; research sprints promote from here
into the `scoreboard.md` Queue. Each entry lists the idea, source, venue,
the data it needs, and why it might or might not work. Vendors and posters
whose strategies are researched are not named. No stock-market ideas.

Status: **new** (logged), **queued** (in the scoreboard Queue), **known**
(already covered elsewhere), **tested** (see the scoreboard).

## 2026-11-30

**Venues and products**
- **Kalshi 15-minute and hourly commodity and FX markets** (gold, silver,
  oil, gas, copper, EUR/USD, USD/JPY and more). Settle on Pyth. *Known*:
  measured in `m15.md` (CME's move agrees with settlement 74-99% by
  market; a lead/lag test on CME's per-second data is the open piece).
- **Kalshi 15-minute and hourly Treasury-yield markets** (2Y-30Y), named in
  CFTC filings 2026-10, likely Pyth-settled. None open on 11-30. *New*:
  once listed, price them against Treasury futures (Databento). Might
  work because a new market is quoted against a deep hedge.
  cftc.gov/filings/ptc/ptc10142633195.pdf
- **Polymarket US short-window crypto** (5-minute, 15-minute, hourly; BTC,
  ETH, SOL, XRP; oracle reported as Chainlink). *New in part*: the 15-minute
  BTC market is in `m15.md`; the 5-minute ones and a Kalshi-vs-.us spread
  on the same window are not. Needs both venues' books recorded.
  cryptobriefing.com/polymarket-us-five-minute-crypto-markets
- **Kraken US options** (BTC, ETH, USD-settled, by request for quote),
  launched 2026-07, reported as institutional. *New*: check retail and API
  access before anything else.
  financemagnates.com/cryptocurrency/exchange/kraken-launches-usd-settled-crypto-options-for-institutional-traders

**Research**
- **Political markets priced too close to 50%** (arXiv 2602.19520, revised
  2026-08): on Kalshi and Polymarket, political favourites win more often
  than their price says, across 353M trades, with an out-of-sample split.
  Venue Kalshi. Data free (Kalshi's public trade tape). **Queued** (below).
  Might fail: sports favourites failed here after fees, and long-dated
  political markets tie up money for months.
- **Polymarket leads Kalshi** (SSRN 5331995): Polymarket's price moves and
  large-trade imbalance predict Kalshi's when liquid. *New*. Needs both
  books recorded; the gaps last seconds to minutes and fees cut the
  profit hard. Our matched pairs are a start.
- **Informed Polymarket wallets** (SSRN, 2026-04): a few accounts lead
  price discovery. *New*, low: the on-chain data is for polymarket.com,
  which a US account cannot trade, and side labels from the public feed
  are right only ~59% of the time.
- **Short-term basis reversal in commodity futures** (SSRN 5250499):
  weekly long-short on 22 commodities by last week's front-minus-second
  spread return, Sharpe ~0.95 gross over 1980-2022. *New*. Needs
  daily term-structure data (Databento, cheap at daily resolution). Eight
  full-size legs a week is a lot of margin; micro contracts or spreads
  only.
- **Cross-sectional crypto trend** (JFQA 2025; a 2026 replication
  disputes its robustness, arXiv 2611.01951). *New*: ranking coins against
  each other, long-only for a US account. Free data (Coinbase daily). It
  overlaps the trend rules in the paper record.
- **Pre-FOMC Treasury drift** (draft 2026-06): 10-year yields fall about
  0.8bp in the 24 hours before an FOMC day, only when labour-market
  uncertainty is high. *New*, low: a few ticks an event, eight events a
  year, before costs.

**What other traders publish (checked, never trusted)**
- **Gated short variance on BTC/ETH** (2026-06): sell variance at DVOL only
  when DVOL is above trailing realised. *Known* (`vrp-plan.md`), but it
  carries a caveat worth keeping: by its own numbers, the result falls to
  about zero when realised volatility is measured from intraday ranges
  rather than daily closes. A variance swap settles on closes, so our
  measure is the right one for a swap. A delta-hedged option position
  pays on the path, so the CME plan must judge on intraday realised
  volatility.
- **Polymarket crash reversion** (2026-04): buy a drop of 15%+ below the
  1-hour high, exit at 90% of the pre-crash price or after 12 hours.
  *New*, weak: one month of data, no costs, and the headline figure is
  from a different row of its own table.
- **Polymarket rolling-minimum reversion** (2026-04): long at a 20-day low,
  hold 5 days. *New*, weak: three contracts, best of 12 variants, costs
  0.1%.
- **2-year note momentum** (2026-03): long TU futures when the trailing
  9-12 month return is positive. *Known*: inside the CME futures trend
  test already queued.
