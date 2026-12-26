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
  Venue Kalshi. Data free (Kalshi's public trade tape). **Tested** 2026-12-01: FAIL, favourites overpriced on Kalshi (`political-favourites-plan.md`).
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

## 2026-12-01

**Venues and products** (each confirmed live on the public API, 2026-12-01)
- **Kalshi weekly and monthly power prices** (ERCOT, PJM, MISO hubs, e.g.
  `KXPJMWESTW`, `KXERCOTNORTHW`), since late October. *New*. The grid
  operators publish hourly prices during the week, so much of the weekly
  average is known before the close. Free data (ERCOT, PJM). Thin:
  $650-970 open per series. Only ~5 weeks of history so far; revisit
  once there are 20+ settled weeks.
- **Kalshi ERCOT daily peak demand** (`KXTXERCOTPEAKD`), 93 settled
  events since August. *New*. ERCOT publishes its own load forecasts
  free; compare forecast-implied odds with the price. Needs ERCOT's
  archived forecasts (free, to be checked).
- **Kalshi weekly diesel price** (`KXDIESELW`, settles on AAA), since
  August, 1c spreads, ~2,000 contracts at the touch. *New*. Pump prices
  follow wholesale diesel with a 1-2 week lag; wholesale is free
  (FRED NY Harbor ULSD). Only ~15 settled weeks; small sample.
- **Gemini Predictions crypto binaries** (5-minute to daily, BTC, ETH,
  SOL, XRP, HYPE, ZEC; settle on a Lukka index). *New*. The same hours
  as Kalshi on a different index, with thin books. Needs both books
  recorded; check US retail API access first.
- **To watch:** Coinbase Derivatives prediction contracts (firms and
  brokers only so far); a Robinhood-affiliated exchange's daily and
  weekly BTC contracts (app only, no API found).

**Research**
- **Treasury futures into note auctions** (NY Fed staff report 1188,
  revised 2026-10): yields rise 0.7-1.2bp in the hours before an auction
  and reverse after, over 33 years. *New*. ~$45-80 gross per ZN contract
  against ~$20 cost; a description, not a backtest. Needs intraday
  Treasury futures (Databento, cheap at 1-minute bars for a few hours a
  month).
- **Treasury futures month-end long** (practitioner post): buy ZF at the
  settlement on the last 3 trading days of the month; +10.8bp a month,
  t 4.6, net of a tick. *New*. Windows chosen on the same data, no
  holdout. Daily settlements are cheap on Databento. Pairs with the
  auction idea above (the post finds its auction trade is mostly this).
  Tested 2026-12-24 on the 10-year: FAIL by 0.03 of t; the 5-year row,
  read after the score, was better (`month-end-plan.md`).
- **ENSO signals for soft commodities** (SSRN 6789516, single author):
  monthly ridge regression on NOAA ENSO data for cocoa, coffee, sugar,
  cotton; walk-forward Sharpe 1.05 after costs. *New*, low for us: one
  contract is $50-150k notional.
- **Multi-outcome sums on Polymarket** (arXiv 2508.03474): YES prices of
  an exclusive set summing away from $1. *Known*: the same shape as the
  queued "bracket sums on slow Kalshi markets"; add Polymarket US to
  that test.
- **Delta-hedged commodity options, machine-learned** (J. Futures
  Markets 2025-10). *New*, low: paid data, spreads likely above the
  paper's costs.
- **Maker orders on favourites in Kalshi economic-data markets** (SSRN
  5502658): makers earn, takers lose, not significant and shrinking.
  *New*, low.

**What other traders publish (checked, never trusted)**
- **Gotobi USD/JPY** (two posts): long USD/JPY from 03:00 to 09:55 Tokyo
  time on the 5th/10th/15th/20th/25th and month-end business days;
  +3.54 pips after a 1-pip round trip over 2006-2025, 1,175 trades.
  **Queued** (below): free 1-minute FX data, a long history, tradeable
  through OANDA US. Red flag: neither post tested ordinary mornings as a
  control, so the test must.
- **Short before large token unlocks** (GitHub study): short 7 days into
  a cliff unlock of 10%+ of circulating supply, BTC-hedged; +6.3% a
  trade, t 4.0 on 86. *New*, blocked: it trades on a venue US accounts
  cannot use, and most of the tokens have no US perp. 2026 alone is
  indistinguishable from zero.
- **Perp-spot premium threshold** (arXiv 2212.06888, revised 2026-09):
  short the perp, buy spot when the premium beats costs. *New*, low: its
  returns fall every year and it sits next to the failed funding carry.
  Fits the queued "perp against spot gaps".
- **Kalshi core CPI against the Cleveland Fed nowcast** (open-source
  bot): trade when the nowcast with a hand-set sigma disagrees with the
  price by 5c+. *New*. No results published. Testable free (nowcast
  archive, Kalshi tape), but ~12 releases a year.
- **Passed over by the scout:** fading YES on Kalshi earnings-mention
  markets (lost forward), Polymarket calibration and copy trading (lost).

## 2026-12-02

**Venues and products** (new Kalshi series found as recurring series with
nothing in the historical tier, whose cutoff is 2026-10-02)
- **Kalshi TGA closing balance** (`KXTGAW`, since 2026-10-06; 88 settled,
  ~107k contracts). *New*. The Treasury's cash balance moves mostly on
  known flows (auction settlements, coupons, tax dates), so a few-days-out
  forecast from the Daily Treasury Statement should be tight. All free
  (fiscaldata.treasury.gov, TreasuryDirect schedule, Kalshi). Small sample
  so far.
- **Kalshi daily TSA screenings** (`KXTSAD`, since 2026-10-09; 804 settled,
  ~198k contracts). *New*. Strongly seasonal (same weekday last year,
  holidays); free TSA daily counts. Only ~55 days of history, one holiday
  season.
- **Kalshi daily state gas-price change** (`KXAAAGASCD<ST>`, all 50 states,
  since 2026-11-10). *New*, low: AAA state averages lag wholesale gasoline
  by days, but books are thin and past AAA days must be recorded by us.
  Sibling of the queued-for-later `KXDIESELW`.
- **Kalshi Zillow city home values** (`KX<city>HOME`, ~20 cities, since
  2026-11-09). *New*, low: Zillow's index is smoothed, so momentum should
  forecast it, but one settlement per city a month.
- **Polymarket US daily commodity Up/Down** (WTI, natural gas, gold,
  silver; first events 2026-11-30). *New*. Settles on a Chainlink
  front-month price that rolls contract month without adjustment (product
  terms CPNGF), so a roll day's outcome is largely the known calendar
  spread. Needs Chainlink history at past rolls (free) and our own record
  of the .us book. polymarketexchange.com/files/product-terms/CPNGF.pdf
- Also new, weaker: Dutch TTF gas (`KXTTFD/W/MON`, Pyth), daily city rain
  and weekly wind (near-zero volume), more power hubs, daily USD/CNY,
  USD/SGD, USD/MYR (zero volume). No new CME, Coinbase or Kraken product
  for US retail in Oct-Nov.

**Research**
- **Kalshi CPI ladders price the tails too thin** (Int. Rev. Econ. & Fin.
  110, 2026, 105577): the print fell inside the ladder's 10-90 band 67% of
  the time, not 80%; ladder width predicts surprise size. *New*: buy the
  outer buckets, or only when the ladder is narrow. Free (Kalshi, BLS). N
  ~45, the effect is mostly 2022-23, and our tests found Kalshi long shots
  priced rich, the opposite direction.
- **Quarter-hour order imbalance in crypto perps** (arXiv 2607.09426): the
  net signed volume in the first 10 seconds after each quarter-hour
  predicts 4-12h returns on 4 of 6 Binance perps (in sample only); the
  10-second effect itself is ~0.5bp, below fees. *New*, low: no net
  backtest, Binance flow, would need to hold on Coinbase.
- **ETH overnight long, daytime reversal** (J. Risk Fin. Mgmt 19(9) 692,
  2026): long 17:00-05:00 UTC, fade the prior daytime return by day.
  *New*, low: the authors' own multiple-testing check does not reject,
  BTC lost out of sample, and costs assumed 0-2bp.
- **Capital lock-up discount on near-certain contracts** (arXiv
  2605.31431): 96c+ sides on Polymarket yield 3-7% a year, less on Kalshi.
  *Known in effect*: our political 90-97c reference band lost (-1.53c,
  t -3.85) and the confirmed-weather test failed; the excess over T-bills
  is likely near zero.
- **Gold returns come outside pit hours**: a bank practitioner (FIA,
  2026-02) says COMEX gold made ~+61% in 2025 held only outside 08:20-13:30
  ET and lost ~7% inside; a forum post finds 18:00-03:00 NY long, Mon-Thu,
  +2.74bp a trade at t 2.86 over 2011-2026, picked from ~49,000 variants,
  nothing in its first half. *New*, low: one bull market, heavy search.
  Testable on micro gold with cheap Databento hourly bars (paid, small).
  fia.org/marketvoice/articles/retail-focused-precious-metals-derivatives-trading-surges-outpacing
- **Kalshi Fed markets vs fed funds futures**: *known* (Queue). New
  evidence: a Fed staff paper (FEDS 2026-010) finds Kalshi's median exact
  the day before each meeting, and gaps of ~20c weeks out that close by
  decision day. federalreserve.gov/econres/feds/files/2026010pap.pdf

**What other traders publish (checked, never trusted)**
- **Kalshi daily highs against a weather-model ensemble** (an open-source
  bot; a vendor backtest): bracket probability = share of 31 GFS members
  in it; buy when it beats the price by 8+ points at 70c or less. *New*.
  The bot only simulates and ignores fees; the vendor's 500-variant
  backtest on one city had a median -41.6%. Testable free (Open-Meteo
  forecast archives, NWS climate reports, Kalshi candles), and our
  recorders already hold the weather markets. **Queued** (below).
- **G10 FX value** (an independent research write-up): long cheap / short
  dear on BIS real exchange rates, monthly; Sharpe 0.46 over 1971-2026.
  *New*, low: REER is revised and published late, few independent bets,
  and our FX carry and trend both failed.
- **Passed over by the scout:** fading the prior 15-minute candle on
  Binance pairs (arXiv 2608.21888: ~1.3bp gross against 5bp costs, the
  authors say so); Polymarket 5-minute settlement sniping (settlement moved
  to a 60-second average); the Polymarket crypto favourite-longshot bias
  (family closed here).

## 2026-12-03 (from the user)

- **Pairs trading on non-stock pairs**: AUD/NZD, USD/CAD against oil,
  ETH/BTC, SOL/ETH, gold/silver, Brent/WTI. **Queued** (FX and crypto
  first, free data).
- **Buy a 15-minute market near 50c, sell at +x, repeat**: **queued**.
  On a fair price this is a coin flip that wins small often and loses
  big rarely; the expected result is minus the round-trip fee and spread.
  It only works if the 15-minute books drift or overreact.

**Other ways to earn online (not trading; for the site and business, not
this pipeline)**
- **Sportsbook affiliate deals** for the sports board: US books
  reportedly pay $100-600 per first-time depositor, or 20-40% revenue
  share (affiliate-industry sources, unverified).
- **Kalshi pays interest** on cash and open positions (3.50% APY at a
  $250+ monthly average, per its help pages, variable). Idle trading cash
  on Kalshi earns roughly what a T-bill does.
- **Prediction-market data resale**: several resellers sell Kalshi and
  Polymarket data by the record; the venues' resale terms are unchecked.
- **Referral programs**: Kalshi and Polymarket US pay users per referred
  friend (capped, terms vary; CFTC filings are the reliable source).
- Sportsbook sign-up bonuses: real but one-time per book and state, and
  books limit winning accounts.

## 2026-12-03 (scout)

**Venues and products**
- **Kalshi foreign inflation prints** (`KXEAHICPYOY`, `KXJPNCPIYOY`,
  `KXUKINFYOY`, `KXCANCPIYOY`, `KXMXCPIYOY`, `KXAUCPIYOY`; first markets
  2026-11-20..27). *New*. Thin books (1-10c spreads). Lead indicators
  publish first: Germany/France/Italy/Spain flashes 1-2 days before the
  euro-area flash it settles on, Tokyo CPI ~3 weeks before Japan's. Free
  (statistics offices, Kalshi). Only a few prints so far.
- **Kalshi strongest earthquake this month** (`KXBIGGESTQUAKEMONTH`, since
  2026-11-10, settles on USGS). *New*. Priceable from the long-run rate of
  large quakes (~15 M7+ a year) plus the month to date; December's books
  are wide. Free USGS catalogue. One settlement a month.
- **Kalshi monthly city rainfall** (`KXRAIN<city>M`, ~20 cities, since
  2026-10-26; Phoenix 113k contracts). *New*. Month-to-date rain plus
  climatology and extended outlooks. Settles on The Weather Company, not
  the NWS report: a source difference to measure.
- **Polymarket US shipping chokepoint traffic** (Hormuz, Suez, Panama and
  others, weekly and monthly, settles on IMF PortWatch, which publishes
  late). *New*, low: live ship-tracking would nowcast it but is paid.
- **Polymarket US crypto price ladders and touch markets** (BTC, ETH, SOL,
  XRP on BRTI; weekly/monthly touch, daily/weekly/hourly strikes). *New
  in part*: the same idea as our failed Kalshi-vs-options test, but touch
  markets add barrier maths. .us keeps no price history, so it needs our
  own recording.

**Research**
- **Sell weather favourites late** (arXiv 2610.13593): in daily-high
  markets, buy NO on buckets at 75-95c 1-12 hours before the peak;
  favourites ~10 points overpriced at 6 hours out (Polymarket, one month
  out of sample). *New*, consistent with our own finding that Kalshi
  political favourites are overpriced. Free: Kalshi weather candles and
  NWS highs, years of them. Other 2026 work finds Kalshi temperature
  markets well calibrated. **Queued** (below).
- **Kalshi single-name markets overbet YES** (Stanford/NBER 2026, 41.6M
  trades): makers earn more in single-name markets outside economics.
  *Known in effect*: maker tests failed here (`mm-plan.md`,
  `maker-plan.md`); insider risk is the paper's own subject.
- **Sell 8+ leg Kalshi parlays** (arXiv 2607.14430): parlays trade at
  1.07x (8 legs) to 1.31x (11 legs) the product of their legs. *New*, low:
  a sliver of a cent on a ~97c stake, before fees.
- **Spot bitcoin ETF flows predict next-day BTC** (SSRN 6592830, 7545019):
  *new*, low: flows mostly follow returns, and final figures arrive late.
- **Prediction markets vs options on BTC thresholds** (arXiv 2606.19517):
  *known*: our Kalshi `KXBTCD` vs Deribit test failed (+4.36c, t 1.51).
- Commodity seasonality (arXiv 2609.12227) and FX momentum/carry on majors
  (SSRN 6871118): both null after costs, consistent with our FX results.

**What other traders publish (checked, never trusted)**
- **Kalshi makers on contracts at 50c+** (a replication of a UCD working
  paper, 377M fills): +2.1-2.4% gross. *Known in effect*: assumes the
  fills happened; our maker tests failed on adverse selection.
- **Kalshi Fed markets hedged with fed funds futures** (a data vendor's
  write-up, two meetings): *known* (Queue); needs paid intraday ZQ.
- **Crypto perp pairs** (an open-source draft): walk-forward 6.2% a year,
  Sharpe 0.54, p 0.31, drawdown -36%. Folded into the queued pairs test as
  a warning: survivorship and tuning on the same windows.
- **Commodity skew + carry, 4 long / 4 short** (a research blog): Sharpe
  0.94 out of sample claimed, 8 positions, paid data. *New*, low.
- **FX carry blended with 12-month trend** (an open-source backtester):
  *known in parts* (both failed here alone); no out-of-sample split.

**Ways to earn (not trading)**
- **Prediction-market referral agreements (best today).** Polymarket US
  runs a CFTC-filed referral program for approved partners, paid monthly
  per referred user who deposits and trades (amounts redacted in the
  filing; cftc.gov/filings/orgrules/rules08242621074.pdf). Kalshi pays
  30% of a referred user's net perps fees (capped $1,000 a user, FCM users
  only) and is hiring an affiliate partnerships manager. No state gambling
  licence (CFTC-regulated venues); the CFTC's 2026 marketing notice bars
  "risk-free" or easy-profit claims, and counsel should confirm per-referral
  pay does not need introducing-broker registration. Build: tracked links
  on the Kalshi and .us legs the site already shows.
- **Sportsbook affiliate CPA** ($100-300 per first depositor at the large
  books, reported): CPA keeps most states on the cheap tier (NJ vendor
  registration filed by the operator at no fee; PA ~$3,000; MI reported
  $200; OH none; IL bans revenue share). Start with no-licence states and
  NJ. Sources: vantegris.com/blog/us-affiliate-licence-state-by-state,
  bettingusa.com/affiliate.
- **Kalshi builder codes: not usable.** They run through a Solana partner
  that requires geoblocking US users. Polymarket's builder fees are for
  polymarket.com only.
- **Data licensing: not as resale.** Kalshi's Developer Agreement (v1.1)
  limits API use to a member's own trading and bars sharing API data with
  third parties without written authorization; Polymarket US's
  Participant Agreement says its data may not be redistributed. **The same
  Kalshi clause may cover MarketSlap showing Kalshi prices publicly**:
  worth counsel's read, or written authorization from Kalshi while
  pitching a referral deal.
- Newsletter sponsorship: $50-250 a placement under 5,000 subscribers; X
  now bars paid gambling promotion. Slow; best as a channel for the above.
- Venue liquidity programs (Kalshi ~$811k in live incentives; Polymarket
  US market-maker rebates): trading in disguise, and our quoting test
  lost on fills.

## 2026-12-04 (scout)

**Venues and products**
- **Kalshi price-at-a-macro-release ladders** (`KXBTCEVENT`, `KXETHEVENT`,
  `KXSOLEVENT`, `KXHYPEEVENT`, `KXGOLDEVENT`, `KXSILVEREVENT`,
  `KXCOPPEREVENT`; since 2026-11-10): ~17 strikes settling at the minute
  of a scheduled release. *New*. Thin, wide books (0.02 / 0.83 seen);
  priceable from options-implied volatility plus a release jump. Free
  inputs (Deribit, Coinbase, Pyth history); little history yet.
- **Holiday snow on two venues** (Kalshi `KXSNOWCHRISTMAS`, `KXSNOWNYE`, 23
  cities, ~32k contracts; Polymarket US `snow-christmas-2026-12-25`,
  `snow-newyearseve-2026-12-31`, 10 cities). *New*. Overlapping cities
  across venues, and NOAA's snowfall probabilities are free. Check that
  "trace" means the same thing in both rule books first.
- **Kalshi seasonal snow and rain day counts** (`KXSNOWDAYS` to
  2027-04-01, `KXPRECIPDAYSWEEKDAYS`, `KXPRECIPNIGHTSWEEKENDS`; linear
  payouts). *New*. Fair value is mostly climatology (GHCN-Daily, free) plus
  the CPC outlook, marked to the count as it builds. One season per test.
- **Polymarket US AAA gas and diesel ladders** (daily/weekly/monthly,
  since 2026-11-30) against Kalshi's `KXAAAGASW/M`, `KXDIESELW/MON`.
  *New*: cross-venue gaps on the same strike and date, if both read the
  same AAA timestamp.
- **CME NBA team index futures** (announced for 2026-12-15, pending
  review). *New*, low: needs paid prop lines and an index methodology.
- Also new, tiny volume: Kalshi bitcoin mining difficulty
  (`KXBTCDIFFICULTY`), USDA turkey and grapefruit markets.

**Research**
- **Trend works on large-tick futures only** (arXiv 2607.01550): since
  2009 trend profits went to about zero on contracts whose tick is small
  against daily volatility, but held (Sharpe ~1.0-1.2) on large-tick
  ones, which include rates and most commodities. *Folded into the
  queued CME futures trend test*: it names which contracts to judge on.
- **SPX 0DTE: iron condors lose after costs** (a 2026 working paper with
  public code; github.com/vilkovgr/0dte-strategies): condors Sharpe 0.77
  gross, -0.20 net of half the spread; conditioned put ratio spreads 0.93
  net. *Relevant to the queued S&P test*: same failure as our bitcoin
  condors, on SPX's tightest options. Our S&P gate uses Cboe's monthly
  indices, where spreads are a smaller share of the credit.
- **Kalshi NBA in-game prices underreact** (arXiv 2606.07811): prices move
  0.64 per 1.0 of a model's move; a 10-point gap drifts 4.6 points in 5
  minutes, but taking it loses 0.4-1.2c after the spread. *New*, low: a
  maker version needs our own recorded in-game books.
- **Treasury futures and positioning** (SSRN 6754141): risk premiums move
  against commercials' and asset managers' net positions. *New*, low: a
  premium study, not a strategy; free CFTC data.
- **Kalshi macro markets forecast crypto volatility** (arXiv 2604.01431):
  1-4% better forecasts. *New*, low: no trading test, and selling bitcoin
  volatility already failed here.

**What other traders publish (checked, never trusted)**
- **Crude long-only timed by another market's positioning report** and
  **natural gas stochastic dip-buy** (a strategy seller's posts, rules
  paywalled): profit factor 2.25 and 1.66-3.53 claimed. *New*, low: the
  input market was picked after looking (another report's version lost),
  124 trades, hidden parameters.
- **SPX 1DTE iron condor at 3:50pm** (a personal blog): 717 trades, 82.6%
  won, negative after fees; "profitable when the day's range is under
  51.7 points" is fitted after the fact and not knowable in advance.
  Reference for the S&P test, consistent with the paper above.
- Seen again: Kalshi parlays (logged 12-03), fading the prior 15-minute
  candle (logged 12-02).

**Ways to earn (not trading)**
- **Our odds feed's terms limit reselling (check first).** The board's
  data provider changed its self-serve terms on 2026-11-18: no sharing,
  reselling or sublicensing API data without written consent, no use "in
  any shared, multi-user, or public workspace", and no competing product
  (owlsinsight.com/terms, section 7). Confirm that our written
  arrangement covers showing derived results on a public site. Paid
  Discords and a white-label feed both need a signed reselling contract.
- **Sell alerts as an app on the provider's own marketplace (best
  today).** Its new app store lets us charge $1-499 a month; it handles
  checkout and tax; up to 15 founding builders keep 90% for 12 months
  (then 85%), others 80%; free hosting until 2027-03-01 (owlets.app,
  terms Part C). It is the sanctioned route into Discord. Listings may not
  show earnings, win rates or backtests, or link out to our site. Price it
  so it does not undercut Pro.
- **iOS app with a subscription**: odds and tracker apps are live on the
  US App Store; Apple's licence rule covers apps that take bets, not
  tools; a US app may link to our own web checkout. Google Play bars odds
  trackers that link to sportsbooks. Needs a native app with push alerts
  ($99/year developer account). Reach, not new revenue.
- **DFS and pick'em affiliate deals** ($25-60 per depositor reported for
  one large operator): needs a pick'em view the board does not have, and
  operators limit winning arb-style players. Medium-low.
- **Avoid sweepstakes operators**: California's AB 831 (from 2026-01-01)
  makes promoting illegal online sweepstakes a misdemeanour, affiliates
  included.
- Small: our odds provider pays a month of the cheaper plan per referred
  paying customer; another odds API pays up to 20% recurring.

## 2026-12-05 (scout)

