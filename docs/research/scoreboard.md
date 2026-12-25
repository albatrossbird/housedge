# Strategy scoreboard

Every strategy this research has tested, and where it stands. Run like a
fund's book:
- ideas enter the queue;
- each one gets a plan fixed before its data;
- a pass goes to a paper record, then small live size through the
  trader;
- a fail is recorded and stopped.

Figures are backtest upper bounds unless marked live. Detail is in the
linked plan or in `m15.md`. Update this page whenever a status changes.

## Live (through the trader)

| strategy | market | status | key figure | doc |
|---|---|---|---|---|
| sharp-move | Kalshi BTC 15-minute | live at 10 contracts since 2026-11-17; review at 300 settled | +1.53c a contract live, t 1.28 on 419 at the restart | `restart-plan.md`, `m15.md` |
| p75 (with time filters) | Kalshi BTC 15-minute | live at 10 contracts since 2026-11-17; review at 300 settled; filters scored to ~2027-01-12 | edge stop fired once (2026-11-14); restarted with filters | `restart-plan.md`, `m15.md` |

## Paper or forward record

| strategy | market | status | key figure | doc |
|---|---|---|---|---|
| crypto trend, long or flat | BTC + ETH spot | passed its bar 2026-11-21; weekly paper record | Sharpe 0.81 against 0.56 holding (2021..2026-11), worst drawdown -49% against -76% | `crypto-trend-plan.md` |
| crypto trend, 15 more coins | AAVE, ADA, BCH, BNB, DOGE, HYPE, LINK, LTC, NEAR, SHIB, SUI, UNI, VVV, WLD, ZEC | passed its bar narrowly 2026-11-27; weekly paper record | Sharpe 0.66 against 0.58 holding; worst drawdown -67% against -87%; loses to holding on most coins alone | `crypto-multi-trend-plan.md` |
| Kalshi 5pm bitcoin vs options, edge above the fee (0c) | Kalshi `KXBTCD` | candidate from a reference row (+4.18c, t 2.64 on 499); forward re-score on events after 2026-11-28 | `digital-vs-options-plan.md` |
| **USD/JPY short after the 09:55 Tokyo fix**, out 10:25, on settlement days | spot FX or CME yen futures | passed at real bid and ask 2026-12-24; forward record from 2026-12-25, scored monthly, judged at 36 and 72 trades | +4.26 pips a trade after the real spread, t 6.18 on 421 since 2021, every year up; ordinary days +0.01; per $100,000 traded ~$30 a trade, ~$1,100-2,150 a year depending on the broker's cost, worst losing run ~$700-880 (upper bound) | `tokyo-fix-plan.md` |
| Gotobi USD/JPY (long 03:00-09:55 Tokyo on settlement days) | spot FX (OANDA US) | passed 2026-12-03, re-scored 2026-12-24 after a clock error of ours; weak since 2021; forward record from 2026-12-04, scored monthly | +3.89 pips a trade after 1 pip, t 4.68 on 1,271; vs ordinary days +4.69 (t 4.72); 2016-26 +3.10 (t 2.62), 2021 on +1.69 (t 1.00) | `gotobi-plan.md` |
| college basketball leader, 1:00 left | Kalshi game markets | candidate; weekly forward re-score | 2 of 2 won so far; fails at a second loss, passes at 45 straight or at most 1 loss in 60 | `sports-margin-plan.md` |

## In test

| strategy | market | status | key figure | doc |
|---|---|---|---|---|
| Kalshi public-data ladders vs a free-data forecast | Kalshi WA used-car titles (Toyota, Ford, Honda), turkey slaughter | forward paper record from 2026-12-10, daily; scored at 12 events | forecast error on the source data: 5.6-7.0% (titles), 4.7% (turkeys), one month ahead | `public-data-ladders-plan.md` |
| Kalshi home-value ladders vs a Zillow momentum forecast | Kalshi `KX<ST>STATEHOME` (50 states) and `KXUSAHOME`, Zillow single-family mid-tier SA index | forward paper record from 2026-12-14, daily; entered one month ahead; first settlements ~2027-01-20; bar at 4 target months, 100 trades, positive in 3 of 4 months; stop at 2 months if the mean is not above zero | forecast error on Zillow's file: 0.133% one month ahead (median per-state sigma frozen at 0.24%) | `home-values-plan.md` |
| Kalshi Mexico full-month inflation vs INEGI's first-half print | `KXMXCPIYOY`, `KXMXCPICOREYOY` | forward paper record from 2026-12-22, two events a month, entered at the first-half print (first: 2026-12-23); bar at 12 months, 40 trades, t 2, both ladders positive; stop at 6 months if the mean is not above zero | forecast error on Banxico's index, 179 months: 0.09 points headline, 0.05 core, against strikes 0.1 apart | `mx-inflation-plan.md` |

