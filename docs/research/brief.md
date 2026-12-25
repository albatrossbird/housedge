# Research session brief

Written 2026-11-13, when trading research moved out of the MarketSlap
session into a session of its own. The MarketSlap session handles the
site, accounts, billing and the sports board. This session handles the
15-minute market research, the recorder box and handoffs to the trader.
Update this file when the live state changes: it is the first thing the
next session reads.

The measurements behind everything here are in `docs/research/m15.md`.

## Who is who

- **The user** owns MarketSlap and relays messages between this session
  and the trader. Keep answers concise. They are on Windows (no Mac
  steps), and they are careful with money. Put anything they relay in a
  fenced code block, so it copies with one button.
- **The user's Kalshi account is DIRECT with Kalshi**, not through a
  broker (measured on its fills 2026-10-14, confirmed by the user
  2026-12-23). Never ask again. Event-contract fees round up to $0.0001.
  Perpetuals (currencies, crypto) are separate: retail needs an invest
  account at Kalshi's own broker, Kalshi Prime LLC.
- **The trader** runs the live bots on a separate box. We have no access
  to that box. Messages arrive pasted as `TRADER → RESEARCH: ...` and
  go back as a paste-ready block headed
  `RESEARCH → TRADER: <topic> (<date>)`.
- **The trader changes nothing unless we send it as a rule change.**
  Handoffs carry rules and measurements, never code from their box or
  keys.

## Live state (2026-11-14)

**Both rules are STOPPED** since 2026-11-14 19:31 UTC: p75's edge stop
fired (302 settled, -0.43c), and by the trader's daily figures
sharp-move's $100 drawdown stop had fired too. We recommended retiring
p75 from live and not restarting sharp-move at 40. Both backtests lost
on the same windows (m15.md "2026-11-14"). Nothing restarts without a
rule change from us. What follows is the state as it stood before the
stop.

On KXBTC15M only. Gold, the other coins and the shadow rules are retired.
- **p75:** the favourite at 75-97c, decided once a second 45s to 15s
  before the close, held to settlement. 40 contracts.
- **Sharp-move:** `lib/sharpMove.js`. The first 1bp BRTI move in a
  second, 118s to 6s out, on a two-sided book with mid 0.15-0.85, limit
  at the price seen +1c, held to settlement. 40 contracts since
  2026-11-13 13:12 UTC.
- **Automatic step back to 20:** if the box's burst-capacity alarm (20%)
  fires, or the median from the deciding CF stamp to Kalshi's receipt
  over the last 10 orders since the size was set is above 100ms.
- **Review bar at 40, over the first 30+ orders:** median under 100ms,
  p90 under 250ms, fill rate near the backtest's ~80% on the same
  windows.
- **Sharp-move overall review at 300 settled:** stop at t <= -1 or a
  $100 drawdown.
- **The trader's box:** the book is subscribed 180s before each close and
  cancelled at the close. Only changes the bot reads are forwarded. CPU
  is ~6% of a core (it was ~35%, which ran the box out of burst credit
  from 11-02 and caused the slow fills).
- **The fee check:** split-level fills are checked against the formula
  summed per level and rounded once (fixed 11-12). We asked for the
  11-11 40-contract fill and the 10-19 10-contract fill to be pinned as
  test cases, and for a fee KILL to alert at once.

## Standing rules

**Doing research**
- Fix the hypothesis, the pass bar and the stop rule in code or in
  writing BEFORE the run. Score on days the idea was not found on.
  A cell chosen after the fact is a candidate to re-test, never a
  finding.
- Every backtest figure is an upper bound. Never present one as profit,
  and never make a profit promise.
- Run analysis workflows one at a time (they share the `m15-analysis`
  queue), and never 15:45-16:45 UTC, when discovery and matching load
  the database. Mind Storage egress: say what a run will read before
  re-running a large archive read.
- Run new analysis from the branch first. Merge the code with the
  result, squash-merged.
- **No stock-market trading** (the user, 2026-11-19): no stocks, equity
  perps or stock-index products, as research targets or trades.
  **One exception, for testing only** (the user, 2026-12-03): S&P 500
  options (SPX/XSP), to test selling defined-risk options. Tested
  2026-12-04: FAIL (`spx-options-plan.md`).
  **A second, for the wheel, covered calls, cash-backed puts and credit
  or debit spreads** (the user, 2026-12-23): FAIL
  (`options-income-plan.md`, debit spreads up to nine weeks included).
  Long-dated call spreads are untested; the data would cost under $5
  (one day a month of S&P futures options since 2010), asked 2026-12-23.
  Nothing else on stocks is opened, and nothing trades without the
  user's OK.