**Venues and products**
- **Kalshi "BTC hits $40,000 before $50,000"** (`KXBTC40VS50`, one market,
  opened 2026-12-04, to 2027-12-31). *New*. With BTC near $43,970 a
  driftless first-passage model gives ~0.58-0.60 for "40k first" against
  a 0.51 ask (scout's reading, not tested). A single market: a trade
  idea, not a backtest.
- **Polymarket US Bank of Canada and Brazil rate decisions** (events from
  2026-12-03, five legs each). *New*. Near-empty books; fair value from
  CORRA and DI1 futures (free delayed settlements).
- **Kalshi open-weight AI token share on OpenRouter**
  (`KXOPENSOURCESHAREOR`, weekly, ~3 weeks old). *New*, low: the
  settlement page shows the share during the week, so a nowcast should
  beat the quotes; no history, so record snapshots first.
- **Kalshi USDA half-ham price** (`KXMASHAM`): same template as the known
  USDA turkey/grapefruit markets. Low.
- Coming, not listed: Kalshi CPI futures (reported for December), CME
  CORSIA carbon offsets (2027-01-25).

**Research**
- **Combinatorial arbitrage across related contracts** (arXiv 2610.23517):
  1.9M logical relations over 255k Polymarket contracts ("X by June"
  above "X by December", a team's title above its conference); an
  idealised arbitrageur made 3.5% a week after spreads and fees (upper
  bound). *Folded into the queued bracket-sums test* as its second half:
  deadline and implication violations inside Kalshi and Polymarket US.
- **Kalshi earnings-call mention markets priced against a text model**
  (arXiv 2611.41813): +5.4c a contract after fees on held-out calls, t
  3.7; the price-only rule +0.3c. *New*. Needs past call transcripts
  (paid or scraped). Ask the user whether contracts on company earnings
  calls fall under the no-stocks rule before going further.
- **FX option volume predicts spot FX** (Canadian Derivatives Institute WP
  26-01): Sharpe 1.33 on confidential trade-repository data. *New*, low:
  the free public swap feed is not the same measure.
- **Slow calendar seasonality in bond futures** (arXiv 2611.15657):
  day-of-year patterns positive after costs. *New*, low: easy to mine,
  and may repeat the known Treasury auction and month-end effects.
- **Bitcoin options risk reversal predicts BTC** (an SMU dissertation,
  abstract only, a reported structural break). *New*, low; a trader post
  found the same signal insignificant (33 of 56).

**What other traders publish (checked, never trusted)**
- **Fade crypto liquidation cascades** (a blog and an open-source repo,
  Hyperliquid): +85 bps at 15 minutes on 2,722 cascades, ~+30 bps without
  crash days, and the entries a live bot could take lost. *New*, low:
  and Hyperliquid is not a US venue.
- **Residual spot-ETF flow** (an open-source repo): +0.17% next day per
  $100M of unexpected flow, t 3.43, no trading test. *Known in part*
  (ETF flows, 12-03): the residual is the new piece; half the move lands
  before the flow figures are out.
- **Cross-sectional perp funding contrarian** (an open-source repo,
  Binance): Sharpe 1.10 out of sample, but most of it is funding carry
  (already failed here) and ~60 variants were tried. *Known in effect*.
- **Polymarket complete-set buys under $1** (two repos): 5 of 38 events
  ever complete, best 2.7% gross locked for months. *Known* (bracket
  sums).
- **Rebuilding the settlement average for Kalshi hourly BTC** (an
  open-source bot): +$20 over 210 live windows, t ~1.0. *Known in effect*
  (late favourites, the KXBTCD vs options test).

**Ways to earn (not trading)**
- **Creators paid through our own referral program (best today).** Betting
  YouTubers charge $500-2,500 a video at 10-100k subscribers; instead,
  offer recurring commission through the referral codes the site already
  supports (`affiliates.commission_pct`), with FTC disclosure and approved
  no-profit copy. Needs a partner page and outreach.
- **Search traffic**: there is no robots.txt or sitemap, and the account
  wall hides every page from search engines. Public pages per matched pair
  and free fee/odds calculators would bring searchers in, but that
  reverses part of the owner's decision to wall the site; the owner's call.
- **License the matching engine as an API** (matches, ids and gate
  verdicts, no prices): comparable APIs charge $49-249 a month, and
  Polymarket bought one such startup in 2026. Check the venues' terms on
  republishing ids and titles first.
- **An education product** (e-book or course on how prediction-market
  pricing really works, $97 comparable): education only, never signals
  or personal advice (CFTC Rule 4.14(a)(9)), and no earnings claims (FTC).
- **Grants and credits**: Kalshi's ecosystem grants (terms unpublished;
  ask), AWS Activate $1,000 credits.

## 2026-12-06 (scout)

**Venues and products**
- **Kalshi annual biggest earthquake** (`KXBIGGESTQUAKEY`, 2027, M8.0-9.0
  ladder, from 2026-12-02), plus Polymarket US one-offs (California M6.5+
  in December, VEI 4+ eruption in 2027). *New*. Gutenberg-Richter and
  volcano base rates price them; the scout read M9.0 at 0.06/0.14 against
  a ~4-5% base rate. One settlement a year: a trade idea, not a backtest.
- **Kalshi dollar index touch** (`KXDXYHIT`, above 110 any second in
  December, Pyth feed). *New*, low: ~6 contracts traded.
- **Kalshi holiday online spending and BNPL ladders** (`KXHOLIDAYONLINE`,
  `KXHOLIDAYBNPL`, from 2026-11-30). *New*: Adobe's mid-season releases
  are close to settlement-grade signals; thin books.
- **Polymarket US hydrology and window weather** (Lake Mead lowest level
  to mid-2027, Austin freeze, Miami coastal flood advisory, ski openings;
  from 2026-12-03). *New*, all books empty so far. Lake Mead is priceable
  from Reclamation's 24-Month Study.
- **Kalshi BTC $25k before $100k** (`KXBTC25VS100`, ~70k contracts):
  sibling of the logged race market; two barriers plus a deadline.

**Research**
- **Managing short options early does not obviously help** (arXiv
  2610.13126, out of sample 2024-26): on 20-day SPX straddles priced at
  bid/ask plus fees, holding to expiry made +11.6% (Sharpe 0.44) against
  +1.9% for a 25% profit target with a 50% stop and +1.2% for the combined
  rule (smaller drawdown). Independent weekly-strangle work (SSRN
  5104300) found +0.52% a week net in 2010-19 and a negative 2020-21
  holdout. No independent study of IV-rank entry filters was found; a
  newsletter's VIX filter was fitted on the same 30 years with modelled
  prices, and a replication of the 45-day rules on Nifty lost before
  costs. Bears on the user's Sosnoff question.
- **Scoring-rule bet sizing on Kalshi** (arXiv 2607.06166, with Kalshi
  Research): stake 2(p - q) when a forecast beats the ask or bid; replay
  +38.9% on 1,113 events at zero impact, a 26-day live pilot +24% trimmed.
  *New*, but only useful with a forecaster that beats the market, which
  we do not have.
- **Long-only commodity basis momentum** (SSRN 7688304, secondary summary
  only): the signal works on the long side, weaker after 2010. *New*, low;
  paid daily data.
- **Bitcoin timing from an option-implied SDF slope** (SSRN 7745858):
  out-of-sample R-squared 2-3%. *New*, low; likely overlaps the risk
  reversal.
- **Delta-hedged WTI option selling** (a 2026 commodity-volatility
  working paper): an equity curve with no stated costs. *Known in effect*:
  option selling closed here.
- Seen again: combinatorial arbitrage (in bracket sums), Kalshi parlays,
  commodity seasonality null.

**What other traders publish (checked, never trusted)**
- **45-day SPY strangles, closed at 50% or 21 days, VIX >= 18** (a paid
  newsletter): Sharpe 0.63 claimed, but from model prices at mid with the
  filter fitted in sample. See the research note above.
- **Kalshi daily S&P range buckets against same-day SPX options** (an
  open-source project): no results yet, delayed option feed. Stock-index
  product; outside the rules.

**Ways to earn (not trading)**
- **Before the off-season, convert and keep what we have (best today).**
  The board is NFL and college football only, so after the Super Bowl a
  monthly member has nothing to look at. Push the $329 annual plan in
  December-January (shown as $27.42 a month), turn on pause and
  cancellation offers in Stripe's customer portal for February-August,
  confirm Smart Retries and failed-payment emails, and add three
  onboarding emails (first arb, set your books, trial ends tomorrow).
  Benchmarks: card-required trials convert ~49-51% (First Page Sage
  2025); high-priced monthly plans keep ~7% after a year (RevenueCat
  2025). Stripe settings and a few emails, 1-2 weeks.
- **Creator partner program, with terms.** Competing betting tools pay
  25-50% recurring, often for life, with 30-day cookies (sharp.app/affiliates,
  rebelbetting.com/blog/affiliate-program, partners.dub.co pages).
  Proposed: 30% for 12 months, a viewer offer on partner links, our 60-day
  cookie. Needs a public /partners page, a partner dashboard from
  `payments.referred_by`, W-9s, FTC disclosure inside the video, no
  earnings claims, and the AGA code's 21+ audience rule.
- **Age check:** sign-up says 18+, while the AGA marketing code expects
  21+ and most US states set sports betting at 21. Worth the owner's look.
- **Tax-season export from the bet tracker**: the 2026 tax year's 90%
  gambling-loss cap makes a year-end wins/losses record useful from
  January to April, the off-season. Small build; "not tax advice".
- **Paid expert calls** (expert networks, ~$100-1,500 an hour) on
  prediction-market structure: no build; disclose our trading, never
  share recorded or licensed data.

## 2026-12-07 (the user's question: can free public data feeds be turned into money?)

Most new Kalshi and Polymarket US markets settle on free government data:
NWS climate reports (temperature, rain, snow), USGS (earthquakes, rivers),
TSA checkpoint numbers, the Daily Treasury Statement (cash balance), AAA
and EIA (fuel), Reclamation (Lake Mead), NOAA tides. Two ways in:
- **Trade by forecasting, not by racing.** Racing an outcome the data has
  already decided is lost: our test found 4 tradeable of 9,076 confirmed
  weather markets (`wx-confirmed-plan.md`). Forecasting from mechanical
  data may not be: Kalshi's weekly TSA average (`KXTSAW`, listed since
  2022, so years of settled weeks) against a seasonal model built from
  TSA's own daily history is testable free. The Treasury cash balance,
  seasonal snow and rain counts, earthquake ladders and Lake Mead are the
  same shape with less history. Books are thin, so size is small.
- **Build on it.** US government works are public domain (17 U.S.C. 105;
  resources.data.gov/open-licenses), unlike the odds feed and the venues'
  own data. A "settlement tracker" on MarketSlap (each market beside the
  live official reading it settles on: temperature so far against the
  bracket, latest TSA count, quakes this month, cash balance) is content
  we may publish and index freely. A paid weather-only tool already sells
  this (polymart.app/wethr). Showing Kalshi's prices beside it still runs
  into the Kalshi developer-agreement question logged 12-03.
- **Standalone public-data businesses (the user, 2026-12-07; not tied to
  MarketSlap).** The data is free to everyone; what sells is turning it
  into a timely answer for someone whose decision is worth money. Proven
  shapes, with vendor prices: storm/hail alerts for roofers from NOAA
  reports (published plans $59.95-89.95 a month at one vendor; others
  reportedly $94-260); building-permit leads for contractors ($299 a
  month for one city tool, raw permit rows already pennies per thousand);
  government-contract bid alerts (SAM.gov free, tools $49-99 a month up to
  $30k+ a year; city and county bids are scattered and less served);
  new-business-filing lead lists (commoditised, $1.50-25 per thousand).
  Also: clean APIs of messy government data sold per use on marketplaces
  (Apify, AWS), and trading markets that settle on public data.
- **Coin-flip rolling pot, real money (the user, 2026-12-08): set aside.**
  $1 (+10c fee) a flip, losers feed the pot, a winner takes it. The maths
  only works if the winner gets at most the pot (a "double the pot"
  payout loses money every round); with the fee it is a raked game of
  chance for cash, i.e. online gambling, unlicensed in most states,
  refused by card processors (Stripe restricted list), and covered by
  UIGEA for payments; California's 2026 sweepstakes ban closes the usual
  workaround. A free-to-play, no-cash version is legal but has no clear
  revenue.
- **Yen carry trade (the user, 2026-12-10).** Broad carry on the majors
  already failed (Sharpe 0.09 since 2010, `fx-plan.md`). Long USD/JPY for
  the rate gap is mostly a bet on the exchange rate (-12% in weeks in
  August 2024), and retail swaps pay less than the rate gap. **Queued** as
  carry held only while USD/JPY trends up, flagged as chosen after seeing
  the data.

## 2026-12-10 (scout)

**Venues and products** (new Kalshi series from the full `/series` list,
first markets after 2026-11-10; new Polymarket US families from the open
events). A new family of Kalshi monthly data-release ladders settles on
free government data with years of history, which is exactly the
"forecast, don't race" shape logged 12-07:
- **Kalshi Washington used-car title transfers by make** (`KXWAUSEDTM`
  Toyota, `KXWAUSEDF` Ford, `KXWAUSEDHMC` Honda; first markets
  2026-12-02, November ladders settle 2027-02-28). Settles on Washington
  DOL open data (data.wa.gov `cdk6-5kdf`, monthly by make since 2018).
  The scout's own count: November has run 78-82% of October for two
  years, putting Toyota near 8,000-8,300 against "above 8,500" quoted
  0.33/0.43, and Ford near 7,200-7,300 against "above 7,250" at 0.78/0.88.
  Unchecked: whether Kalshi counts the same rows, and whether late
  filings revise a month upward. 0 settled, thin books. **In test** as a
  forward paper record (see the scoreboard).
- **Update, same day:** with business days added, the forecast's own
  error on years of the source data is 5.6-7.0% a month for the
  Washington makes (4.7% for turkeys), which on its own makes the
  scout's Toyota and Ford "looks rich" calls unremarkable. In test as a
  forward paper record (`public-data-ladders-plan.md`); the November
  ladders the scout saw are never scored.
- **Same launch, same shape:** California new zero-emission vehicle sales
  (`KXCAZEV`, `KXCAZEVTSLAY`), monthly unit sales for four automakers
  (`KXTMM`, `KXHMCM`, `KXBYDM`, `KXNIOM`; company-reported, so check the
  no-stocks rule before touching these).
- **Kalshi monthly US turkey slaughter** (`KXTURKEYS`, since 2026-11-12):
  USDA Poultry Slaughter report, decades of history. November 2024 16.37M,
  2025 15.44M, USDA expects +3% for 2026 (~15.9M); "above 16M" at
  0.45/0.50 looks roughly fair. *New*, part of the forward record.
- **Kalshi Florida grapefruit forecast** (`KXFLGRAPEFRUIT`, since
  2026-11-17): settles on USDA's 2027-01-12 crop forecast in 100k-box
  buckets; month-to-month revisions are usually small and the prior
  forecasts are public. Zero volume so far. *New*, part of the record.
- **Kalshi monthly wholesale boneless chicken breast** (`KXCHICKENBREASTM`,
  since 2026-12-08): USDA weighted average, free daily and weekly, so most
  of the month is visible before close. *New*, part of the record.
- **Wind speed, both venues** (Kalshi weekly max `KXWINDSPEED{NYC,BOS,
  CHI,SFO}` since 2026-11-20/30, early-settling touch strikes; Polymarket
  US `wind-daily-{klga,kmdw,ksea}` since 2026-11-24, max of sustained and
  gust in 5-mph buckets). NWS station data, decades free. ~30 settled
  Kalshi strikes. *New*; a cousin of queued item 5 (weather forecast vs
  price).
- Left out: CME tungsten and CORSIA futures and Kalshi's LA cardboard
  export price (all settle on paid assessments); .us WTI/natgas up/down
  (known); .us index and Nikkei up/down (equity).

**Research**
- **Monetary policy predicts currencies** (NBER w33423, revised
  2026-06): each month, the residual of M1 on GDP and trade over a
  rolling 60 months, scaled by M1, ranks 16 OECD central banks by
  tightness; long the tightest fifth, short the loosest. +42bp a month,
  said to absorb carry; no costs on the pages read. *New*. Free (OECD
  real-time vintages, FRED spot). Moderate data-mining risk (window,
  scaling, ~3 currencies a leg), and it lives in the cross-section where
  our carry and trend tests failed.
- **Relative basis in commodity futures** (LSE FMG DP942, 2026-01): the
  (F1-F2) basis minus the (F2-F3) basis, i.e. front-curve curvature;
  long high, short low. 63bp a month, t 3.35, and plain basis drops to
  nothing once it is controlled for. *New*, distinct from the logged
  basis-reversal and basis-momentum ideas. Needs three contracts' daily
  settlements for ~25 commodities (cheap paid history). High turnover.
- **Bitcoin expiry gamma reversals** (Finance Research Letters 107,
  2026-09; secondary summaries only): on 08:00 UTC Deribit expiries with
  ATM open interest above its 90th percentile and negative gamma, fade
  the move into expiry. No net-of-cost test, a reported failure to
  reproduce on 2026 expiries. *New*, low.
- **Mention markets, more evidence, still no edge.** SSRN 7746178
  (2026-11-23): YES runs 6.6c above the hit rate, but selling at executed
  bids nets +0.11c (CI -1.90 to +2.13), mostly two series. A newspaper
  analysis of 35,000 mention markets: YES at 50c paid ~40%. An open-source
  rule (buy NO a day out at 30-80c) made +4.1c in-sample and -3.6c on
  its forward 102 markets. The CFTC paused Kalshi's Trump mention markets
  on 2026-11-13. *Known*; the overpricing is real and the take-able edge
  is not.
- **Global currency volatility** (J. Empirical Finance, ~2026-08, not
  read): average FX volatility across 17 currencies predicts returns
  past 3 months. *New*, low; check for overlapping-horizon bias.

**What other traders publish** (checked, not trusted)
- **Crypto trend with volatility targeting**: three independent
  replications with real holdouts (a 13-coin perp version, a BTC-only
  version with a pre-registered test, a weekly self-refitting BTC/ETH
  version). The consistent result is much smaller drawdowns (-34% against
  -77% for holding BTC) and no proven risk-adjusted edge; the BTC-only
  author's own pre-registered test failed. *New*; free Coinbase daily
  data would settle it, but the prior is weak.
- **Polymarket longshots by weighting** (a working paper, 766M fills,
  2022-04/2026): counted per market, 5-10c longshots win 3.4pp more than
  priced; weighted by dollars, both "back longshots" and "fade
  favourites" lose 25-51%. A model did not beat the price out of sample.
  *Known family* (favourite-longshot, closed on Kalshi); the edge lives
  only where no size trades.
- **Polymarket 5-minute crypto, follow spot in the last 30 seconds** (a
  vendor blog): 94.6% wins at 80.6c on 595 trades in one month, no fees,
  ~$114 of depth, and the venue tripled its taker delay mid-test. An
  independent repo found model-vs-price gaps on the 15-minute contracts
  lost 3.4c once real inputs were used. *Known* (.us short-window
  crypto); capacity too small to matter.
- **Cross-sectional dual momentum on top-20 perps** (a newsletter,
  2026-05): +117% 2022-26, Sharpe 1.11, but overlapping in- and
  out-of-sample, a hindsight universe and no stated costs; shorts made
  most of it, which a US account cannot do. *Known* (cross-sectional
  crypto trend).
- Also seen, all negative: a walk-forward of weather forecasts against
  Kalshi highs (7 cities, 96 days) lost 2.5c a contract, t -2.66, and the
  edge shrank after Kalshi's 2026-08-14 settlement-source change (worth
  reading before queued item 5); 11 strategy families on Hyperliquid
  with measured fees, none positive.

**Ways to earn (not trading)**