## Failed and stopped

| strategy | market | result | doc |
|---|---|---|---|
| long Treasuries over the last three trading days of the month | 7-10 year Treasury fund (standing in for 10-year futures), 85 months, 2019-11..2026-11 | +0.143% a trade after costs, t 1.97 (bar t 2): a miss by 0.03. Beat the rest of the month (t 2.80), both halves positive, 2025 on +0.081% (t 0.71). About $121 a month per 10-year future, give or take $562. Unproven rather than disproved; closed by its stop rule. The 5-year looked better (t 3.02 before costs) but was read after the score | `month-end-plan.md` |
| options income: wheel, covered calls, cash-backed puts, put credit spreads | S&P 100 stocks and SPY, real quotes 2019-02..2026-01; Cboe's 12 option-writing indexes since 2010 | nothing passed. 0 of 12 indexes beat holding since 2010; 135 settings on 100 stocks, 0 beat holding in the fit and every chosen one trailed in 2023-26 (4.7-15.4% a year against 18.0%). A SPY put spread made more (46% against 23%, t 1.56) as 2x borrowed exposure, with a 76% drawdown in 2020 | `options-income-plan.md` |
| call debit spreads, up to nine weeks | same 100 stocks and SPY | 48 settings. Stocks: 0 beat holding in the fit, 6.8-10.5% a year against 18.0% in 2023-26 (alpha t -3.3). SPY: 29.0% against 22.8% as 2.3x borrowed exposure (alpha t -1.71; plain borrowing made 45%). Long-dated ones (6 months+) untested: S&P futures options, one day a month since 2010, would cost under $5, waiting on the user | `options-income-plan.md` part C |
| selling weekly bitcoin options (iron condor) | CME micro bitcoin options | -$338.81 per bitcoin a week, t -2.80 on 125 weeks; loses at mid prices too; the bid-ask is ~99% of the credit. Options selling closed | `cme-condor-plan.md`, `vrp-plan.md` |
| selling S&P 500 iron condors (defined risk) | Cboe CNDR index, 1986-2026 | +0.194% a month over cash, t 2.13, but -0.031% since 2006 and negative every decade since 2010, at Cboe's prices with no spread; worst month erases 54 average months. Closed | `spx-options-plan.md` |
| selling weather favourites late (NO at 75-95c, 10:00 local) | Kalshi daily highs, 24 US cities, 2025-06..2026-11 | -6.14c a contract, t -4.14 on 463 trades on 263 dates; negative in both halves, at every hour, band and season. Favourites won more often than priced. Family closed | `wx-favourites-plan.md` |
| buying political favourites at 60-90c | Kalshi Politics + Elections | -3.62c a contract, t -6.14 on 6,328 trades in 2,573 events; favourites won 75.2% at 77.6c paid. Family closed | `political-favourites-plan.md` |
| econ-release favourites at 80-99c, only where a free nowcast puts them 3c+ higher | Kalshi CPI, core CPI, PCE and GDP thresholds, 254 events, 2021-07..2026-12 | +1.03c a contract, t 0.30 on 90 trades in 41 release dates (bar t 2, both halves positive); halves -4.6c / +8.3c. The plain band lost 2.70c. The nowcast forecasts worse than the price (Brier 0.146 against 0.110). Closed | `econ-favourites-plan.md` |
| jobless claims, NO near the median a day out | Kalshi `KXJOBLESSCLAIMS`, 69 weeks, 2025-06..2026-12 | +9.10c a contract, t 1.55 (bar t 2, both halves positive); halves +21.0c / -2.4c; the 2021-22 markets the claim never saw lost 6.3c. Closed, with continuing claims | `jobless-claims-plan.md` |
| exchange-only sports arbs before games start (Kalshi, Polymarket US, Novig, ProphetX) | the board's arb log, 2026-11-28..12-18 | 577 seen on 2+ scans in 16 days, median 0.20% on $42 of depth, open a median 14 minutes; median day $2.74 at $100 per arb (bar $10); Kalshi + Polymarket US crossed once. Size, not speed, is the limit. In-play not measured | `sports-xarb-plan.md` |
| gasoline CPI ladder against EIA pump prices | Kalshi `KXUSGASCPI`, 9 monthly events, 2026-03..11 | -4.01c a contract, t -0.53 on 31 trades (bar t 2, 40 trades, 6 of 9 events positive). Kalshi's median missed the print by 1.6 index points, the forecast by 4.8. Closed, with the other CPI-component ladders | `gas-cpi-plan.md` |
| bracket sums (six prices of a daily ladder not adding to $1) | Kalshi daily highs, 24 cities, 2026-11-14..12-13 | 18 gaps of 1c+ after fees in 719 events; $0.09 a day locked at 10 sets, one minute later (bar $10 a day). Daily lows $0.70 a day; gas ladders never crossed. Closed, with implication violations | `bracket-sums-plan.md` |
| buying the 80c+ side of Kalshi's 5pm bitcoin market, 6h out | Kalshi `KXBTCD`, 2025-01..2026-05 | -0.95c a contract, t -1.29 on 4,622 trades on 516 days; +0.40c (t 0.81) with a one-sided-book flaw fixed. The claimed +2.48c matches only the half-year already read (+2.55c). Family closed | `btcd-tails-plan.md` |
| a published 15-minute rule with a cooldown after losses | Kalshi BTC 15-minute | -1.33c a contract, t -1.28 on 1,284 trades (Sep-Oct); the skipped trades did better | `cooldown-plan.md` |
| Kalshi 5pm bitcoin markets against the options market | Kalshi `KXBTCD` vs Deribit | +4.36c, t 1.51 on 161 trades (needs 200, t 2); the two markets agree except in the tails | `digital-vs-options-plan.md` |
| FX carry (top 2 / bottom 2 majors) | spot FX vs USD | Sharpe 0.09, 2010..2026-11 | `fx-plan.md` |
| FX trend (63 days, 7 majors) | spot FX vs USD | Sharpe -0.27, negative in both halves | `fx-plan.md` |
| weather outcomes already confirmed | Kalshi daily highs, 24 US cities | 4 tradeable of 9,076 confirmed markets: priced at 97c+ within minutes | `wx-confirmed-plan.md` |
| late favourites (3:00 left) | Kalshi sports games | -1.32c a contract, t -2.31 | `sports-late-plan.md` |
| favourites at halftime | Kalshi sports games | -1.18c, t -2.21 | `sports-half-plan.md` |
| leader by lead and price | Kalshi sports games | too few trades to test except one candidate (above) | `sports-margin-plan.md` |
| funding carry | Kalshi crypto perps | 1.21% a year on capital, below cash | `perps-carry-plan.md` |
| market making for liquidity rewards | Kalshi | rewards real; fills on ending markets lost more | `mm-plan.md` |
| resting orders for p75 | Kalshi BTC 15-minute | fail | `maker-plan.md` |
| ladder consistency (BTC brackets) | Kalshi BTC | gaps last ~5ms; no fill | `ladder-step2-plan.md` |
| volatility flag; faster entries; overlap skips | Kalshi BTC 15-minute | fail | `vol-flag-plan.md`, `speed-plan.md`, `m15.md` |