**Data and secrets**
- Recorded and downloaded Kalshi data is private. Never make the
  `stream-archive` bucket public, never add a read policy, never commit
  recorded data (`.tape-cache/` and `.binance-sharp/` are gitignored).
  The sharp-move fixture stays in private repositories and on the trader
  box. The same applies to CME data bought from Databento.
- Research code never loads `/etc/marketslap/env`.
- Secrets go only in Vercel or GitHub repository secrets, never in chat,
  code or logs. The Databento key is the repository secret
  `DATABENTO_API_KEY`, never printed. Never install the Synpath SDK on
  the box or the trader machine.
- **The box's .us key can trade.** Refer to it only as "the box's .us
  key". Never put it in a repo, an environment variable, a log or chat.
  Never name or describe the other service or where the key came from.
  MarketSlap code must never call an order endpoint;
  `scripts/no-order-endpoints.test.mjs` stays.
- Do not name, in the repo or anything published, the vendors whose
  strategies are researched.

## Open tasks (rewritten 2026-11-16)

**Live (restarted 2026-11-17, built as the trader's PR 33)**
- sharp-move at 10 contracts, no filter, $100 drawdown from the
  restart's high; p75 at 10 contracts, no order 16:00-19:59 New York or
  on Saturday/Sunday, $75 drawdown. Both: t <= -1 at 300 settled stops
  it; $50 daily loss cap each (the trader's). No cross-rule. Final
  message and the trader's answers: `restart-plan.md`.
- At the restart: p75 live split agreed with the filters ((a) -7.82c,
  (b) +6.56c; not independent); sharp-move live +1.53c, t 1.28 on 419.

**Running**
- **p75's filters, scored on the tape** from 2026-11-17 for 8 weeks
  (to about 2027-01-12): a filter is dropped if its skipped windows make
  more per contract than the traded ones; confirmed only at t >= 2.
- **The 300-settled reviews**: sharp-move in about 18 days, p75 in
  about 33. Ask the trader for settled count, mean per contract and t.

**The bar for a skip rule** (the user's, 2026-11-16): t <= -1 against
the rest, the skipped trades losing money themselves, and worse in both
halves. Adding size or trades stays at t 2. See `restart-plan.md`.

**Done**
- Ladder step 2: STOP at day 3 (run 44208436894): 144 gaps, median life
  5ms, no two-legged fill from +25ms. The user turns the recorder off
  (`sudo systemctl disable --now marketslap-ladder-stream.service`).
- Ladder step 1, the tape: passed its screen (m15.md "Ladder
  consistency").
- What speed is worth: nothing below 100ms for sharp-move (m15.md).
- Volatility flag: fails on both rules (m15.md).
- Time of day: no filter for sharp-move; two candidates for p75.
- Both rules in one window: independent day to day (correlation
  -0.02); no cross-rule. An "against sharp-move" skip failed once
  lookahead was removed.
- Sharp-move tweaks: current settings at or near the best row; size is
  the only clean risk lever.
- Resting orders for p75 on November: FAIL, dropped (`maker-plan.md`).
- Market making where Kalshi pays for it (`mm-plan.md`): Part A passed
  (sweep 1: $200 a market paid a median $0.62-0.76 a day before fills);
  Part B FAILED on the ended sample: 282 settled markets lost $4,560
  with reward included, still -$1,793 at the richest share. Rich pools
  sit on markets whose endings run a resting quote over. Stopped.
- Sharp-move midnight to 4am New York time, over four months on the
  stand-in: +3.47c a contract on 188 fills against +1.80c for the rest
  (t +0.48). Fails all three skip tests; no skip (`restart-plan.md`).
- Late favourites in sports games on the game clock
  (`sports-late-plan.md`, 2026-11-18): FAIL. 2,731 trades at 3:00 left,
  -1.32c a contract at t -2.31, negative in both windows; favourites won
  as often as priced and the fee is the loss. No league passes alone.
  Stopped. Found on the way: Kalshi closed NBA, NHL and college
  basketball markets 15-30 minutes after the game until mid-2026.
- Buy the leader late, by lead and price (`sports-margin-plan.md`,
  2026-11-18): FAIL. Chosen on A, tested once on R + B. Only men's
  college basketball had a cell to test (1:00 left, lead >= 6,
  50-95c). On R + B it won 16 of 16, too few against the 60-trade bar.
  Stopped. One candidate is recorded: re-score that exact rule on games
  after 2026-11-17 once there are 60 trades, allowing at most 1 loss.
- Favourites at halftime (`sports-half-plan.md`, 2026-11-18): FAIL.
  4,677 trades, -1.18c a contract at t -2.21, negative in both windows
  and in every league. That was the last look: favourites in sports
  games stop.
- Funding carry on Kalshi's crypto perps (`perps-carry-plan.md`,
  2026-11-19): FAIL. Short perp plus long spot on BTC, ETH and SOL from
  launch: 1.21% a year on capital, below cash. BTC alone 4.44%. The
  funding is about the big venues', not above it. Survey of crypto and
  perp bots: `perps-survey.md`.
- Crypto trend, long or flat (`crypto-trend-plan.md`, 2026-11-21): PASS
  on its bar. BTC + ETH, hold while the past 30 days are up, else cash,
  0.40% a switch: Sharpe 0.81 against buy-and-hold's 0.56 over
  2021..2026-11, worst drawdown -49% against -76%. Second half weaker
  (0.48). The gain is mostly ETH; BTC alone matches holding. Paper record
  weekly. Wider survey and queue: `algo-survey.md`.
- Weather outcomes already confirmed by observations
  (`wx-confirmed-plan.md`, 2026-11-26): FAIL. The free station reports
  match Kalshi's settlement (2 against of 9,076). But only 4 confirmed
  markets offered a print at 97c or less after a 10-minute delay; 88 did
  in the first 10 minutes. It is a speed race, too small to chase.
  Scoreboard of every strategy: `scoreboard.md`.
- FX trend and carry on the majors (`fx-plan.md`, 2026-11-27): both
  FAIL over 2010..2026-11. Carry Sharpe 0.09 (top 2 long, bottom 2
  short, monthly). Trend -0.27 (63 days, all seven), negative in both
  halves. Both worked better in 1999-2009 (carry 0.35).
- Crypto trend across 15 more coins (`crypto-multi-trend-plan.md`,
  2026-11-27): PASS on its bar, narrowly. Sharpe 0.66 against 0.58
  equal-weight holding, worst drawdown -67% against -87%. Second half
  0.60 against holding's 0.62, and below holding on most coins alone.
  The rule mainly sits out crashes. BTC, ETH and SOL were left out
  (already read). Paper record weekly.

- A published KXBTC15M rule with a three-window cooldown after a loss
  (`cooldown-plan.md`, 2026-11-28): FAIL. Coinbase $22 past the strike
  with a 0.02% 5-minute move, 32-80c, last 5 minutes. On Sep-Oct, the
  months its published variants never saw: -1.33c a contract at t
  -1.28 on 1,284 trades, negative in both halves. Its $25 kill switch
  fires on day six. The cooldown is dropped: the trades it skipped did
  better (+3.03c) than the ones it kept.

- The bitcoin variance premium (`vrp-plan.md`, 2026-11-29): PASS on its
  bar, narrowly. Selling 30-day variance at Deribit's DVOL: +6.11 vol
  points a month at t 2.80 over 2021..2026, but +1.80 (t 0.65) since
  2024, and 2026 lost. Worst month 2026-01 (priced 39%, got 84%). ETH
  has no premium. Options survey and US venues: `options-survey.md`.

- Kalshi's 5pm bitcoin markets against Deribit's options
  (`digital-vs-options-plan.md`, 2026-11-30): FAIL. Buying the Kalshi
  side 3c+ cheap after the fee, 4 hours out: +4.36c a contract at t 1.51
  on 161 trades, short of the bar (t 2, 200 trades). Positive in both
  halves. The two markets forecast almost equally (Brier 0.0632 vs
  0.0638); Kalshi prices long shots richer than the options do.
- Political favourites on Kalshi (`political-favourites-plan.md`,
  2026-12-01): FAIL, the wrong sign. Buying a side at 60-90c on the first
  Monday it qualified, held to settlement: -3.62c a contract, t -6.14 on
  6,328 trades in 2,573 events. Favourites won 75.2% at 77.6c paid. The
  favourite-longshot family on Kalshi is closed for now.
- Weather favourites sold late (`wx-favourites-plan.md`, 2026-12-12):
  FAIL, the wrong sign. NO on the 75-95c daily-high bucket at 10:00 local
  standard time, held to settlement: -6.14c a contract, t -4.14 on 463
  trades on 263 dates, negative in both halves and every reference row.
  Favourites won more often than priced. With politics and sports, the
  favourite-longshot family on Kalshi stays closed.
- Kalshi 5pm bitcoin favourites (`btcd-tails-plan.md`, 2026-12-15):
  FAIL. The side over 80c on strikes within 5% of spot, 6 hours out,
  2025-01..2026-05: -0.95c a contract, t -1.29 on 4,622 trades; +0.40c
  (t 0.81) once a one-sided book is no longer read as a favourite. The
  claimed +2.48c is the half-year we had already seen (+2.55c). Buying
  favourites on Kalshi's daily bitcoin markets is closed.
- Bracket sums on Kalshi's daily temperature ladders
  (`bracket-sums-plan.md`, 2026-12-16): FAIL. Six prices adding away
  from $1 by 1c+ after fees, taken a minute later at 10 sets: 18 gaps in
  719 events over 30 days, $0.09 a day locked against a $10 bar. Daily
  lows $0.70 a day; the gas ladders never crossed. Bracket sums and
  implication violations are closed.
- Econ favourites with a nowcast (`econ-favourites-plan.md`,
  2026-12-21): FAIL. Kalshi CPI, core CPI, PCE and GDP favourites at
  80-99c a day before the release, bought only where the Cleveland Fed
  or GDPNow nowcast put them 3c+ above the ask: +1.03c a contract,
  t 0.30 on 90 trades in 41 release dates, first half -4.6c. The plain
  band lost 2.70c at the ask. The nowcast forecasts worse than Kalshi's
  mid (Brier 0.146 against 0.110), so it cannot pick the market's
  mistakes. Closed. Kalshi candle requests cost 50 of a 600 budget
  (about 30-40 a minute); wait `x-ratelimit-reset` on a 429.
- Jobless claims (`jobless-claims-plan.md`, 2026-12-18): FAIL. NO on
  the `KXJOBLESSCLAIMS` strike nearest 50c a day before the release:
  +9.10c a contract, t 1.55 on 69 weeks, all of it in the first half
  (+21.0c, then -2.4c). The print did come in below the median in 37 of
  51 weeks, but on the 2021-22 markets the claim never saw the same trade
  lost 6.3c. Closed, with continuing claims. Kalshi's historical archive
  returns candle prices in dollars under `close`, not cents.
- Exchange-only sports arbs (`sports-xarb-plan.md`, 2026-12-19): FAIL
  for games before they start. From the arb log: 577 arbs seen on 2+
  scans in 16 days, median 0.20% on $42 of depth, open a median 14
  minutes; median day $2.74 at $100 per arb (bar $10). Mostly Novig +
  ProphetX; Kalshi + Polymarket US crossed once. Size, not speed, is the
  limit. In-play gaps are unmeasured (needs a live two-book recorder).
- Gasoline CPI ladder (`gas-cpi-plan.md`, 2026-12-17): FAIL. A
  forecast from EIA's weekly pump prices (fit 2000-2019, 1.39% error
  out of sample) against Kalshi's `KXUSGASCPI` the day after the
  month's last Monday: -4.01c a contract, t -0.53 on 31 trades in 9
  events. Kalshi's own median missed the print by 1.6 index points on
  average against the forecast's 4.8, so the market already knows more
  than the pump average. Gasoline CPI and the other CPI-component
  ladders are closed on this idea.
- Mexico inflation (`mx-inflation-plan.md`, 2026-12-22): forward paper
  record on Kalshi's full-month headline and core ladders, priced once
  INEGI's first-half index is out (12:00 UTC, ~22nd-24th). Second half =
  first half x the mean same-month change of the last five years; error
  0.09 points headline, 0.05 core, on 179 months. `scripts/mx.py`,
  `mx-inflation.yml`, record in the private `stream-archive/mx/`. Stop
  check at 6 months, verdict at 12. Free sources, no key: Banxico table
  CP155 by form post, INEGI bulletins at a predictable address. Kalshi
  answers 429 even to a light reader on a shared address: `pdl.get` now
  waits `x-ratelimit-reset`.
- Home-value ladders (`home-values-plan.md`, 2026-12-14): forward paper
  record started, no verdict until ~May 2027. Kalshi's 50 state and US
  ladders settle on Zillow's single-family, mid-tier, seasonally
  adjusted index (first print). Forecast frozen from Zillow's file only:
  last month's growth plus half its change, 0.133% error one month ahead;
  per-state sigma at twice that state's error. Entered once a month, the
  day the prior month's value appears; daily workflow
  `home-values.yml`, record in the private `stream-archive/hv/`.
- CME weekly bitcoin iron condor (`cme-condor-plan.md`, 2026-12-03):
  FAIL. On CME's micro Friday weeklies (data $2.34, plus $2.05 for the
  full-size monthlies that could not test it): -$338.81 per bitcoin a
  week, t -2.80 on 125 weeks, negative in both halves and at mid prices.
  The bid-ask is ~99% of the credit. Bitcoin options selling is closed.
- Gotobi USD/JPY (`gotobi-plan.md`, 2026-12-03, re-scored 2026-12-24):
  PASS on the bar, weak since 2021. Long 03:00-09:55 Tokyo on settlement
  days: +3.89 pips a trade after a 1-pip cost, t 4.68 on 1,271; over
  ordinary days +4.69, t 4.72. 2016-26 +3.10 (t 2.62), 2021 on +1.69
  (t 1.00). Forward record from 2026-12-04, scored monthly.
- **USD/JPY short after the Tokyo fix** (`tokyo-fix-plan.md`, 2026-12-24):
  PASS, the strongest result so far. Sell at 09:55 Tokyo on settlement
  days, buy back at 10:25. Minute bars, 1-pip cost: +2.21 pips, t 7.32 on
  1,495. **At the real bid and ask since 2021: +4.26 pips, t 6.18 on 421,
  every year up, ordinary days +0.01.** Per $100,000 traded, about $30 a
  trade at those quotes; ~$1,100-2,150 a year depending on the broker's
  cost; worst losing run ~$700-880. It needs a machine: 60 seconds late
  loses nearly half. First recorded as a FAIL on 12-23: HistData's clock
  moves with summer time and we read it as fixed. Forward record from
  2026-12-25 (`scripts/tokyo-fix-quotes.py --forward`), scored in the first
  weekday sprint of each month with Gotobi's, judged at 36 and 72 trades.
  Trading it needs a forex or futures account; Kalshi's own USD/JPY
  market costs more than the move.
- Month-end Treasuries (`month-end-plan.md`, 2026-12-24): FAIL by a hair.
  Long the 7-10 year Treasury fund (standing in for 10-year futures) over
  the last three trading days of the month, 2019-11..2026-11: +0.143% a
  trade after costs, t 1.97 against a bar of 2. It beat the rest of the
  month (t 2.80) and both halves were positive, so it is unproven rather
  than disproved; the plan had put a real edge's odds of passing at about
  half. Closed all the same: 12 trades a year cannot settle it forward. The
  5-year note looked better, read only after the score.
- Selling S&P 500 options, the gate (`spx-options-plan.md`, 2026-12-04):
  FAIL. Cboe's iron condor index over cash: +0.194% a month (t 2.13) over
  1986-2026, but -0.031% since 2006 and negative in 2010-19 and 2020-26,
  before any bid-ask. Worst month erases 54 average months. Option selling
  is closed on both S&P 500 and bitcoin; nothing bought.

**Candidates, not started**
- **Kalshi 5pm bitcoin vs options, any edge above the fee**: a reference
  row (+4.18c, t 2.64 on 499) picked after the fact. Forward re-score on
  events after 2026-11-28 (`digital-vs-options-plan.md`).
- **College basketball, 1:00 left, lead >= 6, 50-95c**: forward
  record running weekly from 2026-11-18 (`sports-margin-plan.md`).
- **Kalshi's gold perpetual, short, against a CME gold future**
  (`perp-futures-plan.md`): passed its first test 2026-12-25, +14.7% a
  year on capital in an unread month against a bar of 6%, half that in the
  two months before. One metal of five and one month, and the payments
  come in spells. Paper record to 2027-01-27, scored 01-28; no money
  before that. The currency version is on paper from 2027-01-04, scored
  02-08.
- **Next tests, in order**: first what is due, then the ranked Queue, both
  in `scoreboard.md`. On
  2026-12-25 its top three are Kalshi's weekly post-count ladders, buying
  near 50c on 15-minute bitcoin, and trend across CME futures. The Mexican
  car counts (`ideas.md`, 2026-12-25) join
  at the top on 12-26: the numbers are out on 2027-01-06 and 01-11.
  Equity and index perps are dropped: no stock-market trading.
- **Resting quotes for liquidity rewards are closed on both exchanges.**
  The version that stops two weeks before a market's date, left open by
  the Kalshi FAIL, was tested on Polymarket US on 2026-12-25 and lost $6
  to $7 a market a day after the reward (`us-rewards-plan.md`). Ordinary
  price moves cost it, not the endings.
- **p75's 75-85c band:** its November re-test is spoiled through 11-14
  (it was printed). Fair test: days after 11-14.
- **The BTC 2-minute underdog at 3-20c:** November re-test, to be fixed
  before scoring.

## How to start

Read this file, then the sections of `docs/research/m15.md` a task
touches. Develop on the branch the session names, squash-merge, and
record each measurement in `docs/research/m15.md` with its run id.