The scout's main finding: public-government-data lead lists are now a
race to the bottom. A marketplace lists 10+ sellers each for liquor
licences, NPI doctors, WARN notices, recalls, new trucking authorities
and OSHA citations at $2-20 per 1,000 records, and several high-priced
"competitors" are generated storefronts naming no customers. What still
sells is monitoring the buyer's own list, and reaching people who already
buy.
- **Promo and boost converter on the board (best today, for the site
  session).** A member enters a sportsbook promo (profit boost, bonus bet,
  no-sweat); the board finds the best hedge across the prices it already
  has and shows the locked-in profit. Promo conversion is the one bettor
  activity that is reliably positive, so it sells honestly where +EV
  cannot. Comparable converters charge ~$30-80 a month (one app's App
  Store listing; a UK odds site's paid tier at GBP 34.99). Days of work
  on derived prices; check the odds feed's licence, no "guaranteed
  profit" claims, and say books limit promo users. Test: a free top-hedge
  view with full sizing in Pro, conversions per visit over 4 weeks.
- **Pro alerts as a Discord product on a creator marketplace.** Comparable
  betting Discords list at $30-75 a month (review-site figures; check the
  live listings). A bot posting the board's whitelisted results plus a
  role-gated listing, 1-2 weeks. Needs written confirmation the odds feed
  allows derived results off our own site. Overlaps the 12-04 marketplace
  idea; a different channel with its own buyers.
- **Carrier insurance and authority monitor for small freight brokers
  (best standalone).** A broker uploads its carriers' USDOT/MC numbers; we
  alert on insurance cancellations (BMC-35), pending or revoked authority
  and status changes, against double-brokering fraud. Comparables: $50 a
  user a month (one vendor's G2 pricing), $79-149 tiers at another. Data:
  FMCSA's public datasets on data.transportation.gov (active/pending
  insurance, rejected filings, daily register). FMCSA moved filings to a
  new system in 2026-05 and older scrapers went quiet, which is a timing
  window. Second buyer on the same pipeline: truck-insurance agents
  (a cancelled carrier has 30 days to replace cover). Public domain;
  CAN-SPAM for outreach; never sold for credit or hiring decisions (FCRA,
  since some carriers are individuals). Test: a free carrier-list audit
  for 20 small brokerages, then $49 a month. 2-4 weeks to build.
- **WARN layoff digests for one buyer type.** An established tracker
  charges $250 upfront and $250 a month for 46 states; marketplace
  scrapers cover 7-10 states. A cleaned weekly digest for commercial
  real-estate brokers (space about to empty), liquidators or staffing
  firms; 10 largest states first. Public records naming employers, not
  workers. Test: 20 CRE brokers and 20 staffing firms in 3 states, two
  free digests, then $99 a month. Each state is its own parser to
  maintain.
- Checked and dropped: OSHA citation leads, SEC Form D alerts (served at
  $49-79), an NWS weather tool for Kalshi traders, fleet recall
  monitoring (free incumbent), liquor-licence and NPI leads (saturated),
  a renewal-law compliance app (no demand found), a competitor's
  affiliate program.
- **Freight monitor, feasibility (the user asked, 2026-12-10): weak for
  brokers, better as an insurance-agent lead feed.** FMCSA's old
  insurance and authority datasets froze on 2026-05-14 (anyone polling
  them gets stale data with no error); the replacements are new
  data.transportation.gov ids, updated daily, free, public domain. The
  useful signal is FMCSA's involuntary suspension notice, served 30 days
  before an insurance cancellation takes effect (77 of 80 matched
  exactly) and in the data within a day; ~10,000 notices a month. Broker
  monitoring is crowded and partly free (alerts at $0-149 a month, and
  brokers now pay for fraud checks, not insurance status), so $49 for
  brokers is weak. ~350 carriers a day must replace cover within 30 days,
  which is a time-limited lead for truck-insurance agents. Census emails
  exist for ~73% of brokers; CAN-SPAM applies. Minimum build 5-8 days;
  running cost ~$0-25 a month. First test (~1 day, $0): email a daily
  CSV of new notices by state to 10-20 agents for two weeks and ask
  $49-99 a month.

## 2026-12-11 (scout)

**Venues**
- **Kalshi commodity monthly touch markets** (`KXGOLDHIGHM/LOWM` and the
  same for silver, platinum, palladium, copper, WTI, Brent and natural
  gas; 8 strikes each, any one-minute Pyth close before Jan 1, 2027),
  listed 12-09. *New* in this form: earlier commodity entries were the
  daily and weekly Pyth ladders. Testable free: barrier odds from daily
  and intraday futures history, priced against the book like the
  public-data ladders record. Thin (Brent low 1.9k contracts). Annual
  versions exist as series with no markets yet.
- **Kalshi drought ladders** (`KXDROUGHT*`, 10 series: IA, KS, ND, GA,
  Plains, Midwest, corn, urban; summer-2027 windows on the US Drought
  Monitor), listed 12-09. *New*. Free weekly Monitor history from 2000
  gives base rates per season; volume about 0 and nothing settles until
  late 2027, so a paper record only.
- **Kalshi egg prices month on month** (`KXEGGSMOM`, BLS APU0000708111),
  12-09. *New*, low: one market, free series from 1980.
- **Polymarket US coastal flood alerts** (Miami-Dade advisory,
  Los Angeles warning, from 12-04). *New*, low: NWS VTEC archive at Iowa
  State is free from ~2005; two markets.
- Also new, not open yet: 24 Kalshi heating and cooling degree-day series
  (`KXHDD*`/`KXCDD*`), `KXBTC5M`, `KXETHTHRESHOLD`. `KXBTCTHRESHOLD`
  (daily 3-bucket BTC, 12-07) is the daily ladder again.

**Research**
- **Excess volatility in prediction markets** (Adrian et al., SSRN
  7705802): Kalshi and Polymarket prices move 23-39% more than the
  uncertainty they resolve, more so as markets age. *New*, medium: no
  rule tested; the implied one (fade big moves late, as a maker) is near
  the logged reversion item, and a 766M-trade Polymarket study found
  taker rules lose 14-53% after fees.
- **WTI expiry and the Brent-WTI spread** (Quantpedia note, 12-02): long
  Brent, short WTI from 3 days before to 3 after WTI's last trading day,
  ~0.2% a window, weaker since 2024, no costs. *New*, low: 4 windows x 2
  spreads, and part may be USO's own roll.
- **First hour after SNB decisions** (practitioner study): follow the
  first hour for 24 hours, +16.7bp net, t 3.1 on 64, under the study's
  own 3.2 bar; one cell of 32. *New*, low. Same study: NFP and CPI
  surprises are priced within 30 minutes.
- Seen again: global futures seasonality (arXiv 2611.15657, logged
  12-05 as bond calendar seasonality; commodity seasonality already
  failed for us). Forward-liquidity FX premia (SSRN 7747438) needs paid
  forward quotes.
- Negative results worth keeping: copying skilled Polymarket wallets
  turns negative by 2026 (SSRN 7745681); crowding does not predict carry
  crashes (SSRN 7731319); funding erodes the perp low-vol premium (SSRN
  7736138); Kalshi BTC hourly and 15-minute binaries, 138 hypotheses,
  none survived (arXiv 2611.06607).

**What other traders publish (checked, never trusted)**
- **Sell the tails of Kalshi's 5pm bitcoin market 6 hours out**
  (public repo, 2026-10): at 11am ET buy NO where YES < 20c and YES where
  YES > 80c, strikes within 5% of spot; +2.48c a contract after taker fee
  (CI 1.65-3.27) on 1,847 trades over 252 days, both halves positive,
  re-computed independently; weak on ETH/SOL/XRP, fails on index
  markets. *New*, and it fits our own failed options test, which found
  Kalshi and Deribit disagree only in the tails. Testable free on
  Kalshi's own history. Queued.
- **Kalshi daily highs settle +1F above the hourly METAR max** in 52.5%
  of 2,648 city-days (public repo issue, 12-09). *New* as a settlement
  mechanic, low: no fees or depth, third-party sites publish the gap,
  and the settlement source reportedly changed in Aug 2026, so the
  sample may straddle a rule change. Overlaps Queue item 5.
- Clean nulls, logged so nobody re-tests them: copying "skilled"
  Polymarket wallets an hour late (-2.33% after fees); BTC 15-minute
  trend side at minute 12 (-$0.31 per $10, z -3.85, the late-favourite
  rule seen from the other side); 10-future commodity carry (Sharpe 0.06
  out of sample since 2013); Treasury drift after FOMC (mid-placebo).
  Side facts: Polymarket US matched Kalshi on 696 of 700 BTC 15-minute
  windows (one sample, not two); 0.68% of Polymarket "by <date>"
  markets had the deadline moved later.

**Ways to earn (not trading)**
Each watches a list the buyer already keeps, in a market where someone
already pays. Prices from vendor pages; revenue figures are guesses.
- **Organic supplier-status monitor (US).** Certified food businesses
  must show they verify their suppliers' organic certificates (7 CFR
  205.201). bioC sells this in the EU at EUR 36 per supplier a year;
  the US has scrapers and enterprise tools from $250 a user a month,
  nothing cheap found. Data: USDA Organic INTEGRITY Database (public;
  check the API still runs). Name matching is our matcher's job. First
  test (~1 day, $0): count one month's suspensions and revocations, then
  offer 20 handlers a free status report of their supplier list.
- **Medicare revalidation plus exclusion screening for billing firms.**
  Exclusion checks are crowded ($19-92 a month); the gap is CMS's
  revalidation due dates, which none advertise. FCRA risk if used to
  screen employees, so sell on provider NPIs. First test: free roster
  scan for 10 billing firms.
- **Alcohol label-approval watch** (TTB COLA registry): an established
  firm charges from $300 a month; raw scrapes sell for $4 per 1,000
  rows, so the digest is the product. First test: one category report
  to 15 craft distillers.
- **Nonprofit-status monitor for grantmakers** (IRS master file,
  automatic revocations, Pub 78, OFAC; all public): the incumbent's tier
  is $219 a month, but a free tool launched recently. Cheapest build.
- **Trademark watch for online brands** (USPTO daily XML): $99-175 per
  mark a year retail, a few dollars wholesale to attorneys, so only
  direct to brands. Same embed-then-gate shape as our matcher; no legal
  opinions.
- Dropped: prediction-market litigation tracker (free trackers exist),
  FDA supplier monitoring (FDA's own dashboard is free), SAM.gov renewals
  (look-alike firms, reputation risk), retail price-error alerts
  (breaks retailers' terms).

## 2026-12-12 (scout)

**Venues**
- **Kalshi Zillow home values for all 50 states and the US**
  (`KX<ST>STATEHOME`, `KXUSAHOME` monthly, `KXUSAHOMEA` year-end), first
  markets 2026-12-10: 52 series, 338 markets, ~34k contracts (Texas 4.7k,
  California 3.7k, US 2.8k). Each asks whether December's single-family
  ZHVI is above a strike; closes 2027-02-01. *New* in scale: the city
  version (logged 12-03, low) gave one settlement per city a month; this
  gives ~50. Ladders sit nearest Zillow's mid-tier single-family series
  without seasonal adjustment, which fell 0.7-1.2% from October to
  December in each of the last four years; the rules do not name the
  variant, so read the contract terms first. Caveats: November's figure
  nearly pins December and lands within days; Zillow revises history and
  keeps only the current vintage, so a backtest needs archived files.
  Queued as a paper record like the public-data ladders.
- **Kalshi first-snow-before-date ladders** (`KXFIRSTSNOW` CHI, CLE, MSP,
  NYC, MKE, MCI, CVG; ~12 strikes each; any airport snowfall, trace
  included), listed 12-08 to 12-11; Cleveland ~38k contracts. *New*
  shape, close to the holiday-snow and seasonal-count items. NOAA daily
  snowfall with trace flags gives base rates for free; the live question
  is a forecast, so it needs recorded NWS forecasts.
- **Polymarket US Sotheby's lot-price ladders** (two lots, Dec 16).
  *New*, low: no book yet; log again only if the series recurs.
- Not open yet: Kalshi 10-Q/10-K filing-date series (company-linked:
  check the no-stocks rule first); degree-day series and `KXBTC5M` still
  empty; `KXETHTHRESHOLD` opened (the daily ladder again).

**Research**
- **FX carry off when two or more G10 curves have freshly inverted**
  (a 2026 job-market paper, Univ. of Washington): carry -3.67% a year in
  93 signal months against +6.19% otherwise, 1988-2026, before costs.
  *New*, medium-high: 5-14 independent episodes, and a filter on carry,
  which failed here (Sharpe 0.09 since 2010). Cheap check on our own
  carry series with FRED rates.
- **FX prospect-theory sort** (JFQA 2026 version; sample ends 2018-02):
  buy the least appealing fifth of currencies by 60-month
  prospect-theory value, short the most appealing; +0.42% a month,
  Sharpe 0.59, said to survive spreads. *New*, medium: March 2018 to now
  is a genuine later period for a rule fixed in 2020, but our universe
  is small and FX trend and carry both failed.
- **Election night against a live count projection** (arXiv 2611.00338,
  Brazil 2026): markets lagged a section-level projection badly
  (projection 0.998 at 1.6% counted; markets 0.9 at 46%). *New*, high:
  one night, and the edge depends on whose projection you trust. A
  template for the next big election night, not a backtest.
- Negative results:
  - **Kalshi's next-day-high market beats the National Blend of Models**
    by ~10% RMSE from its first hour in 6 of 7 cities, and the model
    drifts toward the market (arXiv 2609.23969). Weakens Queue item 7
    (highs against a weather model); the favourite-selling item is
    untouched.
  - Polymarket tennis models had no edge prospectively (arXiv
    2612.08019); sniping decided MLB totals is a 3-second race
    (Zenodo 25074001), as our weather-confirmed test found; the crypto
    small-cap premium vanishes among coins that trade (arXiv
    2610.23283); persistence beats every commodity ML forecast (arXiv
    2612.14486); Kalshi-Polymarket arbs clear fees in 7% of aligned
    minutes (SSRN 7175258); perp momentum and perp market making lose
    net of costs (SSRN 7404139, 7744218); deadline ladders and House
    seat ladders are nearly consistent (arXiv 2610.36639, 2611.13427:
    fold into the bracket-sum item).

**What other traders publish (checked, never trusted)**
- **Follow-up on Kalshi BTC tail selling (Queue item 4):** the original
  author's paper ledger is private, with nothing published since
  2026-10-16, and they found the effect absent on Polymarket. Two other
  2026 studies find the KXBTCD long-shot bias real but not profitable to
  take after fees and spread, and a maker version lost once fills came
  from the tape. Expect less than the claimed +2.48c.
- **London-open breakout of the Asian range, with the daily trend**
  (EURUSD, GBPUSD, USDJPY, gold; public repo, 12-01): +0.074R a trade, t
  2.41 on 1,468 trades in 2022-26 after costs, every market positive.
  *New*, medium: the fourth family tried on the same holdout, so judge
  it only on data after December 2026. Free on HistData bars.
- **Kalshi weekly diesel offered off the daily on its last day**
  (`KXDIESELW` vs `KXDIESELD`, same AAA number; public repo, 12-08):
  rest offers at the daily-implied price +3c; ~+10c a contract, 8 of 9
  weeks. *New* rule on a logged venue, low: nine weeks, backtest code
  unpublished, fills counted from prints. Free candles for both series.
- **Polymarket 5-minute vs 15-minute BTC on one settlement price**
  (public repo, 12-09): the pair pays at least $1; 365 of 365 wins at
  $0.959, ~8% net claimed, no holdout. polymarket.com only; worth
  checking whether .us and Kalshi (`KXBTC5M`, once open) nest the same
  way, and how long gaps last on our recorders. Same family as our
  ladder-consistency failure.
- **Kalshi eBasketball late-game model** (public repo, 12-11): +2.2c on
  282 walk-forward trades, range includes zero; a public live paper page
  updates every minute, so watch it rather than rebuild it.
- Side fact: Polymarket US rebates 70% of API taker fees from 2026-11-21
  to 12-31, so .us tests over this window flatter the standard fee.
- Nulls: crypto perp trend and funding carry out of sample; XRP short
  straddles (option selling, closed); Chinese commodity families; a
  Polymarket bracket basket lead on 5 attempts, latency-bound.

**Ways to earn (not trading)**
- **FHA condo approval expiry watch**, for approval services and HOA
  managers. Approvals lapse after a few years (2 or 3: confirm with HUD);
  services charge $765-1,000 per approval (Associa, Blackstone). HUD's
  condo list is public with expiry dates; matching buildings to
  managers is matcher work. First test (~2 days, $0): pull FL, CA and
  IL, count approvals expiring within 180 days, send a free list to 10
  services and 10 managers, ask $99 a month. Risk: services may already
  prospect from the HUD site. Check RESPA before any per-referral fee.
- **Robocall Mitigation Database watch for small voice carriers.**
  Carriers must refuse calls from providers the FCC has removed (over
  1,200 removed in August 2025, two days to start blocking). Free FCC CSV
  of filings; no monitoring product found, which could mean no demand.
  First test: diff it weekly for a month, offer 20 small carriers a free
  upstream audit, ask $99-199.
- **Seller's-permit watch for small wholesalers** (resale certificates;
  Texas publishes permit holders in bulk, most states one at a time).
  Incumbents start at $250 a month. Texas-only first test with 20
  distributors.
- **Prediction-venue affiliate links for CA, TX and FL readers**
  (DraftKings Predictions, FanDuel Predicts; for the site session). Big
  publishers run promo pages; terms unverified. First measure what share
  of board visitors are in those states.
- California subcontractor licence and workers'-comp monitor: Apify
  scrapers and a verify site already exist; low.
- Dropped: E-rate alerts, Prop 65 alerts, tariff-by-HTS alerts, IEEPA
  refunds (needs a licensed broker), bankruptcy watch, FFL checks,
  airworthiness directives, fire-dispatch leads, PACA (no bulk data),
  nursing-home ownership changes (quarterly data).

## 2026-12-13 (scout)

**Venues**
- **Polymarket US JOLTS openings and ISM manufacturing PMI thresholds**
  (CFTC self-certification 2026-12-11, lists no earlier than 12-15; e.g.
  "Manufacturing PMI for March 2027 above 50.0"), plus US rate-change
  counts. *New*. Settle on free scheduled releases; mostly a cross-venue
  pair for the site's matcher where Kalshi lists the same print (for the
  site session). Check the book once listed.