## Queue (next first)

Ranked 2026-12-12 (the user asked for a ranking, then work in that
order). The rank weighs evidence that the edge is real, whether we could
trade it at our size on a US account, and how fast a verdict comes;
something that takes a day to build but months to judge goes early, so
its clock starts. New items join at their rank, not at the end.

1. Resting quotes for Polymarket US's liquidity rewards (`ideas.md`,
   2026-12-25). Pools of about $39,000 a day on markets with no start
   time, paid for resting near the best price whether filled or not.
   $200 on each of the 50 best markets ending two weeks or more away
   reads about $250 a day on $10,000, before any loss on fills: an upper
   bound from one holiday night. The Kalshi version failed on markets
   that ended (`mm-plan.md`); this one stops well before the end. Free:
   every trade, settlement prices and the best bid and ask by the minute,
   ended markets included. Fix before reading a price: which markets,
   when the quote stops, how fills are counted, and a share cut for
   competition. The reward itself needs several ordinary days of book
   readings (past pools are not published).
2. Kalshi's currency perpetuals against CME futures (`ideas.md`,
   2026-12-23). The perps charge far less than the interest-rate gap a
   future carries: USD/BRL 0 on its first payment against ~2bp a day,
   USD/CHF 0 against ~1.25bp, USD/JPY 0.19bp against ~0.8bp over 20
   payments. Hold the undercharged side and hedge with the future. Free:
   public funding history and futures settlements. Fee: retail trades
   these in an invest account at Kalshi's own broker (Kalshi Prime LLC),
   so use the broker rate, 1.68bp to take and 0.28bp to post, not the
   0.56bp of members who clear for themselves (institutions). That is
   what the exchange charges a broker; the broker's own price list
   refuses automated reads. First: depth. Score the futures-implied carry minus
   funding, by pair, over at least 20 more payments, net of entry
   premium, spreads, fees and the capital both accounts tie up (the
   bitcoin perp carry failed on that: 1.21% a year, below cash). Dead if
   BRL and CHF funding moves to fair.
   12-24: the second payment was +0.18bp on BRL (fair ~2.0) and +0.12bp
   on CHF (fair ~-1.25), MXN zero again; BRL's open interest is still
   $8,000-16,000. A paper says Kalshi's crypto perps zero any funding
   under 0.01% and carry no interest term, so the undercharge may be by
   design (abstract only). Kalshi's broker also pays 7% a year on funds
   backing open perps, currencies included, to 2027-08-28 or $7M paid
   out (its help page, read 12-24).
   12-25: a paper on round-the-clock perps says 70-90% of a weekend move
   carries into the reopening, about 10% of one made in the daily break
   (abstract only): compare prices only while the futures are open. The
   broker rate falls to 1.40bp and 0.21bp once your own volume passes
   $100,000 in 30 days (filing of 12-18).