- **Polymarket US ENSO alert status** (same batch; e.g. "Final El Nino
  Advisory in a CPC discussion, Jan-Jun 2027"), with NCEI precipitation
  and an Alaska sockeye forecast (2028, too far out). *New*, medium: CPC
  publishes free monthly ENSO odds to price against; settlements are
  monthly, so a paper record would take most of a year.
- **Coinbase Derivatives 15-minute up/down on 9 coins** (BTC, ETH, SOL,
  XRP, DOGE, BNB, HYPE, NEAR, ZEC; market-maker program from 12-10).
  *New*. Settles on Coinbase's own 60-second average, not the CF index
  Kalshi's 15-minute BTC uses, so the same window can settle differently
  on the two. Retail/API access unconfirmed; any test needs our own
  recordings of both books.
- **Kalshi Carbon Arc ad-spend share by industry** (from 11-23,
  sportsbooks first). *New*, low: settles on a private data vendor.
- **Kalshi CPI futures** (monthly CPI and core, 12-month strip) delayed
  from 12-08 to January. *New* product, not yet listed.
- Polymarket US API: `importantUpdate` on markets and a
  `hasImportantUpdate=true` filter (changelog 12-12): a cheap rule-change
  alarm for the site and any paper record.
- Excluded: single-stock and index perps and up/downs, CME tungsten
  (paid settlement data), more OpenRouter share variants.

**Research**
- **AI-scored macro fundamentals sort G10 currencies** (arXiv
  2608.00761, revised 2026-08): long the strongest, short the weakest,
  Sharpe above 0.7 and significant after standard FX factors. *New*,
  low-medium: costs not stated, and an LLM scoring past data risks
  look-ahead through memorisation; a fair test needs scores made only on
  data after the model's training cutoff.
- **BTC implied vol-of-vol predicts BTC returns** (SSRN 6771170, 2026,
  abstract only): no strategy return or costs. *New*, low.
- **Kalshi makers buying at 50c+** (a 2026 university working paper,
  data 2021-04/2025): +2.6% after commission; takers about -31%. Already
  logged (12-03); the sample predates Kalshi's maker fees, and the
  favourite-longshot family closed 12-12. More evidence, no action.
- **BTC filtered covered calls** (a crypto custodian's backtest,
  2021-10..2026-04): +5.2% a year only when two filters both pass; about
  zero unfiltered. Options selling is closed (CME condor 12-03). No
  action.
- **BTC reverses after Polymarket 5-minute settlement** (arXiv
  2606.31675): gone since settlement moved to a 60-second average.
- Negatives worth keeping: every Polymarket taker strategy in a 766M-trade
  study lost 14-53% after fees and spreads, and passive making stopped
  paying above ~$15 of capital (arXiv 2612.15568); the commodity
  correlation premium is mostly known factors (a 2026-09 paper).

**Traders** (unverified; Reddit refused the crawler this time)
- **Polymarket daily "Bitcoin above" against a Deribit smile** (a public
  repo, 2026-11): 41% of live snapshots over 2 days out showed 1c+ after
  fees, but 8 snapshots on one night and $60-190 at the touch; its
  6-hour historical test failed out of sample (+1.9c, t 0.4). Our Kalshi
  version failed too (t 1.51, 12-04). Low.
- **Kalshi price blended with a realized-volatility lognormal** (a public
  repo): beat Kalshi's own price on a sealed Apr-Sep 2026 holdout 3 hours
  out (Brier -0.0017, interval -0.0027 to -0.0005); no P&L; a live test
  is due 2027-02-01, and about half the quoted size was gone 18 seconds
  after the snapshot. Watch for the live result.
- **Sell Kalshi CPI long shots at 5c or less** (a public repo): 1,123
  events over 53 releases, priced 2.0c on average, resolved 0.9%. Runs
  against the 12-03 note that CPI tails are priced too thin, and sits in
  the favourite-longshot family closed 12-12; a fresh look only on
  releases after 2026-12. Its nowcast rule (+4.9c on 14 releases,
  interval -10.8c to +27c) is noise.
- Dead ends: Kalshi NBA in-game run reversal (-11.3% on 1,570 games);
  "Polymarket leads Kalshi by 30 seconds" (later data says Kalshi leads,
  negative after fees).

**Ways to earn (not trading)**
- **Hail-swath alerts for roofers** (NOAA MRMS hail size, updated every
  2 minutes, free on AWS with new-file notices, plus SPC storm reports):
  a morning email with a map and address list for each roofer's area.
  Comparable tools list $65-119 a month or $999-1,999 a year. Data is
  public domain; buyers who door-knock or call must follow local
  solicitation rules and Do Not Call. First test: 20 roofers in TX, CO
  and OK, a free month then $49; hail season starts in spring, so build
  over the winter.
- **Government bid alerts for one trade** (SAM.gov public Opportunities
  API plus a few state portals, filtered by industry code, summarised
  plainly). Incumbents $36-55 a month, up to ~$99-199. SAM.gov's terms
  want republished data from the public API, and a plain key may be
  capped near 10 requests a day, so check the daily bulk extract. First
  test: 20 small contractors in one trade at $29.
- **Building-permit leads for one trade in one metro** (city open-data
  portals, scored for solar, pools or roofing). Incumbents from ~$199 a
  month per market. City data licences vary; check each. First test: one
  metro, 20 subcontractors, $99.
- **New-OSHA-inspection alerts for safety consultants and PPE vendors**
  (Labor Department enforcement data, public domain; citations post ~30
  days after inspection). Per-record feeds sell at ~$3.50 per 1,000; no
  monthly comparable found. First test: a $49 regional digest to 20
  consultants.
- **Per-use listings on a scraper marketplace** (developers keep 80%
  less run costs). Raw public feeds there already sell at $1-20 per
  1,000 records, so a raw feed is a commodity; use a listing only as a
  cheap demand check for a finished trade workflow.
- Dropped: open-recall checks for used-car dealers (no comparable
  prices published).

No trading idea joined the Queue today: the testable ones sit in closed
families (favourite-longshot, options selling) or need recordings we do
not have.

## 2026-12-14 (scout)

**Venues**
- **Polymarket US rain hours on MRMS** (`RAINHRSMRMS`, certified
  2026-12-09; e.g. at least 3 hours between 7am and 7pm on 2027-01-06
  each with 0.01"+ at one Central Park point). *New*, medium: settles on
  NOAA's MRMS one-hour radar estimate (QPE Pass 2), free on AWS, so the
  settlement can be rebuilt from the archive and priced from hourly
  forecasts. Needs a book and our own price recordings before any test.
- **Kalshi heating degree days as a scalar** (certified 2026-12-09,
  Cincinnati first): pays along a curve rather than yes/no; settles on
  The Weather Company, then NWS daily figures. Update to the `KXHDD*`
  series logged 12-11; CME HDD futures are a reference price.
- **Polymarket US weather postponement** (`WCPC`, the 2027 Rose Parade):
  one-offs settled by news. Low.
- Kalshi 10-Q/10-K filing-date series certified 12-11 (four companies):
  logged 12-12; still needs the no-stocks check.
- Polymarket US API (changelog 12-02/03): sports props moved from the
  `ATC` to an `ASTATC` prefix, and `SearchTrades` caps at 1,000 a page
  with a token even on a short page. For the site session: code filtering
  on `ATC` or paging trades needs a look.
- Coinbase, Kraken and CME: nothing qualifying (stock and index products,
  fertilizer on paid assessments).

**Research**
- **Polymarket BTC thresholds against Binance options** (arXiv
  2606.19517): YES sits 5.6pp from the option-implied binary (t 6.46),
  ~11pp against Deribit, gaps with a ~4h half-life, widest in long shots
  and long maturities; a delta-hedged proxy survives conservative costs.
  Main sample one contract, Sep 2023. Our Kalshi version failed (t 1.51,
  12-04), and polymarket.com is not US-tradable. Low for us.
- **Extrapolative commodity returns** (SSRN 6745679, 2026-05): a
  holdings-based extrapolation measure predicts commodity futures returns
  beyond known factors. Size and costs unread; may overlap positioning
  (COT). Low-medium.
- **Geopolitical-risk beta in FX** (SSRN 6438919, 2026): currencies
  sorted on loadings to global geopolitical turmoil; spread not explained
  by standard factors. No costs found. Free inputs (a public geopolitical
  risk index and FRED rates), but FX carry and trend both failed here.
  Low-medium.
- **Informed Hyperliquid wallets predict 1-second returns** (arXiv
  2608.04373): out-of-sample R2 12.31%, ranks persist over 10 days. No
  cost test; a 1-second horizon is HFT. Low.
- **Low-volatility coins beat high-volatility coins** (Finance Research
  Letters, 2026): no cost or turnover figures; long-short needs shorting
  a US account mostly cannot do in spot. Low.
- Edge gone after costs: hedging spot crypto with Kalshi BTC contracts
  (arXiv 2609.14267); forecasting BTC implied volatility (SSRN 7073558).

**Traders** (unverified; Reddit refused again)
- **Polymarket BTC monthly hit-price markets: fade 85%+ one-way taker
  flow** (a public repo, 2026-12-10): 14% a year on 28 positions, -3.7%
  without the best four; the repo itself rejected it on 12-12 after
  adjusting for many trials. Dead end.
- **Kalshi CPI: buy what the Cleveland Fed nowcast calls cheap** (same
  repo, 12-12): +11.3% a year on 222 positions, but one fill made 64% of
  it and a replay bug let orders fill after releases; fixed, 6.4% and
  rejected. The nowcast was overconfident (57.7% won vs 73.8% implied).
  Agrees with the 12-13 note: noise.
- **Kalshi cross-game parlays priced above the product of their legs**
  (arXiv 2607.14430): logged 12-03 (sell 8+ leg parlays); selling needs
  Kalshi's RFQ and fees were not included.
- Negative: selling BTC variance on Deribit, Sharpe -2.7 over 740 days
  (a public repo); long variance's 1.16 does not survive 13 variants.

**Ways to earn (not trading)**
- **Expiring business-radio licences for two-way radio dealers** (FCC
  ULS weekly Private Land Mobile file, free): licences expiring within
  180 days, and lapsed ones inside the 2-year grace period, which cannot
  legally operate until renewed, by county. Dealers charge ~$150-440 a
  renewal; sell at $49-99 a month a territory. Legal: CAN-SPAM, and
  dealers must not send notices that look like the FCC's (the FCC warns
  about third-party renewal notices). First test: a free county sample to
  20 dealers, then $49.
- **401(k) plans nearing the audit line, for plan-audit firms** (Labor
  Department Form 5500 data, public): plans at 80-120 participants (an
  audit is required from 100; a published fee for 100-499 is ~$13,000),
  plus plans that changed recordkeeper or auditor. A comparable lead tool
  is ~$105-200 a month. First test: 50 flagged plans in their state to
  20 audit firms.
- **New trucking companies, paid by factoring referrals** (FMCSA new
  authorities, public): a first-90-days checklist with referral links;
  programs pay ~$500 a truck up to $2,500 a carrier, or 10% of fees
  monthly. Legal: signed referral terms, disclosure, email only (TCPA
  limits calls and texts). First test: a month of emails, count funded
  referrals. The raw list is a commodity; the referral is the product.
- Dropped: aircraft and boat registration reminders (an industry known
  for misleading notices), Form D, H-1B and NPI lists (commodity feeds),
  federal award alerts (too close to the SAM.gov bid alerts).

No trading idea joined the Queue today: the testable ones are weak
(no costs, factor families that failed here) or need prices we have not
recorded.

## 2026-12-15 (scout)

**Venues**
- **Kalshi commodity "hit first", "when will it hit" and daily threshold
  markets** on gold, silver, WTI and Brent (`KXGOLDHIT`, `KXSILVERHIT`,
  `KXWTIHIT`, `KXBRENTHIT`, `KXWHEN{GOLD,SILVER,WTI}HIT`,
  `KX{GOLD,SILVER,WTI,BRENT}THRESHOLD`, first markets after 12-01),
  settled on Pyth. "Which price is hit first" has a closed-form barrier
  price from futures and volatility to compare against. Volume ~0 so far:
  a paper comparison only once books exist.
- **Kalshi emerging-market FX daily and hourly ladders**, 15 pairs incl.
  CNH, CNY, HKD, KRW, TWD, THB, TRY, ZAR, PLN (`KXUSD<CCY>AD/AH`, listed
  11-25..12-04), settled on Pyth. HKD is pegged and CNY banded, so hourly
  tails may be mispriced; check whether Pyth goes stale while the home
  market is shut. Books are tens of contracts.
- **Kalshi MLB fee multiplier back to 1** on 18 MLB series incl.
  `KXMLBGAME` (scheduled 2026-12-14; checked on `/series/fee_changes`).
  Any 2027 MLB backtest uses the full fee. For the site session: CLAUDE.md
  still says 0.5.
- **CME NBA team index futures** (launched 12-15, weekly and monthly,
  standard and micro), cash-settled on an index scored from official
  play-by-play. The scoring weights are unpublished; a sports index, not a
  stock index, so not excluded. Watch.
- **Polymarket US monthly US tornado count** (December 2026, created
  12-14), settled on NOAA NCEI (free history from 1950); the Storm
  Prediction Center's free daily preliminary reports show most of the
  month before close. Same shape as the public-data ladders: a forecast
  from free data against the price. Candidate for that record if .us
  lists it monthly.

**Research**
- **FedWatch leads Kalshi and Polymarket Fed markets by ~4 hours** (a
  crypto-data firm's newsletter, 2026-12-10). Mostly one meeting; FedWatch
  publishes about daily, so the lead may be timestamps. New evidence on
  Queue item "Kalshi Fed vs fed funds futures", not a new idea.
- **Contract rolls fake commodity-futures forecasting skill** (arXiv
  2612.04031): Sharpe ~3 on unadjusted active-contract prices falls to ~0
  on roll-free returns, 17 futures 2016-2023. A check for the CME trend
  Queue item: score on roll-free returns only.
- **Polymarket signals on 26,964 markets** (arXiv 2612.13723): buying
  where news had settled the outcome lost $23.4M net to false positives;
  following large positions +$7.8M, mostly the 2024 election. Evidence
  against the near-certain-contract and wallet-following ideas.
- **Weekend crypto volatility predicts Monday volatility** since late 2023
  (arXiv 2610.35702), 11-22% lower out-of-sample forecast error. A
  forecast only; could feed Monday Kalshi BTC pricing. Low-medium.
- Low: a sports win-probability model fitted to prediction-market prices
  (arXiv 2612.13313). Nulls: ML on BTC next-day direction (2612.18797),
  neural commodity forecasts (2612.14486), per-market momentum fitting
  (2611.15646).

**Traders** (public repos; to be checked, never trusted)
- **Kalshi econ-release favourites at 80-99c only where a free nowcast
  (Cleveland Fed inflation, Atlanta Fed GDPNow) puts them 3c+ higher**: a
  claimed +$6.73 per $100 on 141 bets over 340 releases 2021-2026, ahead
  in both halves, taker fees included; the same band without the nowcast
  lost ~$5. The band was picked after looking. Differs from the logged
  CPI-nowcast rules (buy what the nowcast calls cheap, rejected 12-14):
  this uses the nowcast only as a filter on favourites. **Joins the
  Queue** (below).
- **Kalshi weather favourites by post-only maker bid** (50-95c, evening
  before or morning of): +4.1-6.6% a contract claimed if filled at the
  bid, about zero at the ask; 2,316 quotes, 9 cities, 75 days; fee rate
  not given and the author calls bid fills optimistic. Fits our
  `wx-favourites-plan.md` finding (favourites won more than priced) as the
  maker form of the mirror trade; our p75 maker test showed queue
  position decides it. Folds into that candidate's forward check.
- Low: pregame bid 1c under Kalshi's mid on (likely) polymarket.com,
  +$8.70 per $100 on 676 games, no queue model, fees not stated; Kalshi
  tennis set-1 winner early in set 2, mined from 282 bet types, gone at
  2c more a share.
- Nulls: market making Polymarket 5-minute BTC (positive only with
  estimated rebates, loses at realistic latency); gaps between Kalshi's
  own Senate-control contracts average ~3.3pt, about the fees (supports
  the bracket-sums Queue item's "slow markets only").

**Ways to earn (not trading)**
- **Restaurant pest-citation leads for commercial pest-control firms**
  (city open data: NYC inspections codes 04K-04N had 775 restaurants cited
  in the last month; Chicago, SF, LA County similar). A comparable
  rat-alert product charges $299 a month a metro, $799 for five; it names
  no customers, so demand is unproven. Build a weekly territory list with
  repeat offenders flagged; ventilation citations as a second list for
  hood cleaners. Legal: each city's data terms, CAN-SPAM, nothing that
  looks like a health-department notice. First test: two free weekly
  lists to 20 NYC and Chicago pest firms, then $99 a month.
- **Energy-benchmarking non-filers for benchmarking consultants**
  (Chicago lists 542 covered buildings "Not Submitted" for 2023;
  Philadelphia, NYC LL84/LL97, Denver publish similar). Consultants charge
  ~$800 a building to benchmark and file. Owner lookup is matcher work;
  deadlines fall May-June, so build in winter. Check data lag (~2 years in
  Chicago). First test: 20 consultants, $99 a month or $10 a lead.
- **Tower-light outage alerts for tower-lighting crews** (FAA obstruction
  -light NOTAMs, flagging ones extended repeatedly, joined to FCC tower
  registrations for the owner). Repairs ~$450 a visit; the FCC has
  proposed $20,000 for an unmaintained light. FAA's API key is free but
  needs registration (not done). First test: count one month of outage
  NOTAMs, then a free regional digest to 20 crews, ask $49-99.
- **Funder lists for small nonprofits from IRS 990-PF grant schedules**
  (free e-file data): "foundations that funded groups like yours", by
  grantee-name matching. Paid grant databases run $219-349 a month, but
  free tiers exist. First test: 20 animal-rescue groups in one state, a
  free list each, then $29 a month.
- Weak: nursing-home deficiency alerts (CMS Care Compare) for
  infection-control consultants; no comparable price found.
- Dropped: NYC building-violation monitoring (crowded at ~$9-10 a
  building a month), new-RIA lead lists (sold at $2-6.60 per 1,000),
  Polymarket tax reports (tax tools already integrate it).

One trading idea joined the Queue today, at rank 3: Kalshi econ-release
favourites filtered by a free nowcast. Backtestable on free data (Kalshi
history, Cleveland Fed and GDPNow archives) with a fast verdict; the
favourite-longshot family alone failed here, so it is judged only on the
filter's added value against the unfiltered band.

## 2026-12-16 (scout)

**Venues** (market facts read from the venues' public APIs, 12-16)
- **Kalshi CPI-component index ladders** (`KXUSGASCPI`, `KXUSEDCARCPI`,
  `KXAIRFARECPI`, `KXOER`, `KXSHELTERCPI`, `KXCPINDEX`, `KXPOWERKWH`;
  first markets 2026-09-11, three settled months, never logged). The
  gasoline CPI ladder has ~285k contracts traded. Gasoline CPI should
  follow EIA's weekly pump prices closely, and the month's pump prices
  are fully known about two weeks before the release; decades of BLS and
  EIA history are free, so the forecast error can be measured and frozen
  as for home values. The fit is not yet measured. **Promoted to the
  Queue at rank 2.**
- **Kalshi weekly max wave height at 11 NOAA buoys** (`KXWAVEWAIMEA`,
  `KXWAVESFBAR`, `KXWAVENYHARBOR` and eight more; created 12-15, first
  week Dec 21-27). Settles on the highest valid reading in NOAA buoy
  data; Waimea has yearly files 2004-2025. Books are market-maker wide
  (4c / 85c), 0-600 contracts. A climatology-plus-wave-forecast price
  against the book, once books tighten.
- **Polymarket US Zillow city home values** (8 cities, created 12-15,
  settles ~2027-01-16 on the first print). The rules name the ALL-HOMES
  mid-tier SA index, not the single-family one Kalshi uses. Books empty
  (a 99c ask only). A second venue for the home-value forecast if books
  appear; it needs its own sigma on the all-homes file.
- **Kalshi busiest Christmas air-travel day** (`KXTSAXMASPEAKDAY`,
  ~124k contracts; Dec 27 at 74c). One settlement a year: no backtest.
- Low: Polymarket US ski-resort snowfall totals (68 events, settle on
  each resort's own report, empty books). Out of scope: equity perps on
  a US crypto derivatives venue. Not usable: a Kalshi gas-basis market
  that settles on paid data.
- Source worth a daily look: the CFTC's product-filings table.

**Research**
- **Kalshi beats the Fed nowcasts the day before a release** (a think
  tank's study, 2026-12-02, PDF read; not peer reviewed). Mean absolute
  error, Kalshi against the Cleveland Fed: headline CPI month-on-month
  0.085 vs 0.122, core PCE 0.036 vs 0.077 (both significant), core CPI
  0.076 vs 0.093. GDP against GDPNow is a tie (0.715 vs 0.722). So the
  nowcast filter in the Queue's econ-favourites item should add little
  outside GDP; noted on that item. Kalshi's weakest markets against
  their own scale: weekly jobless claims (52 events) and payrolls (38).
- **Weather, model blended with the price** (a public repo, README only).
  The model alone lost in 2026 (-1.5c, t -4.1). A price-plus-model blend
  on the 2026 holdout: evening highs +3.2c (t 4.3), evening lows +4.1c
  (t 4.9); its 10-day paper run lost on highs and made on lows (32
  trades) with 44% fills. Daily LOWS are the one untested piece of the
  weather family here.
- Midterms (an advocacy group's brief, PDF read): markets and a
  six-model consensus tied on accuracy; Kalshi favourites at 65c or less
  won 10 of 24. One night; next test 2027-28.
- Nulls: seven AI forecasters all lose to Polymarket on 506 midterm
  races (arXiv 2612.17741); the best public NBA model is worse than
  Kalshi's close on 1,556 games; seven hourly-bitcoin procedures all
  lose at 10bp (arXiv 2612.03609); crypto-ETF options flow does not
  predict weekend bitcoin (arXiv 2612.02319).

**Traders** (leads to check, never trusted)
- **Kalshi weekly jobless claims (`KXJOBLESSCLAIMS`): the print came in
  below the market's median, a day before the close, in 49 of 68 weeks**
  (2025-06..2026-12, a research page). No rule, P&L or fees; one regime;
  the median is interpolated from thin quotes; 8 settlements did not
  match the first release. With the study above calling claims Kalshi's
  weakest market, this is the next to promote: buy NO on the strike
  nearest the median a day out, at the ask with fees, on free Kalshi
  candles and first-release claims data.
- **Kalshi daily national gas price (`KXAAAGASD`): resting offers to
  sell YES in the last hours** (a public repo): +10.1c a contract on
  14,213 SIMULATED maker fills over 67 days, the survivor of 85 ideas, in
  a sample where gas mostly fell. A separate replication (258 events)
  finds no directional bias. Our own maker tests lost on fills; only a
  taker version (NO at the ask) would be worth scoring.
- Kalshi daily rain, buy NO (a public repo): +6.8c on a holdout, then
  its own pre-registered forward test lost 3.6c on 656 trades and was
  stopped. A null in practice.
- Low: Kalshi's weekly 30-year mortgage rate against a daily rate
  tracker (the weekly figure averages Thursday-Wednesday quotes); no
  rule or sample, and the study above finds that market tight.
- Nulls: a public-data model lost to Kalshi's CPI prices over 63
  releases; resting NO on Kalshi NBA props made +0.2c live against
  +1.65..2.93c simulated; no taker edge on 17,726 `KXBTC15M` contracts
  against a settlement-average fair value; Binance order-flow signals
  earn 1-4bp against 10-20bp costs.

**Ways to earn (not trading)**
Only three new candidates survived, and none has a proven paying
comparable for the exact product.
- **Vape-directory SKU watch (best; demand unproven).** About 14 states
  bar selling vapour products missing from a state directory. Online
  retailers, distributors and convenience chains upload their product
  list; we flag unlisted and newly removed items with the pull-by date.
  Wisconsin fines $1,000 a day per device with 21 days to clear delisted
  stock (revenue.wi.gov/Pages/FAQS/ise-vape-directory.aspx); Iowa's
  penalties start 2026-12-17, Tennessee's 2027-01-01. No matching tool
  found; a vendor blog describes it as manual. Data: state revenue
  department directories (Iowa confirmed as a PDF, updated monthly or
  more; Wisconsin nightly, format unchecked), one parser per state;
  product-name matching is our matcher's job. Legal: state data terms
  (not federal public domain), "the directory is the official notice",
  CAN-SPAM, and check the payment processor accepts vape-adjacent
  software. Risk: states email directory updates free. First test: parse
  IA, WI and NC, a free catalogue audit for 20 retailers and
  distributors, ask $49-99 a month.
- **California appliance-listing check.** Regulated products (wine
  coolers, ice makers, PCs and more) must be in the state Energy
  Commission's database before sale; 2026 settlements ran $10,844 to
  $497,325. No comparable product or price found. Bulk export is not
  confirmed and the site carries "authorized users" wording: read its
  terms first. An unsolicited "you are non-compliant" report can read as
  a shakedown, so audits on request only. First test: one category, 20
  sellers, a $299 audit or $99 a month.
- **Snowfall totals for snow contractors' invoices** (NOAA's National
  Snowfall Analysis, public domain, confirmed current). Per-inch snow
  contracts need a third-party total per storm per site. Crowded by one
  cheap, meteorologist-certified incumbent (from ~$200 a season), so
  never "certified" without a meteorologist. First test this winter:
  free storm reports for 20 small contractors in two metros, ask $99 a
  season.
- Dropped: NIH funded-lab leads ($1-6 per 1,000), HUD inspection-due
  lists (stale data), drilling-permit alerts for mineral owners (served
  at $29-129 a month), council-agenda alerts, unclaimed-property scans
  (contingency incumbents, fee caps), bank sign-up affiliate pages,
  nursing-home staffing leads (quarterly data), flood-zone leads (FEMA
  gives agents kits free), hemp and kratom registries (an add-on to the
  vape watch), construction weather-day reports (no US price found).
- Set aside after talking with the user (12-15/16): anonymous
  peer-to-peer money sending (unlicensed money transmission), bank-in
  stablecoin-out transfers (licences, reversal fraud, crowded), dead-NFT
  conversion (only the tax loss has value; served), creator metrics for
  advertisers (public stats are free, demographics need the creator's
  login, free verified media kits exist).

One trading idea joined the Queue today, at rank 2: Kalshi's gasoline
CPI ladder against a forecast from EIA pump prices.

## 2026-12-17 (scout)

**Venues** (market facts read from the venues' public APIs, 12-17)
- **Kalshi Coin Race, 15 minutes** (`KXCRYPTOLEAD15M`, first window
  2026-12-16 10:45 UTC). Five markets a window: which of BTC, ETH, SOL,
  XRP or HYPE has the highest 15-minute return. ~700k contracts on its
  first day, a median ~4,300 a window over 100 settled windows; touch
  sizes are tens of contracts. Settles on a 60-second average of paid
  index rates; free exchange minute bars are the proxy (HYPE's coverage
  unchecked). Priceable from the five coins' joint volatility and
  correlation, and our 15-minute recorders could carry it. No history
  yet: a candidate for recording, not a test.
- **Kalshi weekly SPR level** (`KXSPRLVL`, since 2026-10-07, 11 weeks
  settled, ~60k contracts). Settles on the SPR row of EIA's weekly
  petroleum report, free weekly from 1982. Next week's ladder centres
  ~4M barrels below the last print. The Energy Department publishes its
  sale and exchange delivery schedules, so the weekly change may be
  close to known in advance (unchecked). The cheapest new item to check:
  do the published schedules predict the weekly change, and does the
  ladder already price it? Siblings: commercial crude stocks
  (`KXEIACRUDEW`, ~166k contracts) and mortgage applications.
- Polymarket US FAA ground-delay-program counts by airport and month
  (certified 12-16, not listed); base rates from the FAA's public
  advisories archive, depth unchecked.
- Kalshi HKMA base rate (`KXHKBASE`, listed 12-17): set mechanically from
  the Fed range, so a near-copy of the January Fed decision; priced in
  line with it today. Nothing at the mid.
- Polymarket US daily 10-year Treasury ladder (`TENYC`, created 12-11):
  empty books. Low: LMArena score thresholds, peak El Niño index,
  KenPom ratings, ForecastEx crypto prices (same shape as `KXBTCD`).

**Research**
- **Kalshi's econ ladders show no favourite-longshot bias** (Diercks,
  Katz and Wright, revised 2026-09-20, ECB conference version; the
  February FEDS version was logged earlier). Headline CPI, core CPI,
  unemployment and the Fed rate, 1 and 28 days out: price bins are
  calibrated (p 0.10-0.57). Buying YES loses ~8c on CPI and ~7c on
  unemployment, neither significant clustered by event; fees likely
  excluded. For the Queue's econ-favourites item: the plain band is
  fair, so a profit must come from the filter alone. The same paper
  finds Kalshi right the day before every FOMC meeting, so on the
  Kalshi-vs-fed-funds-futures item the futures are the likelier biased
  side.
- Kalshi beat every poll-based forecast in its first month of 2024
  election contracts; none would have made money against it (arXiv
  2610.28277). A null for a poll model in 2027-28.
- Polymarket's longshot bias flips sign with grouping: buys under 10c
  lose 6.3c with contracts weighted equally but gain 4.1c grouped by
  parent event; absent in Sports (arXiv 2609.12878, 588M trades). Group
  by event in any favourite or longshot test.
- LLM nowcasts of 16 US releases beat the consensus on housing and
  activity data only; simulated bets paid only on GDP (arXiv
  2608.30110). Housing releases are where a forecast might add.
- Not found: any measured fit of gasoline CPI to EIA pump prices (only a
  2013 BLS note), so today's sprint measures it.

**Traders** (leads to check, never trusted)
- **Buy the Kalshi weather favourite at the ask** (the mirror trade in
  `wx-favourites-plan.md`, never planned): one public repo claims +2.2%
  on stake over 1,179 out-of-sample trades at 15c-or-under and 85c-or-over
  where the bias exceeds 2 points after fees, mostly weather; a second
  finds the bias (16,350 bins, z 5.3) but smaller than half-spread plus
  fee in 7 of 8 price buckets. Ours to settle with our own fixed plan,
  scored only on dates after 2026-11-30.
- CME 2-year Treasury futures timed by the yield's gap to a Taylor-rule
  rate: Sharpe ~0.33 net against 0.36 for holding, 1987-2026, leaning on
  2022, with the neutral rate picked after the fact. Weekly signal log
  public. Below the CME trend item; worth scoring only on its forward log.
- Kalshi Treasury-yield ladders missed by more than "yesterday's yield"
  (median 4.0bp against 3.0bp, 77 days, a research page); the daily
  10-year market stopped listing after 2026-07-01. Weak: few days, thin
  books, no rule.
- Low: BTC/ETH breakout past the previous day's range, +0.09R on ~650
  trades with an interval touching zero; nothing on FX majors.
- Nulls: Kalshi snow and ERCOT peak demand beat both public forecasts;
  daily WTI thresholds negative against a calibrated forecast; Kalshi
  CPI and GDP calibration correction failed out of sample on 181
  releases; GFS-ensemble weather negative at every threshold on 10,817
  signals. For the Polymarket US tornado item: 10 monthly counts would
  have settled differently on preliminary than on final figures.

**Ways to earn (not trading)**
- **IRS disaster-deadline alerts matched to a tax firm's client ZIPs
  (best; season fits).** Small CPA and enrolled-agent firms upload
  client ZIPs plus their own client codes (never names); when the IRS
  postpones deadlines for a county we email which clients are covered
  and the new date. Demand: a tax-software user forum asked for exactly
  this in 2025 with no product answer; a large tax suite has preparers
  type relief dates by hand. No paid comparable, so price unproven
  (~$99 a season). Data: IRS relief announcements (HTML, a few dozen a
  year) plus FEMA's disaster declarations (CSV, refreshed every 20
  minutes); public domain. "Not tax advice". First test: 20 firms in FL,
  TX and CA, free January to April 15 2027, then ask for next season.
- Heat and smoke alerts with a daily log for outdoor crews in CA, OR
  and WA (weather.gov and AirNow, free). A small incumbent sells it at
  ~$49 flat; never claim "compliant". First test May-June 2027.
- Electronics brand-registration check for refurbished-electronics
  sellers (~25 states bar selling unregistered brands): the vape
  watch's matcher on brands. Only if the vape test works; demand weaker.
- For the site session, small: an IBKR-owned event-contract exchange
  with an affiliate program; payouts and data terms unchecked.
- Dropped: ERCOT peak alerts (free from retailers), patent-lapse watch,
  stormwater-permit leads, lightning-by-address (precise data is paid),
  mine-safety citations, flood determinations; from memory and
  unchecked: housing-subsidy expiry lists, DMCA agent expiry, new
  candidate leads.

One trading idea joined the Queue today, at rank 2 (now rank 1: today's
sprint closed the gasoline CPI ladder): Kalshi weekly jobless claims, NO on the strike nearest the market's median a day out
(flagged 12-16).

## 2026-12-18 (scout)

**Venues** (market facts read from the venues' public APIs, 12-18)
- **Kalshi Arctic sea-ice winter maximum** (`KXARCTICICEMAX-27APR01`,
  12 strikes, 12.4k contracts, books 1-4c wide). YES if NSIDC's daily
  Arctic extent tops the strike on any day Dec 18 - Apr 1. NSIDC daily
  extent is free from 1978. A rough read (not a model): extent on Dec 16
  was 11.10M km², near a record low; adding each winter's Dec-16-to-max
  rise (2006-25) gives ~60% for 14.0, ~15% for 14.2 and ~10% for 14.4,
  against asks of 74c, 59c and 28c. One settlement a year, so a fixed
  forecast and a single priced position, not a strategy with a verdict.
  The 2026 rows come from a different satellite (check for a source
  break). Sibling: the September minimum (`KXARCTICICEMIN`); Polymarket
  US filed sea-ice contracts with the CFTC on 12-17.
- Polymarket US filings of 12-17 (not listed yet): sea-ice extent,
  accumulated cyclone energy, tropical cyclone counts, USGS earthquake
  alert and shaking contracts, a Fed emergency-cut market. All settle on
  free government data with long histories; watch for listing.
- Kalshi Hong Kong ladders (12-15..17): private home resale index
  (`KXHKHOMEPRICE`, first print, closes 12-28; a weekly private index
  may nowcast it, fit unmeasured; no volume), CPI (`KXHKCPIYOY`, 3.3k
  contracts), unemployment and GDP (no volume), Cathay and HK Express
  load factors and MTR ridership (mostly 1c/99c). Too few settlements.
- Low: a daily ladder on a polling average of presidential approval, a
  New Jersey gas ladder, an Iowa bird-flu market, a 2-year Treasury
  ladder, foreign GDP and unemployment ladders (all Polymarket US, empty
  or one-sided books); AI-capability index markets (long-dated); thin
  local snowfall and rain markets. Polymarket US 5-minute to hourly
  up/down markets now cover gold, silver, WTI, natural gas and more
  coins. No new non-equity CME, Coinbase or Kraken product.

**Research**
- **Kalshi's CPI ladders put too little weight on the outer strikes**
  (two papers). A journal paper (Int. Rev. Econ. & Finance 110, 2026,
  full text): on 45 headline-CPI releases 2022-26 the 10-90% band held
  the print 66.7% of the time against 80% (p 0.025), with prints landing
  above the median (mean PIT 0.60); mostly 2022-23, and since 2024 74%,
  not significant. arXiv 2606.30040: one hour out, a bottom-third bin
  priced at 0.000 happened 7.7% of the time, and Kalshi's core-CPI error
  is no better than a 6-month moving average. No fee or trading test.
  For the Queue's jobless-claims and econ-favourites tests: record where
  the print lands in the whole ladder, not only against the median.
- Polymarket's flu and measles markets lost to simple models (arXiv
  2605.11220): a blend with the CDC's FluSight ensemble put zero weight
  on the market; ARIMA beat measles every month; 7.8% of probability sat
  on already-impossible bins two weeks out. Volume $15-25k a week.
  Usable only if a US venue lists these.
- The prediction-market vs FedWatch gap is mostly measurement: FedWatch
  prices the rate path, the venues one meeting; three 2026 holds closed
  within 1c the day before (a data blog, 2026-05-21). For the Fed Queue
  item: derive per-meeting odds from the futures ourselves.
- Crypto pairs: Sharpe 0.69 a pair out of sample on 229 cointegrated
  pairs, 2021-24, thresholds tuned by a genetic algorithm, fees unclear
  (Quantitative Finance 26(5), 2026). Weak support for ETH/BTC.
- Nulls: copying profitable Polymarket wallets (arXiv 2610.34754; live
  -$3.04 on 20 buys); eight LLMs lose to market prices on 4,865 rows
  (arXiv 2612.19068); Polymarket's top markets miss by 0.03 a week out
  (arXiv 2610.37669); linked-outcome arbitrage on the global venue was
  $1.12M in total, taken by a conversion tool (arXiv 2608.00666); the
  BTC/ETH implied-volatility premium fell to about zero in 2024-26 (a
  personal research page), which keeps options selling closed.

**Traders** (leads to check, never trusted)
- **USD/JPY short after the 09:55 Tokyo fix** (a public repo): sell at
  the fix, buy back by 10:25 or 11:00; +1.59 pips a trade net of broker
  spread and slippage, t 2.77, 2016-2026-09. Red flags: ordinary days do
  it too (t 3.41), it is one of 108 variants tried, and the exit was
  picked after looking. It is the other half of our Gotobi record (long
  03:00-09:55, which also works on ordinary days and has faded to about
  zero in 2024-26); the repo's own Gotobi replication enters at 00:55.
  Free on the minute bars we hold. **Promoted to the Queue at rank 3.**
- Kalshi NFL player props, buy the under at the ask (a public repo):
  +13.9% on 376 buys, rushing-yards unders +44% on 83. One half-season,
  ~50 cuts before choosing, 3 games of paper trading, and the book filter
  needs paid odds. A price-only version (NO on every rushing-yards prop
  ~2 hours before kickoff) is testable on free Kalshi history.
- Kalshi tennis, buy the late-match leader at 90c+ (a public repo): 136
  paper trades at 94.9% against an 87.9% break-even after fees, 68 after
  the rule was frozen; about 22 strategies ran in parallel, paper fills
  only. Our late-favourite tests failed in other sports.
- Kalshi mention markets, a per-word base rate against the first hour's
  print: forward test running since 11-10; entry at a print, not the ask.
  Watch their result; the family is logged as bias real, edge not.
- Nulls: long-only crypto trend on Coinbase, pre-registered over 20
  folds (best of 11 beat benchmarks in 35% of folds); a forward Kalshi
  non-sports maker test (-0.57c inside the spread, +0.34c joining, t
  1.06); Rotten Tomatoes markets against the live score (-7.3c on 152
  films); G10 rate-differential signals were look-ahead (the author
  says so); CME bitcoin weekend gaps stopped with 24/7 trading
  (unchecked); a 15-minute crypto edge that was a 9-second-stale feed;
  Polymarket insider-wallet scores (global venue); crypto pairs that
  only work after dropping bad coins.

**Ways to earn (not trading)**
- **Recalled-product check for second-hand sellers (best).** eBay,
  Mercari and Facebook sellers, bin and liquidation stores, and kids'
  consignment shops upload or connect inventory; we flag items matching
  a CPSC recall. Reselling a recalled product is illegal, and CPSC says
  it sent its 100,000th takedown notice this year. Comparables: an
  appliance-recall check for home inspectors at ~$7-10 a report with
  3,600+ users (forum reports); a $19-a-month Shopify recall app whose
  listing is now gone. CPSC recalls are public domain with a free API;
  the matching is our matcher's job, 2-3 weeks. "Not a CPSC
  determination", never look like a CPSC notice. First test: a free
  stock check for 20 consignment or bin stores, then $19-29 a month or
  $5 a check. (Vehicle-recall checks for car dealers were dropped 12-13;
  this is consumer products.)
- NLRB union-petition digest for management-side labour firms and
  consultants: ~270 petitions a month, public domain, scraped (no
  export); a large law firm runs a tracker in its client portal; no
  priced digest found. 1-2 weeks; first test two weeks free to 20 firms
  in 3 regions, then $99 a month.
- Dropped: Global Entry slot alerts (crowded, ~$25), wage-determination
  alerts (free from SAM.gov), FDA import alerts (free weekly email),
  CFPB complaint benchmarking (commodity scrapers), pharmacy
  reimbursement appeals (served; a solo attempt was archived), Schedule
  A lawsuit alerts (free case search exists), Florida open-permit
  searches (no bulk records), mining-claim alerts ($6 a month apps),
  heating-oil degree-day planning (crowded), Florida condo-inspection
  leads (engineers mine it already); from memory, unchecked: hunting
  draw-odds tools.

One trading idea joined the Queue today, at rank 3: USD/JPY short after
the 09:55 Tokyo fix, on the minute bars we hold.

## 2026-12-19 (scout)

**Venues** (market facts read from the venues' public APIs, 12-19)
- **Kalshi USD/ARS "CCL" rate at month-end** (`KXUSDARSCCL`, listed
  12-18): settles on the AL30 bond's peso close over its dollar close
  (the Buenos Aires exchange bulletin, then BYMA). Bonds, not stocks.
  Three events (Dec 30, Jan 29, Feb 26), eight strikes each from 1,575
  to 1,925, quotes of 100 lots 10-20c wide, no volume yet. Spot 1,748 on
  12-18; the Jan 1,775 strike was 47/57c. A free daily CCL history from
  2013 exists, but it may not be computed as the AL30 ratio (check
  against BYMA closes). Three settlements, so a fitted drift and
  volatility and a forward paper record, not a backtest verdict.
- Kalshi Hong Kong home sale agreements (`KXHKHOMESALES-27FEB02`):
  January's count of sale agreements lodged with the Land Registry; free
  monthly history; 7 strikes, books 10c wide, no volume. Agencies
  publish counts during the month, which may nowcast it (unchecked).
  Monthly, so a forward record only.
- Kalshi ski-resort closing dates (`KX*CLOSE`, ~18 resorts, 12 new
  12-18): most of the price sits on the scheduled date (Alta before Apr
  26 at 92/99c); the only edge is extensions, testable against past
  closing dates and free SNOTEL snowpack. One settlement a resort a
  year.
- Kalshi Hong Kong Lunar New Year peak mainland arrivals
  (`KXHKLNYVISITORPEAK`): YES above 212,292 (the 2026 peak) on any day
  Feb 5-13, 74/84c, no volume; 2024 and 2025 peaks were ~186k, October
  Golden Week peaks rose 19% in 2026. Free daily data from 2021. One
  settlement: a single bet, not a strategy.
- Watch: a CFTC filing for Kalshi Mexico cumulative sugar production
  (12-18, not listed); the weekly harvest reports are free with years of
  history, so a cumulative total is mostly known before close.
- Low: Hong Kong negative-equity mortgages (settles once, books 20c
  wide); Polymarket US filings for drought, drug-approval and vote-count
  contracts; award-show and supercross series; assorted one-offs. 26
  new Kalshi company revenue and earnings-date series and the week's
  CME, Coinbase and Bitnomial stock perps and futures are excluded
  (no stocks). Polymarket US's 831 new events are all new dates of
  families it already lists.

**Research**
- **USD/JPY fade from the 09:55 Tokyo fix to 15:00, on settlement days
  only** (a public repo, a different one from 12-18's; pre-registered
  as 1 of 4 tests, but about 60 studies ran in two days): +0.148R net a
  trade (~2.9 pips) on 771 trades, t 2.74, 2016-26, 8 of 11 years
  positive; 2010-15 +0.131R, t 2.45. Ordinary days lose (-0.063R), which
  contradicts the 12-18 repo. Breaks even at ~3.7 pips round trip. A
  linked six-cross replication on 2005-09 fails at cost. **Folded into
  Queue item 2** as its one extra pre-set exit (15:00), with settlement
  days scored against ordinary days.
- A strategy-research site, Gotobi long 03:00-09:55, 5-minute bars
  2010-26: USD/JPY net 8.1 pips a trade in 2010-17 and 2.5 in 2018-26,
  losing in 2023, 2024 and 2025; EUR/JPY 6.6 and 4.4. Ranks at the 100th
  percentile against 400 random-day placebos in every cell. Fills five
  minutes late cut USD/JPY 2018-26 to 0.25 pips. Its post-fix fade made
  money but ranked only at the 79th percentile against random days. A
  trading blog (tick data, optimised 2019-22, tested 2022-26): entering
  9 hours before the fix held (profit factor 1.36, 283 trades), 4 hours
  before failed (0.79). For our Gotobi forward record: a candidate
  EUR/JPY leg and an earlier entry, to be pre-set before any reading,
  and any live version needs a resting entry, not an alert.
- The academic case for the fix pattern is Krohn, Mueller and Whelan
  (Journal of Finance, 2024): the dollar rises into the Tokyo, ECB and
  London fixes and falls back after them, 1999-2019. Nothing newer.
- Moskowitz, Sabbatucci, Tamoni and Uhl, "Nonlinear Time Series
  Momentum" (SSRN 5933974): S-shaped weights that damp extreme trend
  signals beat linear ones (Sharpe 0.84 vs 0.70, 55 futures 1980-2024,
  function fitted on data to 2000); 2015-24 not significant for either;
  no modelled costs; rolled front-month prices. For Queue item 4: the
  S-shaped weights as its one pre-set variant, on roll-free returns.
- Bartlett and O'Hara (SSRN 6615739, 41.6M Kalshi trades 2021-26):
  makers earn 1.91c a contract gross on single-name markets and 0.82c
  on broad ones; takers buy YES 60% of the time while 31% of
  single-name markets settle YES, but selling YES on all of them gives a
  mean/SD of only 0.019 with large losses. No new trade for us: maker
  approaches have failed here.
- Nulls: funding-rate arbitrage across 26 venues (8 of 20 top gaps net
  positive, 8 days); BTC funding carry negative in 2025 and 12-month
  crypto momentum t 0.47 (arXiv 2510.14435). Both agree with our failed
  tests and keep the perp-spot item low.

**Traders** (leads to check, never trusted)
- Kalshi favourites at 80c+ seven days before close (a public repo):
  won 4.3 points more often than priced (interval 2.0-6.6) on 2,798
  markets in 627 series, 2021-26; last-trade prices, no profit computed,
  bounds added after the first look. *Known family*: favourite-longshot
  closed on Kalshi 12-12 (our political favourites lost, t -6.14);
  agrees with the weather finding that favourites won more than priced.
  No action.
- Bet against Kalshi NBA pregame favourites at 50-69c (a public repo):
  +$4.15 per $100 at the ask after fees, interval -$3.71 to +$12.26, on
  815 games; the band was formed after looking, p 0.83 after 41 tests,
  and the author rejects it. Only a 2026-27 out-of-sample look would
  count. Low.
- BTC long 22:00-24:00 UTC (SSRN 4081000, via a strategy database):
  ~+0.09% a day on 2015-21, hour picked in-sample, no costs, under a
  retail round trip. A free 2022-26 out-of-sample check on Coinbase
  hourly bars is cheap if a slot opens; low odds.
- Kalshi parlays (`KXMVE*`), buy NO at the bid (a public repo): 122
  trades, 85.2% won, +$497, self-reported, maker fills; YES under 10c
  settled NO 99.15% of the time on 194,718 markets. Adds to the
  12-03 parlay item; still needs a fill check on resting bids.
- A weekly-refit picker over 24 rules on BTC/ETH 4-hour bars (Sharpe
  1.20 ±0.64, settings chosen from 108, parameters withheld, perps):
  not replicable; overlaps our crypto-trend record.
- Watch: a Kalshi favourite-bid forward test (first readout unrun), a
  Kalshi weather live-paper test (verdict due 12-27), the logged
  eBasketball item (130 paper trades, +2.2c, interval -4.35 to +9.18).
- Nulls: Kalshi earnings-mention markets (-2.4c out of sample, near
  stocks anyway); a Kalshi macro "insurance premium" (+1.7c, not
  significant); BTC funding carry (-1.52% after fees); futures
  positioning on gold, oil, euro and bonds; Polymarket favourites (~-1%
  after fees); an unverifiable Sharpe-3.8 commodity pairs claim; gold
  session continuation.

**Ways to earn (not trading)**
- **FCC ID check for marketplaces and high-volume electronics sellers
  (best; has deadlines).** An FCC order in force since 2026-10-13 makes
  online marketplaces show a valid FCC ID on new listings of radio
  devices, take "reasonable steps" to confirm it is in the FCC's
  equipment database, and have third-party sellers certify it; deadlines
  2027-03-01 (own stock) and 2027-06-01 (third-party); used devices and
  small sellers exempt. A funded compliance company documents such an
  API as "not yet available"; plain ID lookups are a commodity at
  ~$0.50 per 1,000, so what sells is matching listings to grants
  (our matcher's job) plus a Covered List flag and an audit trail.
  Grantee data is free; a bulk file of all grants is unconfirmed. 3-4
  weeks. "Not legal advice", never promise a liability shield. First
  test: a free 1,000-listing audit for 20 mid-size marketplaces and 20
  large-platform electronics sellers, then $199-499 a month.
- Study leads for independent clinical-research sites: a weekly digest
  of new industry Phase 2/3 US trials "not yet recruiting" or with few
  US sites, with the sponsor or CRO contact, from the free
  ClinicalTrials.gov API; a trials monitor sells for ~$1,000-1,300 a
  year. 1-2 weeks. Risk: sites may be chosen before registration (ask
  in the test). First test: 20 sites in two therapeutic areas, four
  free digests, then $49-99 a month.
- CARB parts check for performance-parts web stores: California fines
  online sellers of emissions parts with no Executive Order (settlements
  up to $1.7M, recent ones in 2026); match a catalogue to EOs and block
  California checkout for flagged SKUs. No comparable found. EO part
  numbers sit in PDFs, no bulk export (check the terms); 3-5 weeks. Say
  "EO found / not found", never "compliant"; audits only on request.
- Dropped: government surplus-auction alerts (cheap scrapers, ~$20
  alert sites), FDA 510(k) alerts (commodity), data-breach notices for
  plaintiff firms (served), insurance rate-filing alerts (licensed
  data), public-sector accessibility deadlines (crowded monitoring),
  March 1 telecom filings (overlaps the robocall watch), SNAP item flags
  (paid barcode data), new TTB permit leads (overlaps the label watch).

No trading idea joined the Queue today. Queue item 2 (USD/JPY after the
Tokyo fix) gained one pre-set variant: a 15:00 exit, with settlement
days scored against ordinary days.

## 2026-12-20 (scout)

**Venues** (market facts read from the venues' public APIs, 12-20)
- **Kalshi Mexico inflation, full month** (`KXMXCPICOREYOY`, listed
  12-19, volume 0; `KXMXCPIYOY`, logged 12-03, ~5,300 contracts, one
  settled event). Settle on INEGI's full-month annual rate; December's
  events close 2027-01-07, 8 strikes each (core 3.7% 43/53c, headline
  4.2% 50/62c). INEGI publishes the FIRST HALF of the month about two
  weeks earlier (December's on 12-23), free, with a long half-month
  history; in November the first half read 3.96% headline and 3.68% core
  against 3.88% and 3.65% for the month. Test: fit full month on first
  half over the history, freeze the error spread, price both ladders
  after each first-half print. 24 settlements a year, so a forward paper
  record, not a backtest of prices. Check that the listed source's figure
  equals INEGI's. **Promoted to the Queue at rank 2** (a day to build,
  months to judge, and the next print is 12-23).
- **Kalshi hourly bitcoin "how high / how low" touch ladders**
  (`KXBTCMAXH`, `KXBTCMINH`, from 2026-12-15; ETH and SOL versions
  empty). YES if any minute's trimmed mean of the index crosses the
  strike within the hour; 8 strikes $100 apart; a median 1,200-1,800
  contracts a window over ~108 settled windows a side. With no drift a
  touch is worth about twice the same-strike terminal contract
  (`KXBTCD`): 22-24c against a 12/35c quote in the hour read, so inside
  the spread. Free: Kalshi candles on both ladders. A day's test of
  touch quotes against twice the terminal mid; adjacent to the failed
  ladder and tail tests, low odds. Not promoted today.
- Kalshi Mexico activity ladders (nine series, 12-19, volume 0, 10-20c
  wide): annual and quarterly GDP, industrial production, retail sales,
  tourist arrivals, vehicle exports, remittances. All on first prints
  from free INEGI and Banco de México series. The annual GDP figure has
  three quarters known before it prints (from memory, unchecked). Too few
  settlements each; candidates for the public-data ladders record.
- Kalshi daily highs and lows for 10 foreign cities in °C (20 series,
  from 12-16; London, Tokyo, Seoul, Hong Kong and others): books 30-98c
  wide, ~1,400 contracts a day across all. Settles on a commercial
  weather figure, not the airport report; the gap is unmeasured. Wait
  for books to tighten.
- Low: a bitcoin "$30,000 before $60,000" race (one settlement),
  Charlotte monthly snowfall, French first-round department markets,
  political one-offs; Polymarket US factoring, robotaxi-launch and
  restaurant-list markets (empty books). 18 new Kalshi company series
  and the week's stock perps and futures are excluded (no stocks). No new
  non-equity CME, Coinbase, Kraken or Bitnomial contract.

**Research** (sports exchanges, after the 12-19 exchange-arb result)
- **Which side of a crossed market is right** (a betting-tool vendor's
  study, not reviewed; NFL 120 games and college football 1,067 games,
  2026 season, 12 books and exchanges; its price data is free to
  download). When two venues' prices cross, the Kalshi or Polymarket
  side beat the other venue's side against the closing price (NFL:
  +2.2 points against ProphetX and Novig, +0.5 against the sharpest
  book; no intervals, no fees taken out, exchange prices per whole
  minute, and the page does not say which Polymarket). Thirty minutes
  after a cross, the ProphetX offer was gone 35% of the time and Novig's
  21%, against 3% for Kalshi and 6% for Polymarket. For a two-leg bot:
  send the ProphetX or Novig leg first. A one-leg test (buy only the
  Kalshi or .us side of a cross, scored against the close after fees)
  is free on the published files.
- In-game, Kalshi leads the global Polymarket on ~80% of large NFL
  moves by a median ~7 seconds (a research club's summary of a fund's
  report, 282 games, 2025 season); that venue delays marketable orders
  ~3 seconds in live sports. Check whether Polymarket US does the same:
  a delay removes a live two-leg trade. Our recorder's 1-second bar is
  the floor.
- Arbitrage inside the global Polymarket's NBA markets (arXiv
  2605.00864, 173 games, one month, no fees then): 7 single-market
  episodes (median 3.6s) and 290 moneyline-against-spread episodes
  (median 16s in-game, 101bp); 77% could not place $100; $560 in the
  month at a $100 cap. The same answer as ours: size is the limit.
- Whelan, "Agreeing to Disagree" (2026, Betfair soccer 2022-24, 200,622
  matches): takers lose 2.5% pre-play and makers earn 0.6% after
  commission; late in matches takers on likely outcomes earn small
  significant profits and longshot buyers lose ~70% (size of the profit
  not read). The opposite sign to our two failed Kalshi late-favourite
  tests; whether those covered soccer was not checked. Kalshi's
  three-way soccer markets would be a fourth cut of a closed family.
- How long Kalshi-Polymarket gaps last (four practitioner logs,
  unreviewed, mostly the global venue, last prints): hours on
  season-long outrights (385 gaps of 2c+, median 4.5 hours, on two
  events), seconds on games (median ~9s; 96% closed within 30s; 3 of
  254 games had a gap after Kalshi's fee, at most $42 on offer).
  Outrights are the one part our 12-19 test did not cover besides
  in-play; capital is locked for months.
- Queue notes: Swanson, Wang and Wu (draft, 2026-10) find Kalshi's Fed
  contracts and fed funds futures co-move closely, 1c spreads at the
  money, no lead-lag test (item 7: no evidence of a gap). A frozen
  gold/silver ETF pair made a net Sharpe of -0.60 over 2018-25 (item 5:
  one more null). Nothing new on items 1-4, 6 or 8.
- Nulls: a one-hour, 10-game NBA check across three venues (none under
  $1 after fees); a ten-venue cross-listing paper that excludes sports
  (arXiv 2601.01706); abstracts only: real-money AI agents mostly lost
  on Kalshi (arXiv 2604.07355), learned market makers on Polymarket
  (arXiv 2610.26789), no public-lean shading in MLB prices (arXiv
  2609.06739).

**Traders** (leads to check, never trusted)
- **A live bot routing single +EV bets across Kalshi, Novig and
  ProphetX against a sharp book's fair price** (a public repo, real
  money at $10 an order since 12-04): closing-line value negative in
  every edge bucket over 240 games (-0.59c ± 0.20 under 0.5c of edge),
  best-venue replay -0.53c ± 0.25 on 177 games; paper P&L +$245 on 122
  trades, which the author calls noise. One variant, taking the bet only
  after the sharp book moved 2c+ toward the side in the last 3-15
  minutes while the exchange did not: +0.39c ± 0.32 on 60 games, one of
  eleven variants on eight days. Agrees with the board's own record that
  exchange picks lose after fees. The "steam" variant is testable on the
  sports scanner's saved scans (another repo's data; ask first).
- In-play cross-venue gaps (three public monitors, detection only): 7
  signals on one NFL Sunday at 2.6-18.6% after fees against the global
  venue (one late in a fourth quarter, likely a stale book; 24 phantom
  signals from one wrong pairing); on Polymarket US, 2 of 12,481 rows
  under $1, each for one scan, gone within 25 seconds, 0.2-1.2c on
  210-500 contracts. Nobody publishes fills. Our recorder
  (`sports-xarb-plan.md`) is the test.
- Polymarket US NFL long-shot props (safety, pick six, overtime and
  the like), NO against a sportsbook price (a public repo): no ledger;
  its resting-1c-bid side test filled 55 times in one game and lost all
  55. Favourite-longshot family, closed. Low.
- No published live ledger of a two-leg arb bot across Kalshi,
  Polymarket US, Novig and ProphetX exists that we could find. Venue
  notes from people trading them are in `sports-xarb-plan.md`.
- Nulls: 65 days of hourly Kalshi-Polymarket books (median gap 0.5c
  against ~2c to cross); 13 episodes in 69 hours on Fed pairs, none
  executable from the US; $20 locked in across 25,228 contract groups;
  40 of 4,391 sports pairs settled differently on the two venues in 7
  days (one monitor's count); 113,916 evolved Kalshi sports rules, none
  out of sample; real-money Kalshi ledgers (15 strategies, 6,849
  trades, -$76; liquidity rewards $20 against $36 of losses); a .us
  market-making paper lab (interval through zero); two FX repos and a
  crypto perps repo with nothing out of sample.
- Watch: the +EV bot's eleven variants; a Kalshi favourite-bid forward
  test (readout overdue); the Kalshi weather live-paper verdict (12-27).

**Ways to earn (not trading)**
- **VIN check for the new car-loan interest form (best; deadlines in
  weeks).** Lenders must file IRS Form 1098-VLI for every qualifying car
  loan with $600+ of interest, starting with 2026 interest: borrower
  statements by 2027-02-01, e-file by 2027-03-31, no transition relief.
  The form has the lender affirm US final assembly, and the IRS lets
  lenders rely on the VIN's plant of manufacture from NHTSA's free
  decoder (no key, 50 VINs a call; one live call returned plant country,
  weight class and body type). The credit unions' association told the
  IRS small lenders lack this data; one core system defaults both boxes
  to "yes"; filing vendors file the form but do no VIN check, and no
  such product was found. Build, 1-2 weeks: upload loan id + VIN +
  dates, get qualifies / does not / review with a dated decode per loan
  as the audit record. No names or SSNs. "Not tax advice; the lender
  decides." Risks: cores and filing vendors can add it cheaply, lenders
  buy slowly, the deduction ends after tax year 2028 (three seasons),
  and a VIN cannot show new against used. Price unproven (filing alone
  runs ~$1-3 a form). First test, first two weeks of January: a free
  file check for 20-30 credit unions under ~$500M (from free NCUA data)
  and 10 community banks, then $199-499 a season or 10-25c a VIN; go if
  5 send a file and 2 pay.
- US importer-status file for small customs brokers: a CBP interim rule
  effective 2027-01-05 (warnings only until 2027-05-05) makes every
  entry declare whether the importer is a US importer of record, with
  the broker verifying ownership (51% of 25%+ owners US persons) and
  keeping records five years; ~3,100 brokers, 60,000+ foreign importers
  affected. The brokers' association sued 12-11 to block it (response
  due 01-04). Build 3-4 weeks; data only partly free (state registries);
  holding identity documents is heavy for two people. Wait for the
  court; if the rule stands, a free name-and-address pre-check for 20
  small brokers, then $99-199 a month. Details from law-firm summaries,
  not the rule text.
- Weak: a banned-additive catalogue check for California food sellers
  (AB 418 from 2027-01-01; small penalties, public prosecutors only, no
  demand found).
- Update to the vape-directory watch (12-16): Hawaii's directory from
  2027-01-01, South Carolina's from 2027-02-01 (search summaries).
- Dropped: drug-tracing checks for small pharmacies (exempt to
  2027-11-27, served), CPSC certificate e-filing (served by test labs),
  clean-truck checks for freight brokers, supplement age checks,
  packaging-reporting apps ($15-19 a month exist), Texas food labels
  (enjoined), CFPB small-business lending data (2028, lenders only),
  beneficial-ownership filing (ended for US companies).

One trading idea joined the Queue today, at rank 2: Mexico's full-month
inflation ladders priced from the first-half print (a forward paper
record; the next print is 12-23).

## 2026-12-21 (scout)

**Venues** (market facts read from the venues' public APIs, 12-21)
- **Kalshi rainy weekdays and rainy weekend nights, by city**
  (`KXPRECIPDAYSWEEKDAYS`, 33 cities; `KXPRECIPNIGHTSWEEKENDS`, 34;
  opened 2026-11-26). One event each: the count of dates from
  2026-12-01 to 2027-06-01 with more than 0.01 inch at the city's
  airport, weekdays 9am-5pm or Friday-Sunday 5-10pm local. The payout
  is linear between two counts (Atlanta weekdays: $0 at 12 days, $1 at
  27), not yes/no. The deepest new books seen in weeks: 155,000 and
  121,000 contracts traded; New York weekdays 52.4c x 876 against 53.4c
  x 1,913, Cleveland 50.2c x 14,991 against 52.1c x 1,408. Source: a
  commercial weather feed and the NWS (terms PDF not opened). Priceable
  free: 20-30 years of hourly airport precipitation for the spread of
  counts, plus the count so far. But 67 markets settle on one day in
  June and weather markets here have beaten free forecasts
  (`scoreboard.md`), so a forward paper record at most. First check:
  does the settlement feed match the airport's hourly totals.
- **Kalshi Hong Kong suite** (created 12-15..19): monthly home sales
  (`KXHKHOMESALES`, Land Registry; 9,840 traded in a day), the HKMA base
  rate after each Fed decision (`KXHKBASE`, 10,539 traded, 74c x 22
  against 75c x 37), inflation (`KXHKCPIYOY`), unemployment, a home
  price index, negative-equity mortgages, rail ridership. The base rate
  is close to mechanical (it follows the fed funds target; formula to
  be read on the HKMA's site), so it can be priced off Kalshi's own Fed
  market. Thin so far.
- **Kalshi ski-resort closing day** (~40 series, `KX<RESORT>CLOSE`,
  12-17/18): the resort's last day of the 2026-27 season by its own
  site, as a "before <date>" ladder. Stratton traded 91,301 in a day
  ("before Apr 12" 58c x 2,498 against 59c x 2,665). Settles on a
  company's decision, not a public figure: watch only.
- Thin: `KXPAPER` (BLS paper price index, from 12-16; 984 traded,
  100-lot bids against tiny asks) and `KXCPIELECYOY` (electricity CPI,
  year on year, from 12-11; 144 traded, 10c wide), one more CPI
  component ladder like the gasoline one that failed 12-17.
- Polymarket US: new families with no real book (resort snowfall
  totals, snow days, daily peak wind at three airports, 2- and 10-year
  Treasury yield ladders, Canada GDP, Mexico and Japan unemployment).
- News only: a natural-gas perpetual at Coinbase Derivatives (US access
  unconfirmed); CME carbon-offset futures from 01-25. Nothing new at
  Kraken, Crypto.com, Gemini or ForecastEx.

**Research**
- **Crypto returns are right-skewed after strong uptrends** (SSRN
  7699882, 2026-11-19, abstract only): ten large coins, one-minute data,
  2017-2026; after an uptrend (signal-to-noise of the last 45 daily
  returns) the next 15-24 hours pay out-of-the-money calls about twice
  what they pay after a downtrend. Significant alone, only at 10% after
  the multiple-test adjustment, and the 24-hour effect is near zero or
  negative since late 2024. A companion (SSRN 7619639) finds rises lift
  bitcoin implied vol in uptrends. The US-tradable form would be Kalshi
  BTC ladders after uptrends; too weak to queue.
- **Who moves when football prices disagree before kickoff** (SSRN
  7804442, 2026-12-19, abstract only): ~1,000 top-five European league
  matches. Retail books close their opening gap to the sharp book by
  moving themselves; against Polymarket (global) and Betfair the sharp
  book does the moving. Closing accuracy is the same within 0.001.
  Polymarket moves ~2.4 points in its last 48 hours, less than its
  half-spread. No returns reported. Context for the exchange arbs: the
  exchange side of a pregame gap is not the stale one by default.
- **Updates to logged items** (each from an abstract, 2026-10..12):
  - Short before token unlocks (logged 12-01): a pre-registered study of
    30 retail perp rules for a tiny account finds it the only one that
    passes, +213bp a trade net on 486 trades, but 5 of the last 7 months
    lost and a placebo explains over half; the venue is closed to US
    accounts and US perps do not list the unlocking coins (SSRN 7745838).
    The other 28, including weekend gaps, liquidation cascades and
    wallet copying, show nothing after costs.
  - Low-volatility coins (12-14): funding costs the trade 0.24-0.32
    points a week and liquidations erase the rest (SSRN 7736138). Closed.
  - Kalshi CPI and GDP bucket biases (12-02, 12-18): four correction
    methods all fail out of sample on 181 releases (SSRN 7771381). Used
    in today's sprint plan.
  - Mention markets (12-10): YES sits 6.6c above the realised rate, but
    selling it at bid-side prices earned 0.11c after fees, interval
    through zero (SSRN 7746178).
  - Maker backtests on short BTC windows: on 12,777 five-minute markets
    a resting bid is reached within a minute 83% of the time, 2.335c
    through it on average; a directionless null gives 2.279c. The honest
    excess is 0.056c (SSRN 7602563). Fits our failed maker tests.
  - Order imbalance in perps (12-02): real (t 21) but smaller than the
    spread (SSRN 7780918).
  - Bitcoin digitals against the options smile (12-03, 12-14): gaps sit
    inside model error (SSRN 7682794).
- Nulls: Kalshi's weekly gasoline ladder beats the best pass-through
  model (median miss 2.5c against 4.5c on 571 snapshots, SSRN 7805402),
  agreeing with our gasoline CPI fail; the CME bitcoin weekend gap went
  away with 24/7 trading (SSRN 7546659). Nothing new in FX, rates or
  commodities.

**Traders** (leads to check, never trusted)
- **Kalshi player props on rungs the sharp book does not post** (a
  public repo with a public bet file). A paper scanner buys a Kalshi
  prop below a fair value taken from the sharp book. Where the sharp
  book posts that exact line it finds nothing (57 NBA bets, closing-line
  value +0.03c, -9.2 units). Where Kalshi lists a rung the sharp book
  does not, and the fair value comes from a count model fitted to the
  posted line, it claims +2.42c of closing-line value (t 5.4) and +43.4
  units (t 2.2) on 135 NBA bets to 2026-11-17, with the latest week
  weaker (+1.07c on 21). Earlier MLB paper record: 364 bets, +0.077
  units a bet, t 1.52, with one losing market dropped afterwards. Value
  is measured mid to mid, fees are not stated, and the author names
  picking the best-looking rung per player as the untested risk. The
  bet file plus Kalshi's public candles allow a free re-pricing at the
  ask with fees. **Joins the Queue** (below).
- **Kalshi NFL prop ladders are close to fair at kickoff** (two public
  repos and a picks site). Slope 0.958 (0.917-0.999) on 88,439
  contracts in 107 games; a recalibration traded walk-forward lost
  15.7% after spread and fee; selling cheap rungs lost 4-7c a contract;
  a published picks record is -2.9c a contract on 390 after fees. Two
  traps for any prop test: Kalshi's `occurrence_datetime` is kickoff
  plus 180 minutes (74% of one author's "pre-kickoff" quotes were
  mid-game), and filtering on final volume leaks the outcome.
- **A running paper ledger of Kalshi-Polymarket sports arbs** (a public
  repo): 338 crossings in 3.5 months at a mean +1.05%, $155 in all, 1-3
  contracts each, scans up to a minute stale and second-leg moves not
  modelled. Same size of prize as our log found. A separate
  pre-registered check found 0 of 74 Kalshi / Polymarket US moneyline
  pairs settle identically: a postponed game settles at a fair price
  after 48 hours on Kalshi, while .us waits two weeks. A rule for the
  arb bot (no pairs on games at risk of postponement), sent to the
  trader notes.
- In-play, Kalshi reprices an NBA basket ~3 seconds before Polymarket
  (59 games, last trades not quotes, tradability untested): more of the
  12-20 lead-lag evidence. A two-run paper test of quoting for Kalshi's
  liquidity rewards came out inconclusive then failing (net a quarter
  of the rewards), as our `mm-plan.md` found. Women's college
  basketball favourites at 80-90% did not replicate on 4,596 games.
- Still no published live ledger of a two-leg arb bot on the four
  sports exchanges.

**Ways to earn (not trading)**
- **SNAP restricted-item file for small grocers and convenience stores
  (best).** USDA has approved state waivers barring SNAP purchases of
  soda, candy and similar items; every SNAP retailer in those states
  must block them at the till and each state defines them differently.
  Live in 12 states; ahead: Nebraska 2027-01-01, Wyoming 02-01, Kansas
  and Missouri 02-15, Hawaii and Ohio 04-01. Most states publish no
  usable barcode list; the trade group counts 650,000+ products, and one
  chain reported 500 hours on one state's drink rules. The incumbent
  list costs a small retailer $100-400 a store a year ($1,000-4,000
  flat), read from its price sheet. Build: per-state rules over USDA's
  free branded-foods file (CC0, bulk, ~2 releases a year) giving
  "restricted in state X, and why" per barcode, as a file shaped for
  common tills, with diffs; ~$15 a store a month or a dealer licence.
  Never copy the incumbent's or a state's password-protected list.
  Disclaim: a good-faith classification, approved by nobody. Risks: a
  court vacated five states' waivers in June and the appeal is open;
  wholesalers or till vendors may push flags free. First test, 1-2
  days: classify from the free file and score against Arkansas's public
  list (kill under ~60% coverage); then a free sample file to 20
  independent grocers and 10 till dealers in KS, MO, WY, NE, OH.
- **Converter from the old IRS upload format to the new system
  (January-March window).** The IRS closed FIRE on 2026-11-19; from
  2027-01-01 IRIS is the only electronic route for 1099s and the like,
  no grace period, and the old fixed-width format is obsolete. Anyone
  whose accounting system still writes the old file is stuck this
  season (1099-NEC due end of January). One vendor charges from $249 a
  filing plus 28c a recipient; no stand-alone converter with a public
  price was found. Build: in the browser, old file in, IRIS portal CSVs
  out, split at the row cap, with an error report; nothing stored (the
  files hold SSNs). The customer uploads with their own IRS code, so we
  need none. $79-199 a file or season. First test, first week of
  January: a landing page plus 20 emails to small banks, credit unions,
  local-government finance offices and property managers; kill if fewer
  than 3 of 20 still have an old-format file and no plan.
- Certification-status watch for highway contractors: US DOT's rule
  (effective 2026-09-25) makes every state re-evaluate every certified
  disadvantaged business by 2026-12-24; one state's list fell 66%. Primes
  must check subcontractors against ~53 separate state directories; a
  comparable tool lists $199 a month. Weak points: state sites' terms,
  a free nationwide list exists, and goals are being cut. Test: 20
  estimators at mid-size primes, $99 a month.
- Weak: a foreign-content ratio calculator for solar and storage tax
  credits (a six-figure tax position; buyers will want a law firm).
- Dropped: CPSC certificate e-filing again (free government tool),
  pharmacy drug tracing (extended), Texas food labels (enjoined), hemp
  rules (unsettled), pesticide bulletins (the agency now emails them),
  tariff refunds (brokers serve it).

One trading idea joined the Queue today, at rank 4: Kalshi player props
on rungs the sharp book does not post, as a re-pricing of the public bet
file at the ask with fees.

## 2026-12-22 (scout)

**Venues** (market facts read from the venues' public APIs and the
CFTC's filings table, 12-22)
- **Kalshi FX perpetuals** (`KXEURUSDPERP`, `KXUSDJPYPERP`,
  `KXGBPUSDPERP`, `KXAUDUSDPERP`, first funding 12-03; `KXUSDCADPERP`
  12-04; CHF, BRL, MXN and EUR/CHF certified, still inactive). No
  expiry: marked to a Pyth spot feed, settled in dollars, a contract
  ~$1 of notional, funding once a day at 11:00 ET from the per-second
  premium (capped at 2%), Sunday 5pm to Friday 5pm ET; the filing says
  retail accounts may trade. EUR/USD 1.0689 x 2,432 against 1.0690 x
  50,000, $2.0M traded in 24 hours and $56.5M since listing, open
  interest $0.62M; USD/JPY $0.63M in 24 hours. Funding over the first
  19 days summed to +4.4bp on EUR/USD and -4.0bp on USD/JPY, zero on 10
  of the days. If funding stays near zero while the two currencies'
  short rates differ, the side that would pay carry on spot holds the
  perp almost free, and the other side gives its carry up. Not checked:
  the rate gaps, the fee (a third party says 12bp for takers, which
  would swamp a one-tick spread), margin terms. A place to run the
  Queue's USD/JPY ideas, and a worse place for the carry one if longs
  are paid nothing. First check, free: the public funding history
  against the overnight-rate gap, and the fee from Kalshi's own page.
- **Kalshi energy perpetuals** (`KXDIESELFUTURE`, `KXRBOBFUTURE`, first
  funding 12-10; `KXTTFFUTURE` certified 12-20, inactive). Marked to
  Pyth's constant-maturity one-month index. Diesel $0.64M traded in 24
  hours ($29.2M in all), RBOB $0.26M; one side of each touch is tiny
  (diesel 3.3620 x 0.84 against 3.3631 x 2,974). Funding should follow
  the curve's roll yield (an inference, untested): the older Henry Hub
  one paid longs 785bp in 36 days, while diesel and RBOB sit at zero
  most days with single -20bp days. Testable free: funding against the
  slope of the settlement curve.
- Kalshi Mexico, second batch (12-20/21): the average fixed mortgage
  rate (`KXMXMORTGAGE`, Banxico; strikes 0.02 apart on a figure that
  moves a few hundredths a month, so last month's value prices it;
  51c x 200 against 61c x 200, no trades), December light-vehicle sales
  (`KXMXAUTOSALES`, INEGI; 50 traded), consumer confidence, informal
  employment, fixed investment, FDI, debt to GDP. Maker quotes 10c
  wide; the listed source against Banxico's own figure is unchecked.
- Kalshi year-ahead US ladders (opened 12-22): productivity and unit
  labour cost for Q4 2027 and headline PCE for December 2027. Thirteen
  months out, 10c wide, no trades: watch for nearer quarters.
- Thin or empty: Los Angeles building permits and homeless count
  (settle 2028-29), Mexico earthquakes and hurricane crossings, 13 new
  city snowfall series with no events yet.
- Filed at the CFTC, not listed yet (unverified beyond the filing):
  Manhattan median asking price, rent and days on market from a listing
  site (January 2027); weekly gross per Broadway show (the trade league
  publishes grosses free each week); a weekly average of a West Texas
  gas price index; at other exchanges, annual layoffs and a crude oil
  strike contract.
- Nothing new: Polymarket US (3,410 open events swept), CME, Coinbase
  Derivatives (stock perps only, excluded), Kraken, Gemini.

**Research**
- **Kalshi game-winner takers, by price band** (an independent
  researcher's write-up, 2026-12-14; project page read, long report
  not): every Kalshi game-winner trade in 15 leagues, 2025-04 to
  2026-12, 299M trades on 23,142 games, start times from a sports
  site. Before the game, takers buying favourites at 50-80c lost 6.8%
  per dollar in 2026 after fees (interval -10.2 to -3.5), of which 3.44
  points is the favourite closing lower than it traded and the rest is
  fee and half-spread. Underdogs at 20-50c made +6.4% before 2026 and
  +1.5% in 2026 (interval -6.8 to +10.2). The closing premium is
  dollar-weighted only (-0.9% per game, not significant) and sits in
  the biggest games; both periods were explored before the plan; no
  raw data. Same family as the 12-19 "fade NBA favourites" lead, much
  larger, and no edge in 2026.
- **A timing trap in "late in the game" tests** (same source): a 3%
  late-game favourite edge was an artifact. Kalshi closes a game market
  2-26 minutes after the final whistle and the delay depends on the
  result, so "minutes before close" is not game time; on the real clock
  the trade loses 1-2%. Check: our late-favourite and halftime tests
  and the college basketball candidate must be timed on the game clock,
  never back from `close_time`.
- **Kalshi weekly post-count ladders against a running count** (same
  source, 2026-12-14; paper page read, technical report not): markets
  on how many posts a politician's account makes in a week. A running
  count plus a negative-binomial projection, trained 2026-02..05 and
  tested 06..12 on 25 events and 528 one-contract taker trades: +20.5%
  per dollar risked (interval +7.7 to +35.5, clustered p 0.005, 0.019
  after adjusting for 19 tests), fees inside a 3c entry threshold.
  First half +38.5%, second half +8.4% with an interval through zero;
  $55 in all; the plan was written after the test data; the author's
  other public-number families showed nothing. Same shape as our
  public-data ladder paper records. Checked on Kalshi's API 12-22:
  `KXTRUTHSOCIAL`, seven bands a week (under 60 to 160+), taker fee
  multiplier 1, this week's bands 1-2c wide with ~79,000 contracts
  traded by day three, settled on a public count page. **Joins the
  Queue** (below).
- FX: currencies sorted on their exposure to Fed surprises, split into
  policy and information shocks, ~5% a year out of sample 2009-2023 (a
  journal article, one recap line read; costs and t not seen).
  Cross-sectional FX, where our carry and trend tests failed.
- Natural gas: futures bought 1-4 months ahead and held to expiry are
  near unbiased, 1994-2024, but winter contracts earn 1.4-3.6 points
  less than summer ones (arXiv 2612.23919, abstract only, no costs).
  Small against gas volatility; one more reason to read the energy
  perps' funding by season.
- Low: daily headline sentiment per coin, long-short Sharpe 2.21 before
  costs (SSRN 7669918, one recap line); needs a news feed and altcoin
  shorts.
- **Updates to logged items:**
  - Gotobi and month-end FX (Queue 2, the Gotobi paper record): a study
    that locked 179 public short-horizon rules before testing found 34%
    positive after costs and four passes, each of which failed a later
    check, Gotobi and month-end FX among them (SSRN 7773300, 12-10,
    read secondhand). Weakens both; the Queue test keeps its bar.
  - Favourites a week out (12-19): 400 simulated resting bids, +7.6%
    after fees (interval 3.8-11.2), but 2024-25 alone +4.4% with an
    interval through zero; fills simulated.
  - Sports cross-venue gaps: Kalshi and the global Polymarket within 1c
    in 90% of matched minutes on 631 games, over 3c in 0.09%.
  - Multi-outcome sums (12-01): 43 gaps an hour on 577 Polymarket
    events, 4.6 left after fees and depth, $3.18 an hour (a data
    vendor's blog, via a digest).
  - Perp rule mining: of 8.56bn backtests on 134 perps, the 57,836
    rules that passed two periods made -0.010R on unseen 2025-26 (a
    thread, read secondhand).

**Traders** (leads to check, never trusted)
- **Novig publishes every executed trade, free and without a key**
  (verified from the venue's own data host, 12-22): a daily file of
  trades with millisecond time, market and outcome ids, league, cost,
  quantity, maker or taker, straight or combo, plus a markets file with
  open interest and daily prices; the 12-20 file is 171MB. Fill
  statistics for the arb bot without recording anything: how much
  trades, at what size, and how fast, per league and market type.
- **Novig, last hour before the start: rest a post-only bid 1c under
  the sharp book's no-vig price, pull on a sharp move** (a public repo
  with a pre-registration and a per-fill paper ledger). 3,994 paper
  fills on 940 games, 11-13..12-19, 12% of quotes filled; claimed
  +0.69c a contract against the sharp close. Settled: +$1,486 on $89k
  (+1.66%), but clustered by game the t is 0.38 (recomputed from the
  ledger by the scout), and with props it is -$124; totals -7.1%, props
  -5.1%. Queue position is assumed from the trade tape; needs a live
  sharp feed. Not a finding.
- **Kalshi parlay RFQs, quote the NO side** (a public repo, notes
  only): a replay of 533 quotes made +23.9c a contract assuming every
  quote is taken; live with real money, 888 quotes in six hours drew no
  acceptance and three days drew no fill. One operator only, but it
  counts against the 12-14 and 12-19 parlay leads: a retail key can
  quote, and nobody took the quotes.
- **+EV picks whose best price is at Novig do worse** (same repo, own
  models' picks, ledger not public): -1.40% on 4,951 against +2.90% on
  6,662 elsewhere (gap interval -9.0 to +0.5); NHL shots on goal -9.9%
  on 678 (t about -2.5). One census found Novig NBA prop books
  two-sided 2-59% of the time with 15-43c median spreads. For the arb
  bot: a prop arb whose outlier leg is Novig deserves a second read of
  the book.
- Venue facts for the arb bot, **read from the venues' own docs
  12-22**: Novig takers pay 0.03 before the start and 0.06 live on
  single-game markets in every league, "live" meaning the event is in
  play or delayed at match time; makers pay nothing; limits are per
  subaccount with `Retry-After`, and a per-IP filter answers 403 HTML.
  ProphetX: a submitted order comes back "inactive" and activation can
  take seconds in bursts; a fill-or-kill keeps partial fills and
  cancels the rest ~2 seconds after the last activity, so poll until
  open quantity is 0 before hedging; a resubmit is refused on
  `external_id`; crossing your own order cancels both; batches cap at
  20. **Unverified** (others' notes): Novig cancels resting pregame
  orders at go-live and refuses VPNs; ProphetX login refused one
  cloud's addresses; Kalshi player-prop series charge makers nothing
  while game lines do; the Polymarket US socket sends a full snapshot
  in every frame, 2,000 subscriptions a connection.
- Nulls: following Kalshi price moves loses after the fee (-5.3% on 852
  bets) despite positive closing-line value; Kalshi props against
  sportsbook consensus -1.5 to -5.8c, and 0 flags on 204 exact-strike
  NFL props (agrees with the 12-21 exact-line null); Coinbase spot
  against CME micro bitcoin basis, a frozen forward run, negative;
  weather brackets at 5c or less, buy NO, +0.74c on 3,536 taker trades
  with depth unmeasured (the logged favourites family).
- Still no published live ledger of a two-leg arb bot on the four
  sports exchanges; one public Kalshi / Polymarket US book-walking
  recorder has no report yet.

**Ways to earn (not trading)** (none beats the 12-21 SNAP barcode file)
- **Records-fee page and website check for medical and dental practices
  (best today).** A privacy-rule change published 2026-11-19 adds 45 CFR
  164.525: a practice that charges for copies of records must post a fee
  schedule on its website; effective 2027-01-19, comply by 2027-07-19
  (read in the rule text). The rule counts 575,275 covered firms,
  556,246 of them small; how many charge is unknown. Sell through the
  agencies that run practice websites: a form that writes the fee page
  with each state's copy-fee cap, and a scanner naming client sites
  without one. A comparable compliance tool lists $39 or $99 a month
  per office and does not work out the fees. Weak point: HHS puts the
  job at 15 minutes and will update its free model notice. Sell a
  template, take no patient data. First test: scan 200 practice sites,
  then offer 20 agencies a free report; kill if under half lack the
  page or fewer than 3 of 20 would pay.
- **Overtime figure for 2026 W-2s (January only).** Box 12 code TT must
  show just the federal overtime premium; forms are due 2027-02-01 (IRS
  instructions, read through a summary). A trade review found payroll
  systems that leave out bonuses or need figures typed in for pay run
  elsewhere. Build: hours and pay in, premium per worker out with the
  working shown, all in the browser. No stand-alone price found. Weak
  points: five weeks to the deadline, small errors escape penalty, and
  the employer must decide which hours qualify. First test, first week
  of January: a page plus 20 bookkeepers; kill under 3 of 20. Same
  buyers and week as the 12-21 IRS converter, so one mailing tests both.
- Weak: insurer-rate reports for independent practices (rate files are
  restructured from 2027-03-06, but a rival sells lookups at $99 a
  month and the data work is heavy); a SNAP stocking check (84 items;
  trade press says enforcement from 2027-02-11), which USDA says it will
  answer with a free calculator, so only an add-on to the barcode file.
- Dropped: HHS web accessibility (small recipients reportedly moved to
  2028). Seen, not checked: cosmetics ingredient bans, a Florida
  contractor registry, telemedicine registration.

**From the user (12-22)**
- A founder they met sells an options-income tool: the wheel, covered
  calls and long-dated call debit spreads on large technology stocks.
  The site publishes no strike, expiry, exit or stock-picking rule and
  no track record; ~2% a month is a stated target. Stock options are
  outside our rules, so nothing is queued. Offered to the user: a free
  check of Cboe's put-selling and covered-call indexes against holding
  the index, by decade, and a list of what to ask the founder for.

One trading idea joined the Queue today, at rank 3: Kalshi's weekly
post-count ladders priced from a running count.

## 2026-12-23 (scout)

**Venues** (market facts read from the venues' public APIs, 12-23)
- **Kalshi's currency perpetuals barely charge the interest-rate gap**
  (`KXUSDBRLPERP`, `KXUSDMXNPERP`, `KXUSDCHFPERP` live since 12-22; six
  older pairs since 12-03). The CHF filing says fair funding is the rate
  gap plus a small variance term, which a dated CME future already
  carries. Funding read by us 12-23: BRL, CHF and MXN 0 on their one
  payment; USD/JPY -3.8bp over 20 payments, of which -4.4bp was one day;
  EUR/USD +4.7bp; USD/CAD -5.9bp over 19; GBP and AUD about 0. Fair from
  futures (the scout's sums on last trades, secondhand prices): BRL
  longs pay ~2.0bp a day (~7% a year), CHF shorts ~1.25bp, JPY shorts
  ~0.8bp, EUR longs ~0.4bp, CAD shorts ~0.47bp. The trade is hedged, not
  a currency bet: hold the side the perp undercharges and offset it with
  the CME future. One 6L contract (~$17,600) at 7% is ~$1,200 a year
  before costs, only if funding stays near zero. **Fee, correcting
  12-22:** the filing (read by us) gives FX perps 0.56bp taker and 0.28bp
  maker for members who clear for themselves, which are institutions, and
  1.68bp and 0.28bp through a broker. Retail needs a separate invest
  account at Kalshi's own broker, Kalshi Prime LLC (help pages, 12-23), so
  the broker rate applies even though the user's account for ordinary
  contracts is direct. Weak: one payment on the new pairs, market makers have
  mostly priced CAD in, BRL's open interest was $5,600 and its best bid
  25 units, two margin accounts, no BRL micro known. **Joins the Queue.**
  Planned and started 12-25 (`perp-futures-plan.md`), with a first part on
  the metals: gold passed, the currencies are scored on 2027-02-08. Two
  points from the franc filing: funding is zero whenever spot lies between
  Kalshi's bid and ask, so a wide book undercharges; and once the variance
  term is counted, USD/CAD's funding is already about fair.
- **US measles cases in 2026** (`KXMEASLES-26`, also on Polymarket US):
  above 10,000 at 85/87c, above 11,000 at 17/19c. The CDC had 9,210 on
  12-17; its last three updates added 904, 885 and 1,382 (secondhand);
  one release is left, 12-29. A university's free county file summed to
  9,663 through 12-18 and has run 162-296 above the CDC. Last year
  settled on the last count of the year. The scout guesses low-to-mid
  90s for 10,000, a guess and not a model. One settlement, a few cents:
  not queued.
- Kalshi Philippines inflation (`KXPHCPIYOY-27JAN04`): the central bank
  publishes its own range days before the print, as in our Mexico
  record, but the range is 0.8-1.0 points wide on strikes 0.2 apart and
  the books are 10c wide. Forward record only, if ever.
- Kalshi European gas perpetual (`KXTTFFUTURE`, live 12-22): first
  funding -4.9bp. Joins the 12-22 funding-against-curve check.
- Filed 12-22, not listed: share of a state in drought (settled on the
  North American monitor, which draws on the weekly US map) and Mexico
  City reservoir storage (a daily official report).
- **Two CFTC final rules** (read in the Federal Register text, not every
  page). *Public interest determinations*, effective 2027-02-08: factors
  for blocking an event contract. In favour of listing: game results,
  point differentials, season and individual game statistics. Against:
  injuries, referee calls, single plays or pitches, fights, games below
  college level. Not retroactive to contracts already listed. The
  Commission restates that federal law preempts state law on its
  exchanges; courts are still split. *Data reporting*, effective
  2027-01-29: the exchange reports for retail traders who clear in their
  own name. Nothing here stops game-line or season-stat arbs.

**Research** (no candidate strong enough to queue)
- Currencies sorted on Fed-surprise exposure (journal version of the
  12-22 item): 5% a year, Sharpe 0.59, 2009-2023, concentrated on
  meeting days; costs unknown, abstract only.
- FX carry sorted on the trend in 10-year yields: Sharpe 0.25 net,
  1992-2023. Below our bar and a cousin of the failed carry test.
- Natural gas storage rule: net Sharpe 0.46, t 2.40, 2000-2026, but the
  combined book lost in 2024, 2025 and 2026, and deferred prices are not
  free.
- Kalshi calibration: one paper (arXiv 2612.37000) finds errors growing
  with horizon on 183 markets; a larger public study of 10,477 Kalshi
  contracts finds almost no bias and none by horizon. It warns that
  counting back from the actual close, or keeping only high-volume
  markets, creates false bias.
- **Updates to the Queue:** futures trend: long-short trend has decayed
  toward zero while long-or-flat holds up better (recaps), so write a
  long-or-flat version down beside it. ETH/BTC pair: two thirds of
  crypto cointegration findings fail a multiple-testing correction.
  Player props: closing-line value of +4.9% came with -4.9% realised in
  a football study (recap), so judge on settled results. Kalshi crypto
  perps: 39-48% of notional was fixed-size zero-fee volume (recap).

**Traders** (leads to check, never trusted)
- **USD/JPY after the Tokyo fix, two more public backtests** (Queue 1).
  One, on 689 settlement days 2010-2026: +2.74 pips a trade after the
  spread. From its yearly table the scout gets settlement days ahead of
  other weekdays by 2.46 pips, t 3.9, ahead in 15 of 17 years, but only
  +0.70 in 2010-15. The other: 704 trades, 2016-26, profit factor 1.81,
  with ordinary days losing. The 12-18 repo said ordinary days worked
  too, so settlement minus ordinary days is the figure to test.
- **Post-count ladders** (Queue): the first check is mostly answered.
  The week runs Sunday to Saturday, ET; replies count if the source page
  captured them; posts deleted by midnight do not (Kalshi's rules). A
  public mirror carries a time per post, but files re-posts under the
  original's time. The best of ~20 count models beats a plain average by
  only 2.3%. A sister rule on the global Polymarket made money buying NO
  and lost buying YES: score the sides apart.
- **15-minute coins, resting a bid on the 95c+ side** (a public repo,
  self-reported real fills): 4,458 fills 11-23 to 12-22, +$57.68 in all;
  losses rose from 5 in 2,112 to 16 in 2,346 in the second half, close
  to break-even. ~105 variants tried. Not queued.
- 15-minute bitcoin momentum taker (self-reported real money): 349
  trades, about +1.6c a contract, t about 1.1. A cousin of sharp-move.
- Real-money nulls: a +EV Kalshi system, -$2,004 on 1,983 trades and
  still negative without fees; 15-minute favourites at 90-93c, -$240 on
  993 trades; resting bids on 15-minute coins, -5.79c a contract on 207.
  Paper: a pre-registered NBA prop model lost to Kalshi's own prices
  (counts against the player-prop item).
- **Venue facts for the arb bot.** Polymarket US `bidDepth`/`askDepth`
  count price LEVELS, not contracts (its docs, and 9 of 9 books read by
  us 12-23); size at the best price comes only from `/book`. Its API
  taker rebate is stated through 12-31, so price .us legs at the full
  0.0695 from 01-01; an `Idempotency-Key` header on `/v2/orders` stops a
  retry placing a second order (best effort, its words); prices with too
  many decimals are rejected. **Game winners are being re-listed under
  names ending in `-v2`** (details in `sports-xarb-plan.md`). ProphetX's market-maker programme
  changes 01-05, so expect its depth to move. Unverified: Novig has a
  paper exchange on the same API with play money.

**Ways to earn (not trading)** (none clearly beats the 12-21 SNAP
barcode file)
- **Yearly water-quality reports for small private water systems
  (closest).** Revised federal rules apply from 2027-01-01, reports due
  2027-07-01 with a new summary page and wording (read in the rule).
  EPA's data: 49,342 active community systems, 22,496 private, 3,240
  records of undelivered reports, with contacts. Comparable services
  charge $299-1,499 a report, a state association $325-625. Build: public
  record plus lab sheet in, finished report and certificate out, ~$199.
  Weak: EPA's own report writer is free. First test: check whether that
  tool makes the new format in under an hour (if so, stop), then 3
  samples and 20 systems; kill under 3 commitments.
- **Quarterly document packets for HUD grant recipients.** From
  2027-02-01 covered recipients upload invoices, proof of payment and
  payroll backup for each draw (read in HUD's notices; HUD estimates
  30,000 respondents). No product found for it. Weak: HUD's own estimate
  is 16 hours a year, less than a yearly subscription. First test after
  02-01: ask 20 recipients how long it took; kill under 10 hours a
  quarter.
- Voucher inspection app for small housing authorities (new standard due
  2027-02-01; crowded, free checklist) and a wage-level check for
  immigration law firms (rule effective 2027-02-09; most of the value
  ends that day): weak.
- Dropped: PFAS labels, state leave laws, AI-decision notices, 401(k)
  auto-enrolment, EEO-1, telemedicine registration.

One trading idea joined the Queue today, at rank 2: Kalshi's currency
perpetuals against CME futures.

## 2026-12-24 (scout)

**Venues**
- **Kalshi rain markets made on request** (`KXRFQRAIN` total rain,
  `KXRFQRAINHOURS` hours with 0.01 inch or more; rules read by us in
  Kalshi's developer docs). Anyone picks a point in the lower 48 and a
  window of whole hours starting 6+ hours ahead, and asks for a price.
  Any member may answer, no approval needed; the best answer to arrive
  first is filled, and the answerer has 3 seconds to confirm. The asker
  pays the ordinary taker fee, the answerer nothing. It settles about two
  hours after the window on NOAA's radar-and-gauge rain grid (MRMS), so
  history is public. **Volume, counted by us from the full lists, results
  not read:** five markets on 11-20; 208,781 contracts in 4,859 markets
  closing 12-16, 88,908 in 2,917 on 12-21, 84,186 in 2,489 on 12-22,
  73,552 in 1,905 on 12-23, ~40 contracts a market. Busy, but lower than
  a week ago, not growing. Only 3-6% of the markets made ever trade. Why it might pay: a new market, one-off questions, and public
  weather models that already give a chance for any point. Why it might
  not: whoever answers now may already be good at it, and low confirm
  rates block an account. *Free first test, a day:* on settled markets,
  did the askers or the answerers make money after fees, by day and by
  the price's distance from 50c? If askers lose by more than ~2c, freeze
  a model from the public forecast archive and price live requests on
  paper. **Next in line for the Queue.**
- **ForecastEx moved its city temperatures off airport thermometers**
  (its notice 2026-279, read by us): since 11-23 they settle on an hourly
  NOAA analysis grid (RTMA) at one point per city. The scout matched that
  point to Central Park's reported high on 4 of 37 days, so a trader who
  thinks "airport" is pricing the wrong number. 88,470 contracts on 12-22
  (its figure). Interactive Brokers accounts only. *First test:* the grid
  files are public; does the price an hour before the close follow the
  grid or the airport? Our own finding that the market beats the national
  model blend counts against it.
- Kalshi hourly city temperatures settle on Kalshi's own index, a
  weighted average of several stations with its weights published (docs
  read by us); 24 settlements a day, a median 24,245 contracts an hour in
  New York; the public copy runs five minutes late (the scout's
  reading). Fast professionals sit here: not queued.
- Updates: funding on the currency perpetuals' second day is in the Queue
  item. ForecastEx's hourly bitcoin contract settles on the same index as
  Kalshi's `KXBTCD`, so the two can be compared directly (Interactive
  Brokers only). Kalshi pays market makers in six metals perpetuals from
  01-01. Novig's v2 API ends 12-31 and its fee dates are settled
  (`sports-xarb-plan.md`).
- Dropped: ForecastEx liquidity rewards, a 15-minute bitcoin exchange
  still on a waitlist, a US betting exchange with no launch date.

**Research**
- **Treasury futures at month-end.** Bond indexes lengthen once a month
  and index funds must buy. A 2019 paper (Table 8 read by us): 10-year
  futures +0.09% on the last trading day, +0.14% over two, +0.17% over
  three, 1990-2018, before costs; 5-year +0.12%, 30-year +0.27% over
  three. A second paper (ssrn 7601879, abstract): through 2024 the last
  day is 47% of the average month's return, part of it reverses, and the
  timing moved when the main index went from 3 p.m. to 4 p.m. pricing in 2021.
  A public practitioner test on zero-coupon bonds: up in 13 of 16 years,
  Sharpe 0.81 against 0.12 for holding, before costs. Logged once
  before in this file as a practitioner's post, never tested. Weak:
  public for years, small, and one trade a month judges slowly. **Joins
  the Queue at rank 1,** partly because its next trade opens at this
  month-end. **Tested the same day: FAIL,** t 1.97 against a bar of 2
  (`month-end-plan.md`).
- Follow the day's direction after extreme negative funding on crypto
  perpetuals (ssrn 7520320): +1.88% over 24 hours after up days, -1.74%
  after down days, 274 events. No costs, no holdout, and the signal may
  overlap the day it predicts. *First test:* our own funding files, with
  the return starting strictly after the funding print.
- Fade the 5 p.m. ET reopening gap in currencies for an hour (ssrn
  7356684): profit factor 2.63 net, but the best of 18 rules on the same
  data, at the minute when spreads are widest. We hold tick quotes that
  could settle it for USD/JPY.
- Updates, all from abstracts: neither Kalshi's 5pm bitcoin prices nor
  options were more accurate over 1,665 events (7542982: counts against
  our candidate row); of 11 signals registered in advance only trend
  survived, Sharpe 0.77 in 2023-26 (7553278); the Fed gap predicts the
  futures' errors (7536678); EUR/GBP/AUD pairs lost slightly (7630898);
  a 30-day trend rule on seven coins, Sharpe 1.41 against 0.70 net
  (7115459, in line with our own record); Kalshi's housing contracts are
  as accurate as its others (7569478).
- Dropped: opening-range breakout, daily bitcoin strangles, oil direction
  after the weekly inventory report.

**Traders** (leads to check, never trusted)
- **Player props off the sharp line: checked and taken off the Queue**
  (re-run by us on the public log; figures in `scoreboard.md`). The
  average looks good and the closing price says otherwise.
- **Simulated resting orders flatter by 2-4c.** One trader's real resting
  orders on Kalshi sports: +$3.04 on 1,756 contracts; live fills missed
  fair value by 2.3 points where the replay had beaten it by 2.0. Take
  2-4c off any resting-order backtest, ours included.
- **Rest on Kalshi, hedge on Polymarket US** (paper): -$14.49 on $100;
  11 of its 14 instant hedges had paired different games, or two players
  with the same name. Match props on game, team, player and stat, never
  on the name.
- Dropped: EUR/USD by hour of day; two NBA prop models (one registered in
  advance, 16,041 props, no edge); 15-minute coin favourites (paid
  93.24c, won 93.26%).

**Ways to earn (not trading)**
- **The 12-21 SNAP barcode file is much weaker** (sources read by us). On
  12-11 a federal judge blocked the purchase limits due on 01-01 in Iowa,
  Nebraska, Tennessee and West Virginia, after vacating five states' limits
  in June, and a class action asks the same for the other 18. A
  competitor sells weekly barcode lists for every state. Do not build it
  while that case is open.
- **Monthly sales-report builder for product sellers on the federal GSA
  Schedule (best today).** Every Schedule contractor must report every
  sale line by line each month, with maker and part number matching its
  approved catalog; a grace period runs to 2027-07-01 (GSA's page, read by
  us). GSA's inspector general says over 79% of the FY2026 data is
  unusable because the part numbers do not match (read by us). Paid
  already: a workbook at $299 a year that does services, not products
  (read by us), and $299 a month for contract upkeep that includes it.
  Build, 3-5 weeks: invoices and catalog in, GSA's upload file and a list
  of mismatches out, at $49-99 a month. ~12,000 contractors, 85% small
  (scout's figure; how many sell products is unknown). Weak: the grace
  period has already been extended once, an August audit calls fixing
  flagged data voluntary, and GSA's own form is free. *First test:* check
  one past month free for 20 product sellers, then sell the January
  report, due 03-02. Kill under 3 paying.
- **Sort business customers for California water agencies.** By 2027-06-30
  each urban supplier must put its business customers into 22 categories;
  the scout counts 258 of 373 under the target and 337,000 accounts left
  at mid-2025. One utility budgets $2.50 an account. Weak: mostly a
  one-off worth ~$0.8M in all, public buyers are slow, a consultancy has
  done 57 agencies and a state partnership is piloting its own. *First
  test:* 50 free addresses each for 20 agencies in January; kill under 3
  orders.
- Job titles to occupation codes for California's pay report (due
  2027-05-12, 23 categories instead of 10): free tools exist. Weak.
- Dropped: radio stations' public files ($19 a month already), drinking
  water reports (an association writes them for $195-295, which also
  closes 12-23's idea), opportunity-zone fund reports, exporters'
  ownership check, New York heating oil, web certificates, school-menu
  sugar limits.

**Our own error, corrected today.** The Tokyo-fix short was recorded as a
FAIL on 12-23 because our loader read HistData's summer days an hour
early. With the clock right it passes, at the real bid and ask too
(`tokyo-fix-plan.md`), and moves to a forward record.

One trading idea joined the Queue today, at rank 1: Treasury futures at
month-end.

## 2026-12-25 (scout)

**Venues**
- **Mexico prints Nissan's and Toyota's counts weeks before they do (best
  today; next in line for the Queue, for the sprint of 12-28).** Four new
  Kalshi ladders (`KXNISSANMXPROD`, `KXNISSANMXSALES`, `KXTMMXPROD`,
  `KXTMMXSALES`; opened 12-23, first month December) ask how many
  vehicles each built and sold in Mexico, and settle on the carmaker's
  own monthly report. Mexico's statistics agency (INEGI) publishes the
  same counts first. Checked by us on four months: 15 of 16 figures equal
  to the unit, the other one car apart (sales are the agency's Nissan
  plus Infiniti, and Toyota plus Lexus). Its full report came 17 to 20
  days before Nissan's in the three months we dated. For December it has
  come on January 9 three years running (January 11 this time), after a
  first report on January 4-6 that by its own notes covers sales by brand
  (next one 2027-01-06). So any quote left standing after the print is
  simply wrong. **Ceiling:** at the quotes shown now, taking every wrong
  side priced at 90c or less would make about $5,000 on $11,000 across
  the four. Weak: the quotes look like one market maker's, who may pull
  them at the print, or after one loss; 210 contracts have traded; money
  sits until the carmaker reports (late January last year). *First test,
  free:* the match over 36 months, then all four books every minute from
  01-05, counting only what was still on offer minutes after each print.
  At each print, message the user the agency's numbers and any price they
  make wrong; the first month may be the only one with stale quotes. Our
  no-stocks rule names stocks, equity perps and stock-index products, not
  unit counts; the user is told, and can object.
  **36 months matched, same day (counts only, no price):** three of the
  four are as good as certain. Nissan built and sold: equal to the unit
  in 36 of 36 months. Toyota sold: 34 of 35, once two cars apart.
  **Toyota built is not safe:** within one car in 31 of 35 months, but
  the agency's first figure was 10,337 short in January 2026, 1,176 in
  April and 2,667 in September, against Toyota's sheets as first
  published. The strikes sit 500 to 1,100 apart, so leave that ladder
  out. The agency came 16 to 26 days before Nissan every month, and on
  January 9 for December three years running.
  **Sales are out even earlier, and to the minute.** The agency's
  calendar has its first report on **2027-01-06** (sales by brand) and
  the full one on **2027-01-11** (production). On 12-07 its tables changed
  at 12:01:30 to 12:01:49 UTC, so expect 12:01 UTC, 7:01 in New York:
  `1_Venta_total_marca.xlsx` (sales) and `4_Produccion_veh_lig.xlsx`
  (production) under
  `inegi.org.mx/contenidos/investigacion/datosprimarios/raiavl/tabulados/`.
  Not seen on a first-report day yet; the backup is the dealers' and
  makers' associations, which post the same brand table about 14:00 UTC
  (amda.mx, "por marca"). Those first-day numbers equalled the final ones
  for both sales ladders in 12 of 12 months, October 2025 to November
  2026 (two months' posts not found). So both sales ladders are decided
  about three weeks before the carmakers report, and Nissan's production
  about two and a half.
  **The size on offer is large and may not last.** The ceiling above
  counted only the best price of each market. At full depth (07:29 UTC on
  12-25), everything wrong at 90c or less would make, for a count like
  last December's less a few percent, about $7,000 to $9,000 on Nissan's
  sales, $4,000 to $8,000 on Toyota's and $6,000 to $8,000 on Nissan's
  production, for $11,000 to $40,000 put in on each. But Kalshi pays
  makers $55 a market to quote these ladders from 12-24 to **12-27 05:00
  UTC**, and nobody has traded the Nissan ones at all. Read the books
  again on 12-26, 12-27 and 12-28: what is left once the reward stops is
  the honest guess for January 6.
- **Get paid for keeping quotes up on Polymarket US.** The
  exchange shares out daily pools among resting orders near the best
  price, "whether they fill or not" (its docs, rewards page and public
  list, read by us). Markets with no start time hold 1,090 pools worth
  about $39,000 a day, each split between one event's markets. **Read
  from the public books on Christmas Eve night, twice, minutes apart:**
  350 markets end two weeks or more away with a spread of 5c or less and
  a price of 10-90c. $200 resting at the best price on both sides would
  earn about $250 a day on the best 50 ($10,000 in all) and $140 on the
  best 25; the same picks paid 94% as much at the second reading. **An
  upper bound:** a holiday night, nobody reacting to our orders, an
  equal split between an event's markets, and no loss on fills. Why
  fills may stay small: those 50 traded a median of 44 contracts each on
  12-23 (counted from the exchange's trade file, prices not read).
  Against it: the same idea FAILED on Kalshi (`mm-plan.md`), where
  markets that ended cost more than the rewards paid; one jump can lose
  $100, 20 days of rewards on that market; pools are cut without notice;
  anyone faster can take the share. New here: these markets end far off,
  so a quote can stop before the answer arrives, the case that study
  left untested. The history is free, for ended markets too: every trade
  since 2025-10-29 and daily settlement prices on the exchange's site,
  and the best bid and ask by the minute from its public price history
  (checked by us, values not read). Past pools are not listed, so the
  share has to be measured from now on. **Joins the Queue at rank 1.**
  **Tested the same day: FAILED** (`us-rewards-plan.md`). It loses $6 to
  $7 a market a day after the reward, because prices jump past a resting
  quote about once a day; a program would have to dodge about 5 of 6 such
  jumps to break even. Two things above were wrong. The listing's end date
  runs 15 days past the date a market asks about, so "two weeks or more
  away" let in markets decided within days (362 pass by the right date;
  the best 50 were the same). And 31 of the best 50 ask who a UFC fighter
  meets next, which can be answered any day, so there was no "stop before
  the answer arrives" for them.
- **Kalshi concert-cancellation markets on request** (`KXRFQCONCERT`,
  `...P` postponed, `...C` canceled; rules read by us). Any larger show 7
  to 180 days out, settled on a public concert listing, same request
  rules as the rain markets. Counted by us, results not read: 503 made,
  28 traded, ~1,850 contracts in all. Too small, and whoever asks may
  know the show is selling badly. Watch.
- **Rain on request waits:** one idea joins a day, and it now stands
  behind the car counts above and the gold auction below. Since 12-24
  Kalshi charges more rate limit to an account whose price requests
  rarely end in a trade (a scout's reading).
- Venue facts for the arb bot (Novig's play-money exchange, what its reply
  codes mean, Polymarket US refusing orders older than five seconds) are
  in `sports-xarb-plan.md`. From 12-31 Kalshi's perpetual funding is
  exact to $0.000001 instead of cut at four decimals.
- **Two Turkish markets where a near-copy prints first** (a scout's
  reading; both new, 10c wide, about 200 contracts a side, no trades).
  Inflation (`KXTRCPIYOY`, closes 01-04): Istanbul's chamber of commerce
  prints the city's figure on the 1st; the two were 0.02 points apart in
  November but 0.34 apart last December, nearly two strikes. Electric
  car registrations (`KXTREVREG`, closes 01-14): the distributors'
  association counts first, but read 8% above the official figure in
  November, most of a strike. *First test:* 24-36 months of both pairs;
  drop inflation unless Istanbul cuts the survey's error by a third, and
  the cars if the ratio varies by more than 5%.
- **Registered mobile lines in Mexico** (`KXMEXPHONEREG`, closes 02-01; a
  scout's reading): settles on the regulator's latest published total.
  1c wide with 1,000 or more contracts at several prices, so whoever
  quotes it likely watches the same page. An hour's work: list the dated
  totals and extend the trend.
- Updates on logged items. Kalshi's broker rate on currency perpetuals
  falls to 1.40bp to take and 0.21bp to post once your own volume passes
  $100,000 in 30 days, prediction markets included (filing of 12-18, read
  by us). The rest are a scout's reading:
  Polymarket US has certified a near-twin of Kalshi's post-count ladders,
  not listed yet; Gemini's crypto markets take orders by API at Kalshi's
  taker fee, still thin; ForecastEx certified a US measles count, a twin
  of `KXMEASLES`.
- Dropped: season snowfall at three ski areas (4 contracts traded),
  hourly currency markets (almost no volume), year-long Mexican disease
  counts, home values and beef on Polymarket US (empty), one-offs.
  Nothing new outside stocks from CME, ICE, MIAX or Coinbase's futures
  exchange since 12-14 (a scout's reading of the filings).
- *For the next scout:* Kalshi now has a template for company counts.
  Look for others that an official statistic prints first.

**Research**
- **Gold dips into the London morning auction (strong; second in line for
  the Queue, ahead of rain on request).** Gold's benchmark price is set
  by auction at 10:30 London. A self-published paper of October 2026,
  read by us: gold futures sold at 10:25 and bought back at 10:31 made
  +1.63bp a day before costs, t 16.8 on 4,061 days since 2010, up in 15
  of 17 years, and -0.07bp on the 88 English bank holidays when no
  auction runs. The 15:00 auction shows +1.41bp, t 7.3. A 2019 thesis
  found the half hour around the morning auction negative in 13 of 18
  years, 2001-2018 (read by us). **Cost is the whole question.** The
  paper puts the futures spread at $0.35-0.46 an ounce against about
  $0.60 earned, and its profitable version is a contract US residents
  cannot trade. So about zero over the 16 years, and in 2026, its best
  year at 4.4bp, roughly $12 a day per 10-ounce micro contract (the
  scout's arithmetic, checked). Weak: the calm years pay nothing
  (2017-19, 2022-24), over 40 variants were tried with no data held
  back, and it is public now. *First test, free:* HistData's one-minute
  gold prices by year and by bank holiday, then the weeks after the
  paper's data end. If it holds, get a price for real futures quotes at
  those two minutes.
- **Commodity index rebalancing in January: logged, not queued.** Index
  funds reset their weights around 01-08 to 01-15, and one bank expects
  about $5 billion of gold and $3 billion of silver buying (a news
  article). The published tests say it does not pay: returns "not
  significantly different from zero" in 2003-2016 (a 2016 conference
  paper, abstract read by us), and 289 rebalancings to 2021 moved volume
  and not prices (abstract, the scout's reading). Last January the
  forecast was heavy silver selling, and silver went from under $77 to a
  record above $90 in days (the scout's reading). One event a year.
- Small, slow or unread: short a currency for a day after its companies
  pay unusually large dividends (a 2023 job-market paper: +3.6% a year
  after 1bp, t 2.66; the author does not advise it as a strategy); fade
  speculators' weekly buying in commodities (ssrn 6425598, abstract, no
  numbers given); follow USD/JPY's first half hour after London opens
  (ssrn 7008318, abstract; one survivor of six, exit rule not stated).
- Updates on the Queue and our records, from abstracts (the scout's
  reading). For the currency perpetuals: on round-the-clock markets
  70-90% of a weekend move carries into the reopening, but about 10% of
  one made in the daily break (7543402). Against three queued items:
  long-short trend on 11 funds, net Sharpe 0.25 since 2007 (7670198); the
  futures and a prediction market forecast 18 Fed meetings equally well
  (7378599); the usual warnings for yen carry follow its losses instead
  of leading them (7625698). For our bitcoin trend record: a 200-day
  filter was the only one of 14 rules to survive out of sample (7797440).
  For the arb bot: with clocks aligned, Kalshi and Polymarket cross after
  fees in 7% of minutes, for a median of one minute (7170178).
- Nulls (abstracts): 18,630 chart rules registered in advance, none
  passed (7594361); 15 futures and fund ideas registered in advance, none
  tradeable (7226378); NBA and NFL prices do underreact in play, but the
  trade earns nothing after costs (6964226); in races on economic
  releases, makers cancel first in five of six (7245879).

**Traders** (leads to check, never trusted; no strong lead today)
- **Kalshi's weekly gas ladder, backing the 80-95c side a day or two
  before the close** (a public repo): +8.6% claimed on 65 weekly events,
  with no fees, dates or fill method given; the author dropped the paper
  test after four days. Favourites are closed here. If ever: buy at the
  ask 24 hours before the close with fees, clustered by week, and the
  same rule untouched on the daily gas and weekly diesel ladders.
- **Do not copy the Tokyo-fix short to London.** A public repo fixed the
  same trade for the London 4pm fix in advance, 2011-26: +0.42bp before
  costs (t 2.73) and -2.28bp after them on the held-out years.
- Weather NO where YES is bid 1-4c, 5pm the day before: the paper record
  since 10-06 reads 454 settled, 6 lost, +0.16c a contract, against +1.09c
  in its backtest. Favourites a week out as resting orders: fills missed
  by 3.6 to 8.9 points. Resting quotes on sports before games: -0.69c on
  339 games. All three back our own closed results.
- Nulls: following a two-day Kalshi move -2.7c on 276 trades; 23 rules
  without a forecast -$36.53 on 3,285 fills; wholesale gasoline against
  the gas ladders, nothing; NO on "by a date" questions on the global
  Polymarket -2.1c to +0.7c; buying crypto at 08:00 UTC -22.4bp net.

**Ways to earn (not trading)** (nothing beats 12-24's federal sales-report
builder; its grace period is confirmed extended to mid-2027)
- **Metal-price updater for Etsy jewellery shops.** Metal, weight and
  markup entered once per listing; when gold moves, new prices go live
  after one click. An emailed price list costs $19 a month and full
  software from $800, nothing between (the scout's reading). Build, 2-3
  weeks plus Etsy's app review. Weak: the similar Shopify apps have
  almost no reviews, and nothing forces the purchase. *First test:* a
  free sheet of underpriced items for 20 shops that send an export; kill
  under 3 prepaying at $24 a month.
- Fixed-price safety review of apps built with AI tools ($69-399 at three
  sellers read): hours for money, and crowded. A bracket helper for
  March office pools: only as a free sign-up page, up by 02-15.
- Dropped: California data-broker deletion runs (nine tools already),
  safety manuals for small charter operators, S-corp owner pay reports,
  rent lookups for housing vouchers, and ten more.
- **Tax point worth an accountant's hour.** From 2026 only 90% of gambling
  losses are deductible (26 USC 165(d), read by us). 200 arbs at $500 a
  side and 1% each make $2,000 and could leave $12,000 taxable. Whether
  exchange contracts count as gambling is not settled. It matters for the
  arb bot and for MarketSlap's members.

One trading idea joined the Queue today, at rank 1: resting quotes for
Polymarket US's rewards, whose book readings have to start now. The car
counts cannot be tested before January 5 and lose nothing by joining on
12-26.

## 2026-12-26 (scout)

GitHub lists this repository as public, though `CLAUDE.md` says private.
Until that is settled, the size, prices and terms of new trades stay out
of this log.

**Venues**
- **The Mexican car counts join the Queue at rank 1** (12-25 entry). The
  wrong quotes were still up on 12-26, about the same size on both sales
  ladders and smaller on production. Maker pay there ends 12-27 05:00
  UTC, so read the books again on 12-27 and 12-28. **New for the test:**
  Kalshi's other small ladders on official counts have already seen their
  numbers printed, and its one-minute prices are free. How long wrong
  quotes stayed up after those prints is a test on many events instead of
  on one January.
- **When an exchange can undo a trade** (all four rulebooks, read by us):
  a table in `sports-xarb-plan.md`. Ordinary arb legs are safe on all
  four. The exception is a cheap leg on ProphetX, whose range is 40% of
  the fair price and not a fixed number of cents.
- **A port ladder that looked cheap mostly is not.** The trend from past
  years said buy. The port's import figures for the latest month,
  already out in a trade report, had fallen 8 to 10% and explain most of
  the gap. Before passing on a gap, look for an earlier public source the
  book may already be using. Look again after the next report, about
  01-10 to 01-12.
- **Kalshi's December filings** (read by us). Perpetuals: direct accounts
  get back 80% of maker and taker fees from 12-31 5 PM ET to 2027-06-01
  (98% and 100% before), paid monthly. Part A of `perp-futures-plan.md`
  charges the broker's full fee, so nothing changes there. Liquidity
  rewards: from 12-31 the smallest daily pool falls from $10 to $1 and
  the smallest payout from $1 to $0.01, so many small ladders may start
  paying. Opening auctions for futures began 12-21. The taker rebate
  needs about 8 million contracts a month: not us.
- **Kalshi's API** (its docs, read by us). Send every GET to
  `external-api-read.kalshi.com`; the trading host stops taking them in
  the coming weeks. `api.elections.kalshi.com`, which the site and most
  scripts use, "remain[s] available for compatibility". From 2027-01-07 a
  clearing member's available balance includes the cash behind
  maintenance margin.
- Only two other US gold perpetuals turned up, both on a gold token and
  one nearly untraded, and no silver one (a scout's reading). One-ounce
  gold futures trade around the clock at a US crypto exchange, so the
  hedge in Part A could be sized to the ounce.
- Dropped: four more port ladders, Texas oil, home inventory, coal totals
  ($100 of edge tied up until April), US crude exports ($80 a side,
  unchecked), a crypto exchange's gold and silver strikes, Polymarket US
  one-offs. Not reached: state oil, ethanol, visitor and electric-car
  counts.

**Research** (nothing strong enough for money)
- **Month-end currency fix, signed by the month's stock moves (best of the
  day; a candidate, not queued).** Funds reset currency hedges at the last
  4 PM London fix of the month, so a currency whose stock market beat the
  others gets sold. In the paper (doi 10.1016/j.finmar.2014.11.001, read
  by us; ten currencies, 2004-04 to 2012-12) a 10% lead in stocks means a
  0.14% fall in the hour before the fix (F 25.5, R² 3%), and 72% of that
  hour's month-end move was gone by noon the next day against 34% on
  other days. No costs in the paper. A usual 3% gap is worth about 4bp
  against about 2bp of cost, once a month. *First test, free:* our
  one-minute currency prices plus daily index closes, 2013-2026, all
  after the paper, about 160 month-ends. Stocks are only the signal.
  Against it: month-end FX failed a later check (SSRN 7773300), and
  fading the fix without the sign paid in 4 of 48 settings.
- **Soybeans the way analysts lean before USDA's monthly report** (doi
  10.1002/agr.70150, abstract): the mean return is positive and
  significant for soybeans, not for corn, 2011-01 to 2024-03, before
  costs, size not given. About 32 later reports are untouched; the next
  is around 2027-01-12.
- **El Niño currency basket** (SSRN 7395858; an earlier version's tables,
  the scout's reading): +7.16% a year in El Niño months, t 2.23, 49
  currencies, 2000-2023, before costs. About seven events, so no quick
  verdict. One is on now; neutral is the likeliest state by April-June.
- **Natural gas front spread on cold two-week forecasts** (doi
  10.1016/j.najef.2025.102494, the scout's reading): +12% a year with no
  costs, 1990-2019. Suspect: rolls unexplained, the profit sits in
  October and November, thresholds use the whole sample.
- For the gold paper record: on an offshore exchange gold longs paid
  about 7% a year over the 90 days to 12-22 (read by us), but by 12-17
  the rate had fallen to that venue's built-in 5.5% (a scout's reading).
  Ours needs about 7.4% to clear the bar. Judge the weeks before and
  after 01-01 apart, because maker terms change. Funding on the same
  metal differs by venue design (7816679, abstract).
- Other updates, abstracts only: on Kalshi's bitcoin and ether perpetuals
  39-48% of traded value was repeated orders that vanished when fees
  arrived; on-chain yen and euro perpetuals sit 4.3bp and 2.2bp from the
  outside price (arXiv 2612.34649); learned models only match equal
  weights on 16 futures after costs (arXiv 2607.00475); SSRN 7388124 is
  the same sample as the Tokyo-fix paper, not a second witness; bitcoin
  funding was about 1.1% a year in 2026, below T-bills.
- Nulls: 12,824 weather and price pairs, no better than chance later, and
  a winter gas rule that made nothing in 2024-26 (zenodo 23301262);
  trading gold's Sunday reopening off weekend tokens; crypto funding
  refinements; neural forecasts on 19 futures; the slope of the Brent
  curve; five-currency carry, +0.29% a year (zenodo 24792229); copying
  Polymarket's leaders, +20.5% becomes -0.6% at their price
  (10.1016/j.frl.2026.111223); momentum and reversal on 420 Kalshi
  contracts (zenodo 24636251); the halving clock (arXiv 2607.26188).
  Searched with no usable rule: crypto tax selling, Asian and Latin
  American fixings, commodity option pinning, frost, hydropower.

**Traders** (leads to check, never trusted; no strong lead today)
- **Card-spend ladders that stay open after the number is fixed.** Kalshi
  lists monthly ladders on a data vendor's card-spend index. The rules
  fix the value at 11:59 PM ET on the 4th; November's fast-food ladder
  closed 11 hours later (checked by us). The vendor also restates the
  past upward, by 3 to 7 points in the median month (a public repo's
  claim on 128 cases). Logged, not queued: nearly all are one company's
  sales, which our no-stocks rule has kept out so far; the vendor's terms
  bar automated commercial use; books are thin. *First check if ever,
  free:* whether decided strikes traded under 97c in those 11 hours.
- **Alternate game lines, real money, one person's ledger** (search text
  only): Kalshi, 137 bets, +$1,053 against about $191 expected, two bets
  making $559 of it; Novig, 579 bets, closing-line value +6.1%. No fees or
  interval given. Recorded, not acted on.
- Updates on our own closed results, all the same way: a real-money
  ledger of small bots reads -0.45c a contract on weather making (577),
  -2.54c on gas favourites (181), -1.66c on completing pairs (480) and
  -0.26c on resting for crypto favourites (3,230). Betting the
  consensus price across Kalshi, Novig and ProphetX: -0.74c against the
  close, plus or minus 0.32c, on 64 events. Inflation nowcasts against
  Kalshi: 0 of 31 thresholds over 53 releases.
- To check on 12-27 after 14:00 UTC: the verdict of a public weather
  paper test. A separate study by the same author passed its own frozen
  bar on 11-27 (+0.995c a contract, 0.79 to 1.18, on 28,336 trades and 57
  events), but on simulated fills.
- Nulls: a registered maker test, 0 of 32; 15-minute bitcoin, -$5.96 on
  1,412 paper trades; weather recalibration, -0.10c an event; 0 of 300
  cross-venue pairs settle the same way; selling long shots as a taker
  loses after fees (182,503 markets).
- For the arb bot: one bot booked 443 Polymarket US orders as unfilled
  because it did not look them up by id once they left the book (its own
  account); the lookup is documented and now in `sports-xarb-plan.md`.

**Ways to earn (not trading)** (nothing beats 12-24's federal sales-report
builder)
- **Kalshi refunds a combo that misses by one leg (small and real).** On
  days it names at least 24 hours ahead (the first was 12-25; the program
  runs to 2027-06-01), Kalshi pays back up to $25, fees excluded, on the
  day's first combo of five or more legs where exactly one leg loses
  (filing `rules12102667947`, read in full by us). NFL, NBA, and college
  football and basketball games of that day, bought before the first one
  starts and held to the end. Only accounts held directly with Kalshi
  count, not a broker's customers. **Our arithmetic:** four legs near 96%
  in early games and one near 37% in the last; if the four hit, bet the
  other side of the last one. 85% of the time that locks in $14 to $17 on
  a $25 ticket, 5% of the time it breaks even, and 10% of the time the
  ticket is lost. On average +$11 if the combo costs 5% more than its legs
  and +$9.50 at 15%. The unknown is that markup: combos run about 3% a leg
  too dear (arXiv 2607.14430). Kalshi can deny a credit for "fraud or
  abuse of the Program"; nothing in the filing forbids hedging. *First
  test, free:* on the next named day, ask the app for one quote and
  compare it with the five legs' own prices. No second day found yet. It
  would also suit MarketSlap's promo guides.
- **Kalshi pays for mistakes in its market rules: checked, nothing
  there.** $10 to $25 for most and $1,000 or more for the worst, to the
  first person to report one, at its discretion (its help page, read by
  us). We searched the text of 65,670 markets in 772 series for blanks
  left unfilled, empty rules, doubled words, and dates or numbers that
  disagree, and found none. The easy ones are gone.
- **Postcards to new vacation-rental owners in Florida, sent for rental
  managers.** The state publishes new licences weekly, about 930 owners a
  month with addresses (counted by a scout). Rivals charge $99 to $295 a
  month; best case about $24,000 a year. *First test:* offer 20 managers a
  first month at $99; stop under 3 payers in 30 days. Weaker than the
  sales-report builder: optional spending, and the source file is free.
- For the site: a rival price-comparison tool has stopped taking paying
  subscribers since its sale to an exchange. One honest page for the
  people it leaves behind is a day's work; stop under 10 sign-ups in 30
  days. And a promo tool at $39.99 a month lists every sportsbook's
  welcome offer and the daily reloads, which our site does not.
- Dropped: replacements for work-tracker apps losing support, poorly rated
  store apps, gambling tax records ($4 to $10 rivals), two checkout tools
  closing in 2027, order-to-ledger sync, property-tax appeal packets,
  transcript search for "what will they say" markets, matched pairs as an
  API, paid betting groups.

One trading idea joined the Queue today, at rank 1: the Mexican car
counts.