3. Kalshi's weekly post-count ladders (`KXTRUTHSOCIAL`) priced from the
   running count (`ideas.md`, 2026-12-22, an independent write-up:
   +20.5% per dollar risked at taker prices with fees, clustered p
   0.005, on 25 weeks and 528 trades, but +8.4% with an interval
   through zero in the second half, and the plan came after the data).
   Free: the settlement page's post history plus Kalshi candles. Freeze
   our own count model, replay every past week, report 2026-06..12 as
   already seen by its author, and let only a forward record decide.
   Bands are 1-2c wide with ~100,000 contracts a week. First check
   mostly answered 12-23: a public mirror has times, but re-posts carry
   the original's time; deleted posts do not count. Score YES and NO
   apart.
   12-24: a faster paid feed of the posts has been sold since 2026-08-01
   (a scout's read): score the weeks before and after it apart.
   12-25: Polymarket US has certified a near-twin, not listed yet (a
   scout's read): a second venue for the same count.
4. Buy near 50c at a 15-minute window's open, sell at +x (the user,
   2026-12-03): on our own recorded KXBTC15M books, free. If the price is
   fair, any take-profit rule earns minus its costs (~4-5c a round trip
   near 50c); the earlier take-profit test on our bots lost 5-7c a
   contract (`m15.md`). A day to settle for good; low odds.
5. Trend across CME futures: metals, energy, rates (no index futures);
   judge on large-tick contracts, where trend survived after 2009
   (arXiv 2607.01550). Score on roll-free returns: unadjusted
   active-contract prices fake a Sharpe of ~3 (arXiv 2612.04031). The best-documented premium on the list, but
   small and slow at our size.
   12-24: of 11 signals registered in advance, a paper finds only trend
   surviving, Sharpe 0.77 in a 2023-26 holdout (abstract only).
   12-25, against: long-short trend on 11 funds, net Sharpe 0.25 since
   2007 (abstract only).
6. USD/JPY carry, held only while USD/JPY trends up (the user,
   2026-12-10): earn the rate gap, step aside on a downtrend to dodge
   unwinds (2008, August 2024). Free data (HistData minute bars, FRED
   rates). Chosen after the FX test showed JPY as the one currency where
   trend worked (Sharpe 0.35, `fx-plan.md`), so a backtest is weak
   evidence: a pass leads to a forward record, never straight to money.
7. Kalshi's Fed markets against CME fed funds futures. Likely watched
   closely by professionals, and may need cheap paid data (ask first).
   The same paper finds Kalshi right the day before every FOMC meeting,
   so where the two differ the futures are the likelier biased side.
   The raw FedWatch gap is mostly measurement (it prices the rate path,
   the venues one meeting): derive per-meeting odds from the futures.
   A second paper agrees: the gap predicts the futures' errors (12-24,
   abstract only), so the trade would be in the futures.
   12-25: over 18 meetings the two forecast equally well (abstract only).
8. Kalshi perp against spot gaps (needs a keyed recorder and weeks of
   recording; our perp funding carry already failed).
9. Pairs trading, not stocks (the user, 2026-12-03): AUD/NZD and ETH/BTC
   first, on free data (FX minute bars, Coinbase daily); trade a 2-sigma
   stretch back to the mean, judged only on years after the pair was
   picked. CME gold/silver later if one holds (cheap paid data).
   Demoted 12-24: a scout's rough check gives AUD/NZD +1.4% a year since
   1999 before carry (t 1.6) and ETH/BTC -5.0% (t -0.3).

Taken off 2026-12-24: Kalshi NBA props on rungs the sharp book does not
post. The free check is done, on a public log of 188 paper bets re-priced
at Kalshi's ask with fees: +7.2c a contract (t 2.0 by game), but it paid
0.96c more, fee included, than the closing middle price (t -2.8), and
without the best three games it is +4.9c (t 1.4). Nothing to build;
re-read the log at 400 bets.

Dropped 2026-12-12: Kalshi daily highs against a weather-model forecast.
The market beats the National Blend of Models from its first hour in 6 of
7 cities (arXiv 2609.23969), so the forecast has nothing to add.

Sources for new ideas: academic papers, venue launches (new markets are
least efficient early), our own recorders, and what other traders
publish, which is checked, never trusted. No stock-market strategies
(except the S&P 500 options test above)
(the user's rule).
