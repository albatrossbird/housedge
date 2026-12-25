# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Housedge is a prediction-market odds comparison dashboard: it pulls live markets from Kalshi and Polymarket, matches equivalent markets across the two platforms, and displays side-by-side odds with arbitrage alerts.

- **Live site**: https://marketslap.com (housedge.vercel.app redirects there)
- **Supabase project**: smoewpcbpjfcqpyswyli.supabase.co
- Deployment is automatic on every push to `main` (Vercel). There is no separate staging environment.

## Commands

- `npm run dev` — start dev server at http://localhost:3000
- `npm run build` — production build (also the only real "test" — no lint/test scripts configured)
- `npm start` — run production build
- `node explore.js` — standalone debug script for paginating/inspecting the Polymarket API directly (not part of the app).

## Environment variables

- `SUPABASE_URL`, `SUPABASE_ANON_KEY` — required, all data flows through Supabase. Set in Vercel dashboard for prod, `.env.local` for local dev.
- `VOYAGE_API_KEY` — required for `/api/embed` on non-sports categories (Voyage AI embeddings, free tier).
- `KALSHI_API_KEY` — present in `.env.local` but currently unused; Kalshi market data is public and needs no auth.

## Architecture: three-stage pipeline through Supabase

The frontend never calls Kalshi/Polymarket directly. Data flows through three API routes that run at different cadences:

1. **`pages/api/embed.js`** — the expensive, infrequent job. Fetches raw markets from both platforms, upserts them into `markets`, and computes cross-platform matches into `pairs`. Two matching strategies:
   - **Sports (mlb/nba/nhl/soccer)**: an exact join on the game identifier, not a text match — see "Sports matching" below. No embeddings, no similarity score.
   - **Economics/crypto/politics**: `matchNonSportsMarkets()` — Voyage AI (`voyage-4-large`) embeddings + cosine similarity above `?threshold=` (default 0.78), **then** a hard signature gate (see "Scalar-market matching" below).
   - Query params: `?sport=mlb|nba|nhl|soccer|econ|...`, `?matchonly=1` (re-match stored markets without re-fetching or re-embedding), `?force=1` (re-embed/re-match everything), `?threshold=`.
   - Not called by the page — triggered manually or by a scheduled job (no cron exists yet).

2. **`pages/api/refresh.js`** — the cheap, frequent job. Updates price/volume for markets already in `markets` without rediscovering or rematching. Runs every ~15 minutes from GitHub Actions (see "Automation"). Scoped to markets that appear in `pairs`; last verified run refreshed 46 Kalshi series / 241 rows in 40s.

3. **`pages/api/markets.js`** — what the frontend polls (every 60s). Calls the `get_pairs(sport_tags)` Postgres RPC, which joins `markets` and `pairs` in SQL (chained Supabase JS-client filters were silently failing, hence the raw RPC). Filters stale/expired-date rows and prices outside 0.05–0.95, then shapes for the UI.

`pages/index.js` is a single-file client (category tabs, sort controls, market cards, arb badges) with inline styles — no CSS framework. **One card per Kalshi market, with a leg per Polymarket venue** — see "One card, N venues" below. Arb logic lives in the API now, not the client — see "Executable pricing". The client only reads `market.arb` and keeps the spread ≤ 15 points guard (wider spreads are data errors, not arbitrage — see the Polymarket outcome-price bug).

### Automation

Both jobs run from GitHub Actions, not Vercel cron: the Hobby plan caps
crons at once per *day*, which is not a fix for stale prices. **The repo
has been PRIVATE since 2026-09-29**, so Actions minutes are metered —
2,000 a month on GitHub Free — and much of what follows describes the
public-repo era: see "Going private" below for what moved and why.

- `.github/workflows/refresh-prices.yml` — `/api/refresh`. The cron says
  `*/15` but **GitHub does not honour that**: measured gaps between
  scheduled runs on this repo were 45 minutes to 3.5 hours. High-frequency
  schedules on public repos are throttled hard, so treat stored prices as
  up to a few hours old, not what the schedule says. Kalshi rate-limits
  datacenter IPs, so the per-series fetches run at bounded concurrency
  with retry and `kalshiSeriesFailed` **names** the series — a throttled
  one used to return `{ markets: [] }`, read as a series with nothing
  open, and freeze its rows indefinitely while every counter reported
  success.
- `.github/workflows/match-markets.yml` — **non-sports matching, off
  Vercel**. Politics stopped fitting the 300s ceiling once Kalshi's
  Elections category landed: 12,210 Kalshi rows against 5,458
  Polymarket ones is 66M cosine similarities on 1024-dimension vectors,
  and the JS matcher and the pgvector one both returned **no body at
  all** after 4m40s. A GitHub runner has no such ceiling.

  `lib/matcher.js` is imported by both the route and
  `scripts/match-category.mjs`, so the two cannot drift — the same
  reason `matchNonSportsMarkets` was already shared between `matchonly`
  and normal mode. Needs `SUPABASE_URL` and `SUPABASE_ANON_KEY` as
  **repository secrets** — never inline, private repo or not.

  **A blocking index was tried first and rejected on measurement**:
  scoring only pairs that share a content word lost **55 of 208
  known-correct pairs**, because Kalshi says "SOL" where Polymarket says
  "Solana" and "**real GDP**" where it says "US GDP Growth". Those
  vocabularies not lining up is the whole reason this project matches on
  embeddings, so blocking cannot be made safe here. Don't retry it.

- `.github/workflows/discover-markets.yml` — **two stages per category**,
  daily, sequential with a pause: `?fetchonly=1` then `?matchonly=1`.
  Categories: `mlb nba nhl soccer econ crypto politics`.

  Politics cannot do fetch + embed + match inside Vercel's 300s ceiling —
  matching that category alone takes over two minutes and the combined
  run returned **no body at all**, so the category could not be rebuilt.
  The two halves read different things (the venues, then Supabase), so
  they split cleanly. The fetch stage is re-runnable on its own:
  embedding is capped per call and `embedRemaining` reports what is
  left, so a category with thousands of changed titles converges over
  repeated runs instead of dying.

Both fail the run loudly on non-JSON, an `error` field, or zero rows
updated — **per venue**, since a combined check let `polyUpdated: 0`
ride along on a healthy Kalshi count with a green tick on every run. The
original stale-price bug survived for weeks precisely because a silent
no-op looked like success, and three more variants of it were found in
this one job.

`lib/cronAuth.js` gates both endpoints behind an optional `CRON_SECRET`
(permissive until the var is set on Vercel *and* as a repo secret).

### The refresh poll list, and the two bugs that froze politics

**Measured 2026-09-03: the Kalshi side of politics was 8.3 HOURS stale
while sports, crypto and econ were 77 SECONDS fresh** — and the job
reported `kalshiUpdated: 1743`, `kalshiSeriesFailed: []` and an empty
unpolled list on the same run. 186 of 278 displayed politics cards were
frozen. Two independent causes, both in `/api/refresh`:

1. **`seriesOf()` returned null for anything not starting with `KX`.**
   Kalshi's newer series carry the prefix and **its older ones do not**:
   `HOUSENH1`, `SENATEAR`, `GOVPARTYOR`, `CONTROLS`, `RSENATESEATS` and
   74 more are live, paired and rendered. Every one derived to null, so
   none was ever added to the poll list and none could ever refresh.
   The rule now lives in `lib/kalshiTicker.js`, shared with
   `lib/embedGate.js` — leading capital plus a dash, which still returns
   null for Polymarket's numeric ids. `scripts/kalshi-ticker.test.mjs`
   pins both directions.

2. **A series is not one page.** `KXHOUSERACE` lists **706 open
   markets**; the fetch asked for `limit=200` and read the first page,
   so 506 paired rows could never refresh however often the job ran.
   It now follows the cursor, capped at `KALSHI_MAX_PAGES` and
   **reporting** which series paged and which hit the cap.

**The alarm for exactly this could not report it.**
`kalshiSeriesUnpolled` is documented above as the counter that must stay
empty. It was `[null]` — because every non-KX ticker mapped to the SAME
null and a `Set` collapsed 79 distinct frozen series into one entry,
which reads as a stray rather than as a category-wide outage. Underivable
tickers are now reported separately, **as tickers**, since there is no
series name to report. A diagnostic that folds N failures into one value
is the same class of bug as one that cannot be non-empty.

Note the shape: every counter was green, and the only thing that
revealed it was comparing `priceAgeSeconds` per category against the
others. **Check freshness per category, not in aggregate** — an average
over four categories hid an 8-hour outage in one of them.

**Fixed, measured 2026-09-03**: series polled 124 -> **233**, Kalshi rows
updated 1,743 -> **2,610**, paired-but-missed 225 -> **44**, and the
stale politics cards went **186 -> 0**. Median Kalshi age is now ~47s on
every category. A full run takes **67s** against the 300s ceiling.

**Widening the poll list drew rate limiting**: the first run at 233
series took 16 straight `HTTP 429`s, and three retries 400ms apart is
not a retry against a throttle — it is three more requests into it.
A 429 now honours `Retry-After` and backs off 1.5/3/6/12s over five
attempts, because a series that exhausts its tries freezes until the
next run, which is 45 minutes to 3.5 hours away.

### The scheduled refresh runs in the runner, not on Vercel

**Measured 2026-09-07: Fluid Active CPU at 3 of the Hobby plan's 4
CPU-hours a month** — spent almost entirely on cron traffic hitting our
own API, with essentially no visitors on the site.

`refresh-prices.yml` used to curl `https://housedge.vercel.app/api/refresh`,
so every tick was a serverless invocation: ~8-12 a day at ~90 seconds
each. Nothing about reading two public venues and writing Supabase needs
a serverless function, and Actions minutes are free and unmetered on a
public repo, so the loop moved to the runner — the same move
`match-markets.yml` and the m15 jobs already made.

- **The job is `lib/refreshPrices.js`, not the route.** `runRefresh()`
  is called by both `scripts/refresh-prices.mjs` (scheduled) and
  `/api/refresh` (the browser), so the two cannot drift. Same reason
  `lib/matcher.js` is shared with `match-category.mjs`.
- **The route is untouched and still matters.** `pages/index.js` asks
  for a refresh whenever what is on screen is over three minutes old,
  and that on-demand path is what keeps freshness at ~3 minutes rather
  than the 45 minutes to 3.5 hours the throttled cron manages. Deleting
  the route to "finish the move" would undo the freshness work.
- **`ifStale` is resolved by the CALLER.** The route floors an
  unauthenticated request at `ON_DEMAND_FLOOR_SECONDS`; the runner
  passes 0 and always reads. The job itself has no opinion.
- Every alarm the workflow's shell used to run moved into the script
  unchanged — per-venue write checks, named `kalshiSeriesFailed`, and
  `kalshiSeriesUnpolled`, which must stay empty.
- Needs `SUPABASE_URL` and `SUPABASE_ANON_KEY` as repository secrets.
  They were already set for `match-markets.yml`.
- **A runner has no `node_modules`.** The first run died with
  `ERR_MODULE_NOT_FOUND` on `@supabase/supabase-js`, which this file
  used in exactly one place — every other read already went through
  `restFetch`. That query is REST now, so the script needs no install
  step, like `match-category.mjs` and the m15 scripts.
- **The pairs read was the last OFFSET pager on a live path.**
  `.range(from, from + 999)` with no `ORDER BY` — the same defect that
  let the embedding read skip rows and buy them again. It is keyset now,
  and a failed read THROWS rather than returning an empty pairs list,
  because refreshing nothing because the read broke is the silent no-op
  this job keeps being rewritten to stop.

**Backed up by a Vercel cron since 2026-12-03.** The box timer stopped
for ~21 hours unnoticed (every category ~77,000s old, movers on the same
box fresh), and the home page never asked for an on-demand read: only the
category tabs did. Now `vercel.json` hits `/api/refresh` every 10 minutes,
read as `ifStale=600` (matched on the `vercel-cron` user agent), so while
the box is healthy it is one freshness read; and the home page asks for a
read like the tabs. A full sweep took 134s; the route states `maxDuration:
300`.

**And now on the box.** `deploy/marketslap-refresh.timer` runs the same
`scripts/refresh-prices.mjs` every 5 minutes for real, where Actions asks
for `*/5` and gets 45 minutes to 3.5 hours. Oneshot, `Nice=10` beside
the recorders, killed at 4 minutes so a hung run cannot pile up; a
failed alarm shows as the unit going `failed`. The Actions workflow runs
alongside until the box is measured keeping prices fresh — check
`priceAgeSeconds` per category on `/api/markets`, not in aggregate — and
is then switched off the same way the recorders were.

### Discovery runs in the runner too

Same move, same reasons, applied to the second largest consumer.
`discover-markets.yml` curled `/api/embed` twice per category plus
`/api/prune`; politics alone spends 86-109s of that.

- **`lib/discover.js` / `lib/pruneMarkets.js`** hold the jobs as
  `runEmbed()` / `runPrune()`, returning `{ status, body }` so the route
  maps it to HTTP and `scripts/discover.mjs` reads the body. The routes
  are KEPT — every hand-hittable mode (`?fetchonly=1`, `?matchonly=1`,
  `?dry=1`, `?explain=`, `?reprobe=1`) still works, and both callers run
  the same function.
- **This one needs `npm ci`** where the refresh and m15 scripts do not:
  `lib/discover.js` reads through supabase-js in a dozen places, and
  rewriting all of them as REST would be a large change to the most
  heavily commented file in the repo. Once a day at ~20s is a fair price.
- **`VOYAGE_API_KEY` is now needed as a REPOSITORY secret**, not just in
  Vercel. Sports categories never embed, so a sports-only run does not
  need it; the script warns up front rather than leaving you to decode a
  Voyage 401 from a runner that never needed a key before.
- Every alarm the workflow's shell ran moved into the script unchanged —
  incomplete Kalshi sweeps, `embedSpend.alreadyEmbedded`,
  `truncatedReads`, and the both-venues-keyed-but-zero-joined check.

**The first non-sports runner run exposed a long-standing write bug.**
Econ came back green with `marketsUpserted: 12949` and a warning nobody
had ever seen:

```
21000  ON CONFLICT DO UPDATE command cannot affect row a second time
```

Postgres refuses a statement naming the same row twice, and PostgREST
fails the **whole batch** — 50 markets unwritten, reported only as a
smaller `marketsUpserted`. Econ hits it because its Polymarket side is
**five overlapping tags** (federal reserve, interest rates, CPI,
recession, GDP) and a Fed market carrying two of them is fetched twice
and concatenated into `allMarkets`.

It had been happening on Vercel too. The old shell workflow printed
`writes.*Errors` only in the MATCH stage, never the fetch stage, so the
fetch stage's write failures had no surface at all.

`upsertRows` now dedupes on the **conflict target** — keyed on
`onConflict` rather than on `"id"`, so the pairs table's
`(kalshi_id, polymarket_id)` is covered by the same rule — and reports
`duplicateIdsDropped`. Done at the choke point every write passes
through, so no future caller has to remember.
`scripts/upsert-dedupe.test.mjs` pins last-wins, the composite target,
and that a clean batch is passed through untouched.

### Some Kalshi markets have no dash, because the market IS the series

`seriesTickerOf` required a dash — `<SERIES>-<event>-<outcome>` — and
returned null otherwise. **`KXTRUMPRESIGN` and `KXTRUMPREMOVE` are
single-market series**: `/series/KXTRUMPRESIGN` exists ("Trump resign")
and `/markets?series_ticker=KXTRUMPRESIGN` returns one ACTIVE market
whose ticker is that same string. Both are paired and rendered, and
both derived to null, so `/api/refresh` could never poll them.

Same freeze as the KX-prefix assumption, two markets wide instead of 79
series — and found the same way: by an alarm that names what it cannot
derive rather than counting it. `kalshiUnderivableIds` had been in the
response all along; nothing checked it until the job moved to the runner.

A dashless ticker is now its own series. Safe in the other direction
too: a multi-market series ticker stored as a market id would poll that
series, match no market, and land in `kalshiPairedMissed` — visible,
rather than silently unrefreshable.

**It also mattered in `lib/embedGate.js`**, where `allowEmbed` treats a
null series as "never gate" — a path that exists for Polymarket, the
scarce side. So a dashless Kalshi market was escaping the series gate
entirely and being re-embedded whether or not it had ever paired.

### A closed Kalshi market kept rendering (2026-09-30)

**Every leg was ~3 minutes old except three econ legs at ~13 days**:
`FEDHIKE-26DEC31` and `KXFEDDISSENT-26SEP-MICH`/`-NEEL`, all
`status: finalized`, all closed 2026-09-16 at the September FOMC.
FEDHIKE is `can_close_early`: the Fed hiked, it closed that afternoon
and settled YES, while its stored `close_time` still said Dec 31 — so
the card showed 94/95, "93 days to resolve" and `profitable: true`
against a Polymarket US book, on a market that no longer existed.

Nothing was broken the way the alarms look: the `status=open` poll
correctly stopped returning it, it was counted in `kalshiPairedMissed`
("settled, expected"), and `/api/markets` only hid **sports** pairs,
by game date. And it never leaves on its own: the matcher re-pairs every
stored Kalshi row whatever its status, and prune never deletes a paired
row.

`lib/kalshiClosed.js` now closes the loop. The refresh looks up every
paired-but-missed ticker via `/markets?tickers=` (any status, 50 per
request) and splits them: **closed** ones get their real `close_time`
written back — nothing else, not `updated_at`, so the age stays honest —
and are named in `kalshiPairedClosedIds`; **`kalshiPairedMissedOpen`**
(Kalshi says `active`, the poll missed it) fails the run; unknown ids
and failed lookups are named as warnings. `/api/markets` hides any pair
whose Kalshi `close_time` has passed, counted as `hidden.closed`.
`scripts/kalshi-closed.test.mjs` pins it with fixtures copied from the
live responses.

Both pairs were also **wrong matches**, worth a matcher look: FEDHIKE
("any hike by Dec 31") against .us "Another Fed Rate Hike in 2026?"
(`hike2`), and September's per-member dissent markets against
Polymarket's December dissent *counts*. The matcher still re-pairs
closed markets daily; skipping Kalshi rows past `close_time` there
would stop that at the source.

### Price freshness

Three layers, because the scheduled job alone cannot deliver what a
reader expects from a prices page:

1. **GitHub Actions** — the floor. Asks for `*/5`, gets 45 minutes to
   3.5 hours. Runs whether or not anyone is looking.
2. **On-demand** — `/api/refresh?ifStale=<seconds>`. The page asks for a
   read when what it is showing is over `ON_DEMAND_AFTER_SECONDS` (180)
   old. The person with the page open is the one for whom fresh prices
   matter, so their visit is what triggers the work.
3. The **↻ button** passes `ifStale=0` and always reads the venues. It
   used to re-read the database and return instantly, which looks like a
   working refresh button and is not one.

**The cooldown is server-side**, and is a one-row `updated_at` read
rather than a timer — serverless invocations share no state to keep a
timer in. A hundred open tabs produce one venue fetch. A *failed*
freshness read falls through and refreshes: skipping on error would turn
a Supabase blip into "prices are fine", which is the failure mode this
whole area exists to stop.

On-demand failure is silent by design. If `CRON_SECRET` is ever set, the
browser's call starts 401ing and the page must keep working exactly as
before, just with older numbers.

**To get a real interval**: point an external cron (cron-job.org is
free and goes to every minute) at `/api/refresh`, or move to Vercel Pro,
whose crons have a 1-minute minimum against Hobby's once-per-day. The
binding constraint on Hobby is **Active CPU: 4 CPU-hours/month
included** — a ~10s refresh every minute is ~43k runs and blows through
it; every 5 minutes is ~8.6k runs and fits. Supabase's 5GB egress is the
next ceiling after that.

### Sports board (`/sports`, `/api/sports-board`)

The sports scanner runs on its OWN server, not the recorder box, which
has 1GB against a scan's ~700MB peak. It rewrites `data.json` every 5
minutes as `{ scannedAt, rows, arbs }`.
- **The site never touches the odds feed or its key.** `/api/sports-board`
  fetches `SPORTS_BOARD_URL`, with `SPORTS_BOARD_TOKEN` as a bearer if
  set; both are server-only, never `NEXT_PUBLIC_`.
- **What passes is a whitelist** (`lib/sportsBoard.js`). The feed's
  license allows showing derived results and forbids passing on the raw
  feed, so a field the scanner adds later reaches nobody until it is
  named there.
- **Dropped on purpose:** the scanner's bankroll `stake`, its research
  `lead` tag, its `source`, and any non-https link.
- **A body that is not a board is a 502,** never an empty board.
- **No +EV past results anywhere (board v64, 2026-12-21).** The Learn tab
  dropped "What the history says", the "Leads only" chip, the lead tags and
  the backtest figures under the flags (owner: the history is not a good
  enough read to show), and the site's pages took their copies down. Rows
  still carry `lead`; the whitelist never passes it. Learn explains
  every flag, says how each sport settles, and goes amber when the scan is over 10 minutes old (two
  failed scans in a row at the 3-minute pace; artifact v40, 2026-12-07).
  A leg is marked stale at 5 minutes (`STALE_S`), not tighter, because
  bet365's prices are already 2-3 minutes old when the feed delivers them.
- **Live since 2026-11-29**: the scanner runs on its own Lightsail server
  (2 GB, holds only the Owls key) and serves
  `https://board.marketslap.com/data.json` behind a bearer token, gzipped,
  401 for anything else; `scannedAt` is when the scan began reading odds,
  and a failed scan leaves the last file in place. The home page and its
  menu link `/sports`. First read through the site: 200 in 0.4-0.9s,
  382 rows and 29 arbs.
- **The home page IS the Pro board app** (2026-12-02 at `/sports`; at `/` since 2026-12-03), not a page of our own:
  `public/sports-app/index.html`, served by a rewrite in `next.config.mjs`,
  built by `scripts/build-sports-app.mjs` from the scanner's board (the
  "MarketSlap Pro" artifact; its own repo builds it with the scan inlined).
  A first version re-drew the board in our own React and looked nothing
  like it; free and Pro must be one product.
  - **The build only changes what a public site needs**: no inlined scan
    (it reads `/api/sports-board`, or `?tier=member` when `/api/me` says
    someone is signed in, every 30 seconds, in the app's own loop shape:
    one `pollT` timer, stopped while the tab is hidden and restarted by the
    app's visibilitychange listener, so a timer the build does not clear
    would stack a loop per tab switch), `locked` counts as sign-up/pricing
    cards, the Pro badge only for a reader with arbs, site nav and a legal
    footer, and the Tracker behind the slice of the artifact db API the app
    uses (see the Tracker bullet below). Every edit
    is an exact match that must hit once, so an app change that moves one
    FAILS the build instead of shipping a page with a piece missing.
  - **Tracker (2026-12-02): in the member's account** (`tracked_bets`,
    0037, via `/api/tracker`, `lib/tracker.js`); signed out it stays in the
    browser (`ms-tracker`), and a browser's bets move into the account once
    on sign-in, never overwriting one already there. Results:
    `/api/tracker-settle` (cron) grades pending bets from the
    scanner's results feed, `SPORTS_RESULTS_URL`
    (`https://board.marketslap.com/results.json`, live 2026-12-03, same
    token as the board, rebuilt every 30 min, a line graded 3.5h after its
    game began; run every 15 minutes here since 2026-12-20, was 3 hours,
    which left a 1 PM game's bets pending past 5 PM), keyed EXACTLY as the board keys a line
    (`event|market|subject|point|side`). Inert until that variable is set;
    `/api/me` reports `features.trackerResults` so the Learn text only
    promises automatic results once they exist. A void the venue does not
    refund is left for the member (below), and a line still ungraded 7 days on
    says so. `scripts/tracker.test.mjs`. Since board v48
    (2026-12-12) the arb and promo sheets track with a full-width button and
    then show what the SAVED stakes lock in (`sheetTrk`, reading `st.bets`,
    which the site fills from either store); Untrack deletes through it.
  - **A tie pays 50c a contract at an exchange, not a refund
    (2026-12-24)**: results.json gives one outcome a line and no venue, so a
    tied NFL moneyline (Ravens at Steelers, 2026-12-20, 13-13) reads "push".
    `legOutcome` stores it as `tie` (profit = stake x (decNet / 2 - 1)) where
    `paysHalf` says so. That is the board's own function (v65); the page's
    copy is the app's, and the test compares the two. Kalshi and Polymarket US:
    `h2h` only. Novig: `h2h` and its halves, quarters, and periods (its NFL and
    NBA winner filings, `ptc07232611458` and `ptc09292630399`: "each receive
    $0.50"). ProphetX: the same plus spreads, totals, and team totals landing on
    the number, on lines first listed from 2026-12-16 (some bowl lines are
    older and refund). Sportsbooks, `h2h_3way`, `btts`, and props refund. The
    board has no Kalshi or Polymarket US leg on a period moneyline.
  - **Fair-price results are held, not booked**: a void at Kalshi, Polymarket
    US, Novig, or on a ProphetX GAME LINE (any period; since 2026-12-16)
    settles at a price the feed does not carry, so the bet stays pending with a
    note. Only the sportsbooks give the stake back, and ProphetX on player
    props: `refunds(market, venue)`, the board's own function (v66), which the
    test compares with the page's as it does `paysHalf`. A Novig spread or total
    landing on its number waits too. "Push / void" on one of these asks the
    member what the venue paid back (board v67, 2026-12-24), kept as
    `results[i].paid`: dollars, stake included, only on a `void`, so that leg's
    profit is paid - stake. Left empty, no `paid` is stored, the stake counts as
    returned, and the card says the venue may have paid something else. It can be
    added or changed on a settled bet, whose `settledAt` stays. `checkDoc`
    refuses anything else, `profitOf` matches the page's, and the settle job
    never writes `paid` and only touches a bet still pending, so an amount typed
    while it runs is not lost.
  - **`tie` on +EV rows (board v67, 2026-12-24)**: the chance the line ends
    level, 0 to 1, only where that venue pays 50c a contract for it. The page
    tells a number, `null` (not known), and no key at all apart, so it is added
    by `cleanRow`, not `ROW_FIELDS`, where a missing key becomes null. On those
    rows `p` is the chance of winning plus half the chance of a tie; `evNet` is
    p x decNet - 1 on every row. Kelly on the page takes off +EV bets already
    tracked and pending on the same side of a line, at any book.
  - **Several bets on one line (board v65 and v66, 2026-12-24)**: only the id is
    unique, and v66 makes every new one random (v65 picked it from the bets the
    page had loaded, so a second device could pick one in use). A save still
    NEVER overwrites, for a tab opened before v66 and for bets kept in a
    browser: `insertBet` files it under a fresh id and answers with it, the
    browser store does the same, and the sign-in import keeps both.
    `trackedAt` tells the same bet sent twice from another bet: v66 sends a
    failed save again unchanged, in case the first one landed. `set` is only
    ever a new bet; changes go through `update`. The bets read is paged: it
    asked `limit=2000` and PostgREST gave 1000.
  - **Polymarket US on the board (scanner, 2026-12-24)**: `-v2` games are
    found and links already drop `-v2` from the path. Every price is after
    0.11 x p x (1 - p), so a member over $10,000 in 30 days or in a new
    account's first 7 days pays less than shown. `limit` is dollars at the
    best /book price holding a whole contract. It was first on the board
    2026-12-04 ~14:06 UTC, already at 0.11, so the arb log needs no fee
    correction. Promo hedges never use it.
  - **Board settings follow the member (board v49, 2026-12-12)**: the app
    writes `collection("prefs").doc("board")` (books off, stake, filters,
    ~600 bytes, `at` = newer wins) beside its own localStorage (`evboard2`).
    The build's db stand-in ROUTES BY COLLECTION NAME (`bets`, `prefs`; any
    other name is refused): signed in, `/api/prefs` (GET, POST `{ board }`)
    into `profiles.board_prefs` (migration `0039`) through the
    `lib/boardPrefs.js` whitelist, an older `at` never overwriting a newer
    one; signed out, `ms-prefs` in the browser. Not in the Auth metadata:
    that rides in the sign-in cookie. Before v49 the stand-in ignored the
    name, so a "prefs" write would have landed among the tracked bets.
  - **`ended` (scanner, 2026-12-12)**: arbs from the last hour that are no
    longer arbs, re-priced at the same two venues; legs may be `gone`. The
    whitelist passes them as `ended` (capped at 3,000 and 1.5MB,
    `endedTruncated`), only to readers with arbs; the page uses them to
    update an open arb sheet. NEVER counted: not in arb counts, the arb log,
    the landing or the locked counts.
  - **The bar must wrap wherever the site nav takes its own row** (under
    640px). The app wraps only under 420px, so a 430px phone scrolled
    sideways to 632px until the build's CSS wrapped it too (2026-12-06).
  - **To re-sync** after the scanner changes the app: read the artifact,
    save its HTML, `node scripts/build-sports-app.mjs <file>`, look at it.
  - **The whitelist still decides what reaches the page.** `propLimit`
    (Pinnacle's own prop cap) is never passed; since 2026-12-04 the scanner
    sends a yes/no `lowLimit` (cap of $250 or less) on rows, arbs and the
    sportsbook leg, which is passed, and the app's own `lowLimit()` reads it. Its lead tags are computed in the browser from public fields.
  - **Scanner facts, 2026-12-04:** bettable books are DraftKings, FanDuel,
    BetMGM, Caesars, bet365, Fanatics, Hard Rock, BetRivers, Bally
    Bet, plus Kalshi, Polymarket US, Novig and ProphetX; Pinnacle, Circa,
    Station, South Point, Wynn, Betr and the offshore books feed the fair
    price only and are never offered. Pregame only.
  - **Sports, 2026-12-07:** NFL, college football, NBA, NHL, Premier League
    (`soccer_epl`) and Champions League (`soccer_uefa_champs_league`); MLS
    (`soccer_usa_mls`) is built and returns late February. Soccer results are
    `h2h_3way` (subject home/draw/away, each its own Yes/No line) and `btts`,
    settled on 90 minutes plus stoppage. NHL's spread is the puck line,
    `_p1` is the 1st period, no regulation-only markets. All pass the
    whitelist unchanged (it names fields, not values); `SPORT_NAMES` gives
    each a display name, and the FAQ lists the sports from
    `/api/board-summary`, so a new sport needs a name there and nothing else.
  - **The scanner runs on a 4 GB server since 2026-12-07** (same IP,
    hostname, token and URLs) and scans every 3 minutes round the clock,
    plus a scan when a game reaches a fixed time before kickoff, so
    data.json normally reads 0-3 minutes old. The site's copy says "every
    3 minutes", and the arb log's `summarize()` counts a one-scan arb as
    open up to 3 minutes. Every Polymarket US price is re-read from that
    venue's own book and shown at the first level holding a whole contract
    (`limit` is the dollars there); unchecked or dust prices are left out,
    so .us rows come and go more than other venues' by design.
    `/api/arb-record` sends `X-Board-Background: 1` (`fetchBoard(env,
    { background: true })`) so the cron never counts as a person; page
    reads must never send it. **The scanner no longer reads it** (it no
    longer slows down when nobody is looking) but asked us to keep sending
    it: a capped odds plan would bring the slowdown back.
  - **Every 2 minutes since 2026-12-13** (inplay-lab #72; was 3): the board
    is written ~24s after `scannedAt` (was ~44s); lead scans and the hourly
    restart unchanged; file shapes unchanged. Site copy says "every 2
    minutes", and `summarize()` counts a one-scan arb as open up to 2
    minutes, so older durations read short, never long. An ended arb leaves
    data.json up to a minute sooner, so arb-log gaps only get shorter.
  - **Board v60-v62 and `evEnded` (scanner, 2026-12-17)**: v60 adds a Learn
    section ("The fair price, and what 'power' means"); v61 opens a +EV card
    (or its "Details" button) on a sheet like the arb sheet (EV ring,
    editable price and stake, Kelly's stake, fair chance, books in the fair
    price, flags, full-width "Track this bet" saving the typed price and
    stake); v62 shows "Pays $X" (stake included) and "EV +$Y" on cards, the
    sheet and tracked +EV bets. data.json's `evEnded` (at most 2,000): +EV
    prices from the last 60 minutes that left the board, priced (a row plus
    `ended: true`, EV the latest) or `gone` (identity only:
    `EV_GONE_FIELDS`). `sanitizeBoard` passes it capped (`MAX_EV_ENDED`,
    1MB, `evEndedTruncated`); `limitBoard` sends it only to readers with
    +EV, as `ended` goes only to readers with arbs, so a free reader's open
    sheet says "Not in the latest scan". NEVER counted: not +EV prices on
    the landing, the locked counts, or any log. **A +EV bet's dollar EV is
    an average over many bets like it, never "locked in"; only an arb's
    profit is.**
  - **Cadence (scanner, 2026-12-17)**: a scan uses about half the CPU it did;
    the cycle holds 2 minutes while CPU allows and stretches on a heavy
    slate (about 2.5 minutes, at most 6). Public copy keeps "every 2
    minutes" (owner, 2026-12-18: "about" reads as sloppy; share card
    `og-2026-12-18b.png`). The arb log already keys on
    `scannedAt`; `summarize()`'s fixed 2-minute pad reads short, never long,
    on a stretched scan. SportsGameOdds is gone from the scanner (it
    restored some Fanatics, BetMGM, Caesars and bet365 prices the outlier
    check hides), so a few fewer arbs and +EV rows at those four books. No
    field changes.
  - **Novig charges takers pregame (scanner, board v53, 2026-12-12)**:
    0.03 x P x (1 - P) a contract (Novig's catalog `fee.preGame.coefficient`;
    its app shows 45.0% as "45.7% after fees"), netted into every Novig
    `decNet`, arb return, +EV and promo hedge. Novig arbs read ~1.5% lower at
    even money. Each scan also re-reads Novig's own book for games with a
    Novig arb leg, so its price, `limit` and `ageS` are Novig's at that
    moment, and a side with under a contract is removed (an arb can go to
    `ended`). No data.json field changed. Site copy must not call Novig free.
    **The fee began 2026-12-01 00:00 ET** (Novig's changelog and its page
    of the old schedule, read 2026-12-24; pregame was free before, and live
    went from 0.03 to 0.06 on 2026-10-15). Past-results figures re-price
    EVERY earlier Novig leg with it (`NOVIG_FEE_BEFORE`, Arb days
    workflow): exact from 12-01, and understating only the log's first
    days (11-28 to 11-30), never overstating. Say so as "Novig legs
    re-priced with its current pregame fee".
  - **ProphetX shows a percentage too (board v55, 2026-12-12)**: under the
    American odds on +EV cards, Tracker tiles and the sheets, like Kalshi,
    Polymarket US and Novig; its sheet line reads "71.4% in the ProphetX app"
    (no "¢ a contract": it shows the percentage alone). Template only.
  - **Arb size filter (board v56, 2026-12-13)**: "asize" on Arbs ("Any size"
    to "$1,000+", default "$100+") hides an arb whose total stake room at the
    shown prices is under the bar; the page computes room from each leg's
    `limit`, `dec` and `decNet` (`arbRoom`), unknown room passes. `asize` is a
    board setting (`lib/boardPrefs.js`). data.json arbs carry the same figure
    as `room` (null when unknown), whitelisted. **The site counts an arb only
    when room is null or $100+** (`isCountedArb` in `lib/sportsBoard.js`, with
    the 10% cut): landing, locked counts, and the arb log (`smallSkipped`).
  - **Stale sportsbook copies are filtered (scanner, 2026-12-13)**: a book's
    price unchanged for 10+ minutes while other books moved against it is
    left out. Fewer arbs on game days, especially at 1%+. **Arb-log episodes
    from before then with a DraftKings, FanDuel, or bet365 leg may be stale**,
    as with Fanatics; `exclude_venue` takes a comma list.
  - **Fanatics prices are checked against the market (scanner, 2026-12-12
    ~20:30 UTC)**: Owls' raw Fanatics feed sometimes stopped updating after
    a line move, so the board showed prices the app no longer offered. The
    scanner now keeps a Fanatics price only if 2+ other US books (Pinnacle
    counted, exchanges not) quote the same side and line and it is no more
    than 2 points of implied probability better than their median. Fanatics
    arbs went 45 -> 8 on the scan measured. **Arb-log episodes with a
    Fanatics leg from before then are suspect**: past-results figures are
    run with `exclude_venue=fanatics` (Arb days workflow), which took the
    ad's median morning at $500 per arb from $42 to $28.58, so the ad
    quotes $1,000 per arb ($49, Dec 5-11). Fanatics `ageS` will later read
    the price's real age, so it may look older; the field is unchanged.
  - **The arb log's 12-minute gap is safe for Polymarket US arbs** (scanner,
    2026-12-07): a real .us arb drops out of data.json for at most about
    one scan while its book is re-checked, and comes back with the same
    game, market, line, side and venue. What can change is the price and
    the OTHER leg's book, when another book takes the best price on that
    side; that changes the arb's legs and so starts a new episode, for
    every venue alike.
  - **State links are the app's own** (`appLink`, from the scanner's rules
    of 2026-11-29, BetRivers added 2026-12-08, board v42): no state in what
    the scanner sends; with a state picked, BetMGM, Caesars, bet365 and
    BetRivers (`www.betrivers.com` -> `<st>.betrivers.com`) get their
    state's URL. Since 2026-12-08 every venue has a link: Caesars,
    Fanatics (onelink), Bally Bet and BetRivers send bet-slip links, and an
    alternate prop line with no id of its own links to the game page.
    `safeLink` re-serialises a link through `new URL()`, which leaves these
    byte-identical except that a RAW `"` becomes `%22` (same request). The
    state and the
    app's settings live in localStorage (`evboard2`), said in the privacy
    page. `lib/stateLinks.js` went with the old page.
  - **Promo converter (board v46, 2026-12-10)**: a Promos tab turns a
    sportsbook promo (bonus bet, no-sweat, profit boost, cash) into cash by
    hedging the other side elsewhere. Its data is the scanner's `promo.json`
    (`SPORTS_PROMO_URL`, same server and token as the board), read by
    `/api/sports-promos` through `sanitizePromos` in `lib/sportsBoard.js`: a
    whitelist like the board's, `propLimit` turned into the yes/no `lowLimit`,
    and cut (`truncated`) past 4MB because Vercel refuses a function response
    over 4.5MB (the file was ~2.4-3.9MB raw at launch). "Running now" lists
    DraftKings' and Bally Bet's public promos (`offers`). The build blanks
    the app's inlined `PROMOS`/`OFFERS`, points `loadPromos()` at the route,
    keeps it retrying, and skips the read while the tab is hidden.
    `scripts/sports-promos.test.mjs`.
  - **The converter is Pro only (owner, 2026-12-11)**: entitlement `promo`
    (Pro or a day pass; the retired arbs-only and +EV-only plans do not carry
    it). The route has the board's two URLs: public and cached (every line
    in off/preview, the locked view once `on`) and `?tier=member` (by plan,
    `no-store`). A locked read carries `promos: []` and `locked.promo`
    (`promoSummary`: lines by sport counted exactly as Pro's default view
    counts them, and the best bonus-bet conversion), never a line; the
    public `offers` stay free. The build's `sitePromos()` hides the
    converter behind a lock card, and "Use in converter" leads to it. The
    first read waits for `/api/me` so Pro never draws the locked view first.
    Tracking promos is Pro in effect (only Pro can open a promo sheet); the
    tracker still accepts `kind: "promo"`. Pricing, the FAQ and sign-up list
    it as a Pro feature. `scripts/accounts.test.mjs` drives the route as
    signed out, free, Pro, the retired arbs-only plan and a day pass.
  - **Hedge size (board v57, 2026-12-14)**: a long promo price needs a
    hedge many times the promo (a $100 bonus bet at +1250 is hedged with
    ~$1,150), so the app uses an exchange hedge only if its `limit` covers
    the hedge stake for the entered amount (`pFits`), falls back to the next
    hedge in `h`, and the sheet says "Only $X at this price at <exchange>:
    lower the amount or hedge at another book" when the amount outgrows it;
    a sportsbook's limit is per account and unknown, so never blocks. The
    scanner puts an exchange hedge in `h` only if its size covers a $50
    bonus bet's hedge at the longest promo price. `promoHedge` in
    `lib/sportsBoard.js` is the server's copy of the rule at the default
    $100 bonus bet, used by `promoSummary` (the locked counts) and
    `converterByBook` (the public pages), so they count what Pro's default
    view shows. Whitelist additions: top-level `offersAt` (when the books'
    offer pages were read; the lines' own age stays `scannedAt`) and, on
    offers, `starts` and `seen`. `/promos` shows "seen N min ago" and
    the two read times. Offer facts (inplay-lab): the `offers` come only
    from DraftKings' and Bally Bet's public pages (the other books publish
    nothing readable); `states` are the book's own, upper case, may hold
    AB, ON or PR, and an EMPTY list means no restriction was published, not
    "everywhere"; `convert` set means the converter can use it;
    `boost` set means a fixed boosted line, never convertible;
    `parlay_boost`/`sgp_boost` types are not hedgeable.
  - **promo.json is a SELECTION, so a file median is not a market figure**
    (inplay-lab, 2026-12-14): the 8 lowest-hold prices per book, sport,
    kind and odds band, short odds included, so a median over its lines
    reflects which bands the file lists. The public `typicalBonus` is now
    the median across GAMES of each game's best bonus-bet conversion at
    promo odds +200 to +500 (`TYPICAL_BAND` in `lib/promoPublic.js`;
    `typicalGames` says how many games it rests on), computed from the
    selection until the scanner publishes the same figure from the full
    set, which it offered. Never show `bestBonus` publicly: the first live
    read put a single thin exchange offer at 94.8%.
  - **Nothing past +500 is counted (owner, 2026-12-14)**: a bonus bet's
    hedge grows with about the square of the promo odds (a $100 bonus bet
    needs ~$140 of cash at +200, ~$420 at +500, ~$900 at +1000, ~$1,150 at
    +1250), and the keep rate falls past +500 (72% at +300..+499, 63% at
    +500+ on the Dec 10 scan), so a longer line costs more cash to keep
    less, and most readers cannot put up ten times the bonus. The v57 size
    check only says whether an EXCHANGE can fill the hedge, not whether the
    reader can. `PROMO_MAX_DEC` (6.0) in `lib/sportsBoard.js` caps what
    `promoHedge` returns, so the locked counts, `bestBonus` and the public
    counts all stop at +500; the free calculator warns when the hedge is
    over `PROMO_HEDGE_WARN` (5) times the amount (so +500 itself never trips it) and points at +200 to
    +500. The converter itself opens on "No max odds" and ranks by kept, so
    its first rows are long shots; inplay-lab has been asked to default
    the max odds to +500 and add a "hedge up to $X" filter with the hedge
    stake on every row. Until then Pro's default view can list more lines
    than the site counts.
  - **Board v58 (2026-12-14)**: one Learn sentence, "60% to 75% of a bonus
    bet is typical on game lines at +200 to +500, more at longer odds" (was
    70% to 85%). The public copy (calculator, FAQ, /promos, the guides)
    says the same range and band, so free and Pro agree. NBA slate facts
    say "tip off".
  - **Board v59 (2026-12-14), the three asks landed**: the Promos tab opens
    on "Up to +500" (`pmax`; "No max odds" is now the value `any`, a saved
    "" opens at +500); a "Hedge up to $X" select (`phedge`: "", 100, 250,
    500, 1000, 2500, a board setting like `asize`) keeps only lines whose
    hedge stake at the entered amount is at most that; every list row shows
    its hedge stake; Learn's "Hedge size" bullet gives the cash figures
    ($140 at +200, not $130: a +200 line hedges near -222); the empty-list
    message names "No max odds" and "Any hedge". Our server counts already
    stop at +500, so they match Pro's default view again.
  - **promo.json `bonusValue` (v59, once the scanner is redeployed)**: the
    Thursday `promo_value` figure every scan, from the same function:
    `{ builtAt, amount: 100, band: [200, 500], hours: 120, minGames: 4,
    minBooks: 3, bySport: { <sport>: { games, byBook: { <venue>: { cash,
    games } } } }, overall: { games, byBook } }`. `cash` is the dollars a
    $100 bonus bet converts to (rounded), the median across that book's
    games of each game's best game line at +200 to +500 hedged elsewhere
    with size. ABSENT MEANS UNDER THE BAR, never zero (a book under 4 games,
    a sport under 3 such books; NFL is usually missing Monday and Tuesday
    since only games within 5 days count); `overall` pools sports per
    book, weighting by that day's games, null under the bar; the whole
    field is null if a build did not run. `sanitizeBonusValue` passes it,
    `/api/promo-offers` carries it, and `bookBonusLine` makes the pages
    quote it ("a $100 bonus bet converts to about $71 profit there, the
    typical across 18 games") over our computed `typicalBonus`, which stays
    as the fallback until the field is live.

    2026-12-17; ids `bb1`...)**: per sport, what a $100 bonus bet converts
    to in cash at each sportsbook on the next 5 days' games, best first:
    per book the median across games of each game's best game line (no
    props) at 2-to-1 to 5-to-1, hedged at another book or an exchange with
    size for the $100 hedge, rounded to the dollar; a book needs 4 games, a
    sport 3 books; absent on other days and below the bar. Names no bet and
    no price. Up to six on a Thursday; drafts pick one or two. `url` is
    null, so `sportsFacts` links the free calculator. This is the figure
    to prefer over anything computed from promo.json's selection; it was
    asked for daily in promo.json so the public per-book pages can read it.
  - **Tracked promos** are `kind: "promo"`, ids `promo-<hash>` (migration
    `0038` widens 0037's id check), legs carrying `promo: true` plus `free`
    (bonus bet) or `refund` (0-1, no-sweat). A losing free leg costs 0, a
    losing no-sweat leg stake x (1 - refund). An arb or promo whose two
    sides grade the same way (both won or both lost) is HELD with a note,
    never booked (scanner's rule, 2026-12-10).
  - **Arbs over 10% are suspect** (v46): the page hides them by default
    ("Hide 10%+"; every one on the scan that prompted it had a stale bet365
    NBA prop leg). data.json still carries them and Pro still receives them,
    but nothing the SITE counts does: the arb log skips them
    (`suspectSkipped`), `summarize()` drops earlier episodes whose return
    went over 10% (`suspectExcluded`), and the landing's counts and the free
    view's locked counts leave them out. `isSuspectArb` in
    `lib/sportsBoard.js` is the one test.
  - **The state follows a signed-in member (2026-12-07)**, in their own
    Supabase Auth metadata (`board_state`; no table, no migration): `/api/me`
    returns `prefs.state`, `/api/prefs` writes it as the user (same-site
    POST, two letters or "" only, the rest of the metadata kept, since the
    referral and age agreement live there too). The build's `siteState()`:
    the account's state wins over this browser's, a browser's state goes up
    once when the account has none, and every change after is saved.
    Signed out nothing is sent. `scripts/accounts.test.mjs` covers the route.

### The arb log and the daily post drafts (`docs/marketing-setup.md`)

Two Vercel crons (`vercel.json`; Vercel Pro allows minute schedules).
- **`/api/arb-record`, every 2 minutes**, logs the scanner's arbs as
  EPISODES in `arb_episodes` (0036): one row per arb per stretch of
  consecutive sightings. A gap over 12 minutes starts a new one, stretched
  to the gap since the previous recorded scan (`gapFor`, capped at 45) so
  the scanner's 30-minute overnight pace does not split one arb into many. Keyed on
  game, market, line and legs, never on price. `arb_scans` (keyed on the
  scanner's `scannedAt`) makes a scan seen twice count once, and is written
  LAST so a failed episode write is retried. Reads through the same
  `lib/sportsBoard.js` whitelist as the page (`fetchBoard`), so only
  derived results are stored. Service-role only (`lib/serviceDb.js`).
- **A one-scan arb was open "under a scan", not zero minutes**:
  `summarize()` adds the 5-minute scan interval to every duration.
- **`/api/marketing/drafts`, daily 12:07 UTC**, drafts posts with Claude
  from FACTS (`lib/marketing/facts.js`) in two sections, drafted separately
  and EMAILED together for review: **Sports** (the scanner's `facts.json`
  via `SPORTS_FACTS_URL` and the board's token, gated by `sportsFacts`:
  known kinds only, ids prefixed `s_`, refused if built over 30 hours ago;
  plus the arb log's counts) and **Prediction markets** (moves, most
  traded, the biggest cross-venue gap). **Trends only** (owner's rule,
  2026-12-04): never a specific arb or +EV bet, never a price to take, so
  the arb facts are counts and medians and the single best arb is gone. It posts
  nothing. `checkDraft` flags any number not in the facts the post cites,
  banned profit-promise phrases, X length, and arb figures not framed as
  past. Flags are shown, never silently fixed. Weekly arb figures wait
  until the log covers 7 days.
- **Stale movers are left out of the drafts (2026-12-18)**: a venue whose
  newest `movers` row is over 6 hours old is dropped before shaping
  (`freshMoverRows`) and named in the email. The recorder box went silent
  on 2026-12-13 ~00:20 UTC and the drafts quoted the same "over about a
  day" moves for four mornings; the watchdog had been red every run and
  nobody saw it. The watchdog now names `movers` too (1-hour budget).
- **No return in the arb facts, and no most-traded market that is about to
  end (2026-12-23)**: the arb fact is the count and the median minutes open
  (owner, 2026-12-21). `postableRows` drops most-traded rows ending within a
  day before shaping ("BTC 15 min" was `traded1`), except games not yet over.
  Rows store no opening time, so it reads the end. The site's own list keeps
  them.
- **The drafts route refuses to run without `CRON_SECRET`** (503), unlike
  the permissive job routes: it spends API credits per call.
- **Both arb log reads are paged (2026-12-19)** through `lib/restPage.js`.
  The drafts' 7-day read asked `limit=20000`, which PostgREST's 1000-row cap
  ignores, oldest first: the week read exactly "1000 arbitrage pairs" (true:
  27,393 on 2026-12-19) and the 24-hour figure came from whatever of the last day fell
  inside the oldest 1000. The recorder's open-episode read had the same
  `limit=5000`. The Arb days workflow prints the drafts' own figure for its
  window, so a drafted count can be checked against the log.
- `scripts/arb-log.test.mjs` and `scripts/marketing-drafts.test.mjs`.

### Accounts (stage 1: sign-in, plans, referrals; `ACCOUNTS_MODE`)

Built behind a flag and **off by default**, so with the variable unset
every route and page behaves as it did before accounts existed. Setup steps
are in [`docs/accounts-setup.md`](docs/accounts-setup.md); the migration is
`0033`. Billing is stage 2, below.

- **Modes** (`lib/auth/config.js`):
  - `off`: no sign-in at all.
  - `preview`: only `ACCOUNTS_ALLOWLIST` emails can sign in, and the
    public board stays whole.
  - `on`: anyone can sign in, and the public board is the free view.
- **The browser holds no Supabase key and no readable token.** Supabase
  Auth is called over plain HTTP from the API routes
  (`lib/auth/gotrue.js`, not supabase-js, whose auth client keeps tokens in
  the browser). Both tokens live in httpOnly, Secure, SameSite=Lax
  cookies. POSTs also check `Origin`.
- **An Auth outage keeps the cookies.** A 4xx is a rejected token and signs
  the user out; a 5xx or a network error does not. Otherwise every user
  would be logged out on a blip.
- **Sign-in methods:**
  - Email link plus code, from one email: the code covers opening the email
    on another device.
  - Google, through PKCE.
  - No passwords.
- **The page is `/signup`** (`/signin` redirects there), and the same
  buttons log a returning user in.
- **Age and terms are agreed by pressing the button.** A line under the
  buttons says "By continuing, you confirm you are 21 or older and agree to
  the Terms and Privacy Policy". **21+ since 2026-12-09** (was 18+): the
  sportsbooks' age in most states and what ads are targeted at. The stored
  field keeps its old name, `agreed_18_at`: it is data, renaming it buys
  nothing. Members who signed up before agreed to 18+.
- **Responsible gambling (2026-12-09):** `/responsible-gambling`, and every
  footer (`SiteFooter`, the board app's, the markets and fees pages) says
  21+ and gives the helpline. The helpline facts live in `HELP` in
  `lib/legal.js`. **It is 1-800-MY-RESET (1-800-697-3738), not
  1-800-GAMBLER:** a New Jersey court ended the national council's use of
  1-800-GAMBLER in 2025 (the NJ council keeps it), and NCPG launched
  1-800-MY-RESET in 2026. NCPG's site refuses automated fetches, so check
  its chat and help-by-state links by hand. Google's certification and
  Meta's gambling authorization both look for this page.
  - A betting-age checkbox above the buttons made the page read like a
    gambling site, so it was dropped.
  - The server still refuses a request without `agree` and stores when it
    was given (`agreed_18_at`).
  - `/terms` and `/privacy` are drafts in plain language, written around
    what the code collects and the services it uses. The facts they rest
    on (entity, contact email, state of formation, effective date) live in
    `lib/legal.js`. MarketSlap LLC is a Virginia LLC, so Virginia law
    governs. Update the privacy page whenever a
    new collector or provider is added (analytics, a new email tool), and
    have a lawyer review both before paid plans launch.
- **The email link lands on a button** (`/auth/confirm`), not on an
  automatic sign-in. Mail scanners open every link, and a GET that spent
  the token would leave the real click with "expired".
- **The free view is cut on the server** (`lib/entitlements.js`).
  - Blurring in the browser would still send every price to the network tab.
  - Free sees +EV prices under `FREE_EV_CAP` (2%) and arbs under
    `FREE_ARB_CAP` (0.5%), decided 2026-12-02; everything at or above a cap
    arrives only as `locked` counts by sport (with the cap). Under +2% is
    what the board itself calls no real edge, so every edge is Pro; 0.5%
    gave free about a third of arbs on the scan it was set against (18 of
    53, median 0.7%), where the 2% first asked for would have given ~90%.
  - Plans are `free | ev | arb | pro`, held until `plan_until`.
  - A day pass is a separate `pass_until`, so buying one never overwrites a
    subscription.
- **Two board URLs, because the edge cache keys on the URL and not on
  cookies.**
  - `/api/sports-board` is public and cached.
  - `?tier=member` is per user and `no-store`.
  - Serving a paid board from the public URL would hand it, from the cache,
    to whoever asked next.
- **Referrals:**
  - `?ref=CODE` on any page sets an httpOnly cookie for 60 days, only for an
    active code that exists. First touch wins.
  - The code also rides on the NEW user's metadata, so a link opened on
    another device still credits it.
  - It is decided once, when the profile is created, and never rewritten. A
    code is never credited to its own owner.
  - Commission terms (`commission_pct`, `commission_months`, null =
    lifetime) are stored per affiliate. Payouts are by hand until there are
    enough affiliates to justify a tool.
- `profiles` and `affiliates` are service-role only: RLS on, no policies,
  and anon/authenticated grants revoked (see migration 0028 for why the
  grant matters).
- `scripts/accounts.test.mjs` drives every route against a fake Supabase.
  It was mutation-checked on the self-referral, outage, cap, public-view,
  allowlist, first-touch, cross-device referral, open-redirect and
  insert-race guards.

### Billing (stage 2: Stripe; off until `STRIPE_SECRET_KEY` is set)

Setup steps are in [`docs/billing-setup.md`](docs/billing-setup.md); the
migration is `0034` (`payments`). Billing needs accounts on as well, so in
`preview` a test key on production reaches only the allowlist.

- **Prices live in `lib/billing/plans.js`, not in Stripe.**
  - Products (fixed ids `ms_ev`, `ms_arb`, `ms_pro`, `ms_pass`) and prices
    are created on first checkout, with prices found by a lookup key that
    carries the amount (`ms_pro_4900`).
  - Changing an amount gives new buyers a new price and leaves every
    subscription on its old one: the founding-price lock comes free.
  - The pricing page reads the same file, so it cannot quote a price
    Stripe does not charge.
- **What is sold (decided 2026-11-22):** Free, and ONE paid plan, **Pro**:
  every sports arb and every +EV price (alerts once built), $39/month or
  $329/year, shown as a founding price that is locked for as long as the
  member stays subscribed (true by construction, see above). Plus a $5 day
  pass (Pro for 24 hours) and a **$1 trial**: 3 days of Pro that becomes Pro
  monthly unless cancelled.
  - **Why one plan:** competitors tier on speed and coverage (live markets,
    more books), not on arbs versus +EV, and +EV is the tool we openly say
    has lost after fees, so charging extra for it put a warning next to an
    upsell. A higher tier waits for something that costs more to run:
    alerts, faster scans. $39 over $29 so it reads as a real tool; it still
    sits far under AVO ($88) and the arb scanners ($80-500).
  - **The old plans stay in `CATALOG` with `offered: false`**: `arb` ($29
    arbs-only, briefly sold as "Pro") and `ev`. Checkout refuses them; a
    profile naming them still reads. The id `pro` is the one plan.
  - **Names are display only.** Ids (`profiles.plan`, `CATALOG`, Stripe
    product ids `ms_pro` etc.) never change, so a rename never touches stored
    data. Stripe names a product only when it creates it: after the first
    live checkout, rename the product in the Stripe dashboard too.
  - **The trial is a subscription with `trial_period_days`, plus the $1 as
    a one-time line** on the first invoice. Checkout refuses it to any
    customer who has EVER had a subscription (`status=all`), and to a paying
    member; a day-pass buyer may still take it. No promotion codes on it.
    The first invoice's plan is read from its RECURRING line, since the $1
    names none.
  - It is once per account, not per card: a new email gets a new trial.
    Stripe's card fingerprint is the next step if that is abused. AVO is $88 a month with
  near-instant odds and many more books, so the price sits well under it.
  - **+EV is not sold on its own.** Its backtests lose after fees on the
    exchanges, so it rides inside Pro as a tool with quality flags, never a
    profit claim, and no +EV past-results figure is published (2026-12-21). The `ev` plan stays in `CATALOG` with
    `offered: false` (checkout refuses it) so a profile holding it still
    reads.
  - **Pro is sold on pregame arbs**, which stay open minutes to hours and
    suit a 5-minute scan. The median arb is ~0.5%, so any "covers the month
    in a day" claim needs a bankroll stated beside it and recorded daily
    totals behind it. Never AVO's "5-10% typical arbs".
- **Automatic-renewal compliance (2026-11-30)**, for California's law
  (amended 2025-07-01 to cover trials that convert) and Virginia's
  (§ 59.1-207.46):
  - **Consent:** an unticked-by-default box on `/pricing`; checkout refuses
    anything that renews without `agree: true` (400 `needsAgree`), and stores
    `renewal_consent_at` and `renewal_terms` on the session and the
    subscription. The day pass needs none. `renewalTerms()` in
    `lib/billing/plans.js` is the one sentence shown above Stripe's pay
    button, stored, and repeated in the email.
  - **Acknowledgment email** (`lib/billing/notice.js`, via Resend,
    `RESEND_API_KEY`): price, renewal or trial-end date, how to cancel
    online, Terms link. Sent on `customer.subscription.created`, retried on
    `checkout.session.completed`, once per subscription (`ack_sent_at` in
    its metadata plus Resend's Idempotency-Key). A failed send NEVER fails
    the webhook: a 500 is retried for three days and can get the endpoint
    disabled, which would stop plans being granted.
  - **Annual reminder:** yearly plans via Stripe's upcoming-renewal email
    (a dashboard setting). Monthly members' first annual reminder is due
    from 2027-11; build it before then.
  - Privacy states Do Not Track and third-party tracking (CalOPPA).
- **The account pages wear the sports app's look** (`components/AccountShell.js`):
  dark by default, light on a light device, CSS variables rather than hex,
  so a soft fill is its own token (`--good-soft`), never `${hex}12`.
- **Plain HTTPS, no SDK, API version PINNED (`2024-06-20`).**
  - A webhook is read for its type and object id only; the object is
    re-fetched in the pinned version.
  - So a payload shaped by the endpoint's version, or Stripe's next
    default, never reaches the code. Later versions move
    `current_period_end`, `invoice.payment_intent` and `charge.invoice`.
- **Nothing trusts an event's payload or order.**
  - A plan is RECOMPUTED from the customer's subscriptions as Stripe holds
    them (`planFromSubscriptions`), so an `updated` landing after `deleted`
    cannot revive a plan.
  - +EV and Arbitrage held together are Sports Pro. `past_due` keeps the
    plan while Stripe retries.
  - `plan_until` is the period end plus a day's grace, so a renewal's
    webhook lag never locks a payer out. A cancellation is a `deleted`,
    which ends it at once.
- **The day pass is a chain over `payments`**: each pass starts when bought
  or when the previous one ends. Two passes stack, a redelivery adds
  nothing, and a pass given by hand is never shortened.
- **Payments are upserted on the Stripe id**: invoice `in_...` or Checkout
  Session `cs_...`.
  - A redelivered invoice cannot clear `refunded_cents`, because the column
    is left out of the payload.
  - `referred_by` is COPIED from the profile at payment time, so the
    commission report (in the setup doc) reads one table.
  - $0 invoices (a 100%-off code) are not payments.
- **One subscription per account.** A second checkout answers 409
  `manage: true` and the page opens Stripe's portal, which prorates a switch;
  a second checkout would bill twice. A pass is refused only on Sports Pro.
- **A stored customer Stripe no longer knows is replaced**, whether
  `deleted: true` (a 200, not a 404) or missing. That covers every TEST
  customer once the key goes live.
- **Checkout returns to `/account?checkout=done&session_id=`**, which POSTs
  `/api/billing/confirm` to apply the purchase at once. The confirm call is
  idempotent with the webhook, and checks the session is the caller's.
- **The webhook verifies the RAW body** (`bodyParser: false`), HMAC-SHA256 in
  constant time, inside 5 minutes, accepting any `v1` (secret rotation).
  - It answers 500 on failure (Stripe retries for 3 days) and 200 on an
    event it does not use.
  - A customer with no profile (made in the dashboard) is skipped with 200,
    not retried.
- `/api/me` reports `billing: { enabled, test }` and `hasBilling`, never the
  customer id.
- `scripts/billing.test.mjs` drives every route against a fake Stripe and
  Supabase. 27 mutations were checked, including signature, replay, order,
  stacking, refund, ownership, double-subscription and leak guards. In the
  fake Stripe, products and prices outlive a reset, as they do in a real
  account.

### Search (`/api/search`)

The grid answers "what did we find". Search answers "what about this
one", which is the question a reader arrives with. `markets` holds
~23,000 rows and `pairs` covers about a thousand, so before this ~96%
of the catalogue was invisible.

Returns **one result per claim**: a matched set is one result carrying
its venues, an unmatched market is one result on its own. "Only on
Kalshi" is an answer, not a failure.

- **Discovery, not execution pricing.** The arb figures stay in
  `/api/markets` with the fee maths and the live depth re-check. A
  second copy here would be a second place for them to drift, and a
  midpoint gap rendered beside a price reads as an edge when it is not
  one — midpoints said 98.5c on a pair that executes at 101.1c.
- **One query per platform.** Volume is contracts on Kalshi, dollars on
  polymarket.com and absent on polymarket.us, so a single query ordered
  by volume ranks contracts against dollars. Volume orders within a
  platform; relevance orders between them.
- **Ranking is matched-and-live first, not best text match.** A prefix
  match is a weaker signal than the site's whole purpose: "bitcoin" put
  four settled "Bitcoin all time high by <past date>?" markets, quoted
  at zero, above all 12 matched pairs. Settled markets rank last rather
  than being hidden — being told a market is finished beats being told
  nothing.
- Never `select=*` (the ~20KB embedding), and pairs are read from both
  directions, chunked at 200 ids.

**Search is also the review queue.** What people look up and find
unmatched is a demand signal for the matcher. Two found immediately:
"fed rate" returns 8 markets and 0 matched, and "government shutdown"
returns 9 across both venues with 0 matched.

### Movers and most traded (`/api/movers`, free, on the home page)

"Today on the markets": the biggest moves and the most money traded over
about a day, across Kalshi, Polymarket US and polymarket.com.
`scripts/movers.mjs` runs on the box every 15 minutes
(`deploy/marketslap-movers.timer`) and writes `movers` (migration 0035);
`/api/movers` reads it, cached at the edge; `components/Movers.js` draws it.
Rules live in `lib/movers.js`, pinned by `scripts/movers.test.mjs`.

- **What each venue publishes (checked 2026-11-26).** Kalshi: the bid/ask a
  day ago and 24h contracts on every market, read by one paced `/events`
  sweep (104 pages, ~41s; unpaced, page 6 drew a 429). polymarket.com:
  `oneDayPriceChange` and `volume24hr`, events ordered by 24h volume.
  **Polymarket US: neither.** Its list has a current price only and `/bbo`
  an all-time `sharesTraded`, so its day figures are our own readings, and
  .us rows have no move or volume until the job has run for a day. MOVES:
  an hourly snapshot (`mover_snapshots`) of every book with a two-sided
  quote inside 5c, from the list sweep (21,000 of 71,000 open markets,
  140 pages, ~52s). VOLUME: `/bbo`, which allows about ONE READ A SECOND —
  60 reads two at a time drew 48 HTTP 429s, Retry-After 8-10s — so each
  run reads at most 60 (120 took 346s on the box, ~2.9s a read), paced at 1.1s (this run's biggest .us moves, last
  run's most traded, the paired legs) into `mover_history`. The price
  refresh reads /book since 2026-12-23, not /bbo.
- **The day-ago price is the day-ago MIDPOINT**, not `previous_price`: a
  market with no trade a day ago reads 0 there, and the first cut was all
  "0 -> 99" rows that were markets settling.
- **One row per event**, or one Kalshi strike ladder fills the list.
- **Moves need $5k traded, traded needs $1k.** At $1k the top moves were
  Bozeman housing permits; at $5k, Netanyahu, Bitcoin and Aaron Rodgers.
- **Prices under 3c or over 97c are left out of moves** (1c/99c for
  traded): the first cut's top moves were finished games and released
  numbers. A game's end is Kalshi's `expected_expiration_time` (its
  `close_time` is weeks out) and .com's `gameStartTime` + 4h.
- **Moves skip markets that end within a day** (games in progress, numbers
  released this morning); traded keeps them.
- **Money is dollars on .com and contracts x price on Kalshi and .us**, the
  comparable figure, stated on the page and never summed across venues.
- A claim moving on two venues is ONE row (the bigger move leads), the
  other venues' price and move riding in `also`, linked through `pairs`.
- **Matches is the section's third tab (2026-12-07)**, beside Biggest moves
  and Most traded (`SectionTabs` in `components/Movers.js`). It opens the
  category view (`/markets?category=`), which wears the same three tabs, so
  the matched markets are not reachable only from the menu.
- **US venues by default (2026-12-06).** The all-venue lists were mostly
  polymarket.com (Poly US had 3 rows), which a US account cannot trade.
  `shapeMovers` also returns `us` (Kalshi and Polymarket US, .com dropped
  from `also` too) and the page opens on it, with an "All venues" switch,
  like the category tabs. A move reads "4% -> 94%", not "+90 PTS".
- A venue whose read did not complete keeps its previous rows and fails
  the unit.
- **Every row says what its price is FOR (2026-12-24).** "Boxing: Jake Paul
  vs. Cédric Doumbé, 72%" named nobody, and "Will Variational launch a token
  by ___ ?" had a blank for its date; both reached the drafts email. On 1,100
  live .com events, 4,914 of 15,405 markets did not name the priced side and
  1,087 titles had a blank; now none. `comNames`: the .com price is its FIRST
  outcome's (79 of 79 checked), so a named side leads and the market's label
  follows ("Paul", "Knicks, 1st half"); a title with a blank gives way to the
  market's own question; a bare spread or total names its side. .us game
  winners name the long side's team (`usSideName`; 257 did not), and a Kalshi
  event with one market shows its label when it holds a number the title
  lacks. **Not fixed**: ~890 .us player futures are titled with only a name
  ("Chase Brown"), and nothing on the row says what is asked.
- **A game's twin is turned to the lead's team (2026-12-20)**
  (`orientCounterpart`). A Kalshi game market is ONE team's side, while
  .com's price is its first outcome and the .us list's bid/ask quote the
  long side, both the slug's FIRST team. Unturned, Green Bay at 89% on
  Kalshi rode beside Miami at 12% on Polymarket US, and the drafts posted it
  as "a 77-point gap". Same slug lookup as `/api/markets`
  (`polyOutcomeIndex`); a game it cannot orient is left off. The site's card
  for that game was right all along (91% on .us, read from `marketSides` in
  slug order). The view (`shapeMovers`) and the drafts' gap fact also drop
  any twin over `IMPLAUSIBLE_SPREAD_PTS` (15, now in `lib/fees.js`, shared
  with `/api/markets`).
- **Memory: the venues are read ONE AFTER ANOTHER, under a 160MB heap
  cap.** The first box run read all three at once and was OOM-killed at
  the unit's 400MB `MemoryMax` 3s in: the .us event-slug lookup alone
  peaked at ~300MB on 26MB pages of 500 events, so it pages by 100.
  Measured peak since: 285MB, ~2 minutes a run.

### One look for free and Pro

The home page, `/sports`, and the account and pricing pages all wear the
Pro board's theme (`THEME_CSS` in `components/AccountShell.js`): dark by
default, light on a light device, CSS variables only. `${hex}12` cannot
tint a variable, so pages use `tint(c, "12")`, a `color-mix`.

### Embedding is gated per Kalshi series

`lib/embedGate.js`, imported by `embed.js`. Kalshi's econ catalogue is
14,760 markets against Polymarket's **342**, so at most 342 Kalshi rows
can ever be paired and the rest are vectors bought to be compared
against nothing. Each costs a flat **~4KB** of pgvector — float arrays
are high-entropy, so TOAST compresses them to nothing.

**The rule is evidence, not taxonomy.** A series is embedded in full the
first time it is seen; after that only if it has actually produced a
pair. A series that had its chance and matched nothing stops consuming
quota as it lists new strikes and periods.

- **Taxonomy was tried first and is wrong.** Excluding Kalshi's
  Financials category looks obvious — 10,772 markets of S&P, Treasury,
  Nasdaq and FX ladders — but `KXIPOOPENAI` and `KXIPOANTHROPIC` are in
  Financials too and are **4 of the 21 econ pairs the site shows**. The
  waste is also a long tail: ~1,050 series of roughly ten markets each,
  one per listed company, which no hand-written list can track.
- **Skipping is not deleting.** An already-embedded row keeps its
  vector, and the market is still fetched, stored and searchable —
  search reads titles, so nothing leaves the catalogue. The series
  simply stops being a match candidate.
- **Polymarket is never gated.** It is the scarce side every pair is
  built against, and its ids carry no series anyway.
- **A first chance is the FULL series, not a sample.** Sampling risks
  missing the one strike in a ladder that has a counterpart, which is
  the loss this gate exists to avoid trading storage for.
- **`?reprobe=1` re-opens everything for one run.** That is the way back
  in when Polymarket adds coverage for something Kalshi already lists.
  `force=1` bypasses the gate too.
- The gate applies to **every non-sports category**, not just econ —
  politics and crypto have the same shape of waste.
- `embedGate` in the response and the workflow log **names** the skipped
  series rather than only counting them, so a series that ought to be
  matching is recognisable instead of hiding inside a total.
  `scripts/embed-gate.test.mjs` pins the cases.

**Measured storage reality (2026-09-01):** `embedding_v` alone is
**147MB across 37,518 rows** — 4.01KB each, confirming vectors do not
compress. That is 3.3x the ~11,300 embedded rows this file used to
claim. Migration 0007 is **already applied**, and it is
**non-destructive**: `embedding` (JSON) and `embedding_v` (vector) are
both stored, so it *added* a second copy rather than replacing the
first. The 5x win only lands when the JSON column is dropped, and that
is blocked — `lib/matcher.js` reads `m.embedding` and is the live
matching path for both the route and the Actions workflow. Dropping it
today stops every non-sports category from matching.

### The discovery job, and why it took 280 seconds

The daily run failed outright on 2026-09-04: politics returned
`curl: (28) Operation timed out after 280002 ms with 0 bytes received`,
and prune answered `canceling statement due to statement timeout`.
Every counter in the response was healthy, because **none of them
measured time**. `timingsMs` in the fetchonly response exists so the
next one is a reading rather than a theory.

**Verified 2026-09-05** on a `soccer nfl ncaaf politics` run plus
prune: the whole job took **5m31s**, politics fetch **86-109s** against
the 280s that used to time out, prune scanned **106,729 rows in 38s**,
soccer upserted **0** (`poly dropped (no Kalshi side): soccer=9660`),
and ncaaf wrote **317 pairs**. Politics splits as roughly
`venueFetch=16-27s shape=27-57s marketsUpsert=28-35s embed=15-21s` —
nothing near the ceiling, on a complete sweep.

**The store seed converges over runs, not in one.** Measured across
three: `99 -> 180 -> 331` series read from the store. Every lookup
succeeds — `seriesMeta status: ok=386`, no 404s and no throttling —
so the slow climb is not failures being retried. **Do not theorise
from the split alone**: the counter was assigned rather than summed,
and politics calls the attach twice (Politics and Elections are two
Kalshi categories), so the reported `fetched` was one category's while
`status` counted both. A run reporting `368 fetched` beside `386 ok`
is that bug, not a fact about Kalshi.

Three independent causes, all fixed:

1. **2,298 HTTP calls for facts we already had.** `series_slug` and
   `fee_multiplier` are per-SERIES and change roughly never, but the
   cache is module-scoped and a serverless invocation handles one
   request — so politics re-asked `/series/<ticker>` for all 2,298 of
   its series on every run, against an API that rate-limits datacenter
   IPs, and fired them through an unbounded `Promise.all`. It is now
   bounded at `SERIES_META_CONCURRENCY = 8` **and** seeded from
   `storedSeriesMeta()`, one paged select of three narrow columns.
   Keyed on a **non-null** slug, so a series we asked about and got
   nothing for is retried rather than cached as absent.
   `seriesMeta: { series, fromStore, fetched }` reports the split.

2. **Soccer ingested 9,646 Polymarket rows per run for ZERO pairs.**
   `KXWCGAME` is the only soccer series wired up and has no open
   markets; the leagues that do (`KXMLSGAME`, `KXEPLGAME`,
   `KXLALIGAGAME`, `KXSERIEAGAME`) are three-way and unmatched by the
   two-team join. A fifth of the catalogue was paying storage against a
   Kalshi side that does not exist. A sports tag whose Kalshi side comes
   back empty is now not stored at all.

   **The rule is general, not a soccer special case** — NHL out of
   season costs nothing either, and both resume on their own the day
   Kalshi lists a game. It is safe *here* and would be wrong for the
   non-sports categories: sports match by an exact join on the game
   identifier, so a Polymarket row with no Kalshi counterpart is a
   candidate for nothing, whereas in econ/crypto/politics the unpaired
   rows **are** the pool the embedding matcher draws from.

   **Skipping is not deleting.** Rows already stored keep their titles
   and stay searchable; they simply stop having `updated_at` refreshed,
   so `/api/prune` reclaims them on the existing "not seen in 14 days"
   rule. This route deletes nothing.

   `polyFetched` and `polyDroppedNoKalshiSide` are reported beside
   `totalPoly`, because a counter that quietly shrinks teaches you to
   distrust it.

3. **`pageAll` in prune was OFFSET paging.** `.range(from, from+size)`
   is LIMIT/OFFSET, and an OFFSET makes Postgres scan and discard every
   row before the window — so paging a 63,000-row table costs O(n²) and
   the LAST pages are the slowest. That is why the read worked for
   months and then began timing out: the table grew past what the final
   offsets could do inside the limit. Keyset paging (`order(key)` +
   `gt(key, last)`) reads each page from an index seek, so page 60
   costs what page 1 costs. Halving on error is kept — it is for
   payload-size failures, which are a different thing.

   `fetchAllRows` in `embed.js` still pages by OFFSET. It is the same
   latent bug and has not bitten yet only because its reads are
   narrower.

4. **College football was matched by neither workflow.**
   `discover-markets.yml` ran its sports match stage for
   `mlb nfl nba nhl soccer` and `match-markets.yml` runs
   `politics econ crypto`, so `ncaaf` fell through the gap between the
   two lists. Its pairs were written by hand when the league was wired
   up and nothing had rebuilt them since — on a weekly slate that means
   the stored pairs decay into finished games while each new fixture
   never joins. Found only by reading the workflow to add logging, not
   by any counter.

### Nothing pays Voyage twice for the same row

Embeddings are the only thing this project pays PER ROW for, and the
decision to spend rode entirely on one big unscoped read. When that read
silently truncated at its row cap, every market past it looked
never-embedded and was bought **again, every run** — politics spent
1,200 embeddings a run on rows it already had and reported
`embedded: 1200` as if that were work.

Three guards, in the order they fire:

1. **A pre-spend confirmation.** Immediately before the Voyage call,
   re-ask about exactly the rows about to be paid for: one chunked
   select of two narrow columns over at most `embedLimit` ids. It is
   scoped BY ID, so it cannot be truncated by the kind of cap it exists
   to catch. It is deliberately a **second opinion**, not a
   replacement — `needsEmbedding` still does the work, and a
   disagreement between the two is the alarm.

   **A failed check must not suppress the work.** Treating a Supabase
   error as "already embedded" would silently stop embedding on any
   hiccup, which is worse than paying twice, so it falls through and
   spends.

2. **`embedSpend: { asked, embedded, alreadyEmbedded }`.**
   `alreadyEmbedded` is **0 in steady state**; anything else means
   `needsEmbedding` is reading a stale or truncated set. The workflow
   treats it as an **error**, not a note — the bug it catches ran for
   months while reporting itself as work done.

3. **`fetchAllRows` reports a cap hit ALWAYS**, not only when a caller
   passed an `errors` array — the read that decided the spend did not
   pass one, which is exactly why its truncation was invisible.
   `truncatedReads` collects them per request from every call site and
   fails the run. A silent cap is not a smaller answer, it is a wrong
   one.

**The guard caught a real bug on its first run, and it was not the cap.**
Crypto came back `asked=1200 embedded=1190 alreadyEmbedded=10` with no
truncation reported. `fetchAllRows` paged with `.range()` and **no
`ORDER BY` at all** — Postgres promises nothing about row order without
one and may return a different order for the same query, so consecutive
pages could overlap or **skip rows outright**. A skipped row reads as
never-embedded and is bought again.

It is keyset now (`order(key)` + `gt(key, last)`), which fixes that and
the O(n²) OFFSET cost in the same change; `scripts/page-all.test.mjs`
pins it against a deliberately unstable backend and fails seven ways
against the old pager. The `pairs` read selects `id` purely to give the
pager a key.

`fetchAllRows` was the last OFFSET pager on a live path. One remains, in
`match_candidates` — opt-in behind `?matcher=sql` and off by default —
and it reads an RPC whose ordering has not been checked.

**Use `lib/restPage.js`. Do not write a fifth pager.** Four separate
ones have been wrong here: `.range()` with no `ORDER BY` skipping rows
the embed job re-bought from Voyage, OFFSET paging in prune going O(n²)
and timing out as the table grew, the same shape in the refresh job's
pairs read, and `m15-coverage.mjs` paging on `id` while selecting
`ticker,source` — which made the cursor `undefined`, never advanced it,
and **re-read the same first page forever**. That last one is the
reason the module exists rather than a fix in place: it presents as
LATENCY, not as an error. No exception, a climbing row count, a job
that looks busy on something large. It ran in Actions until it was
cancelled by hand.

So the shared pager refuses the call instead: the key must appear in
the `select` (checked before any request), and a full page whose last
row does not advance the cursor throws rather than spinning — still
reachable with the key selected, via a null in the column.
`scripts/rest-page.test.mjs` pins both.

**Then it caught a second one, in the fix itself.** Econ came back
`asked=76 embedded=3 alreadyEmbedded=73`. The pre-filter read was scoped
by `sport_tag` and the confirmation by id, so the two disagreed for
every market **stored under one category and fetched under another** —
Kalshi files its crypto series under Financials, which the econ run
sweeps, so rows stored as `crypto` read as never-embedded under `econ`.

**An embedding belongs to an (id, title); the row's category has nothing
to do with whether its vector is valid.** The scoping was a fix aimed at
the wrong thing: the original bug was a SILENT TRUNCATION, and the cure
for that is to stop truncating and to say so when it happens, not to
read less and hope. The read is unscoped again, keyset-paged, capped
above the whole catalogue, and loud if it ever reaches the cap.

Worth keeping as a shape: that defect would have re-fired **every run
forever** while costing nothing, because the confirmation was already
stopping the spend. A daily alarm nobody can clear is the same failure
as a counter that can only be non-zero — it teaches you to ignore it.

`force=1` skips the confirmation, because re-embedding everything is
what it is for.

**And then it fired every day on a bug of its own, 2026-09-24..28.**
Politics failed five runs straight on `asked=11 embedded=9
alreadyEmbedded=2` — no truncated read, no duplicate ids. The
confirmation ran AFTER the markets upsert, which writes `title`, so a
row whose venue title had changed was compared against the title just
written and read as "already embedded". Worse than a noisy alarm: the
row was never re-embedded, its stored title now matched, and the vector
of its OLD title stayed on it for good. `storeThenEmbed()` in
`lib/discoverWrites.js` now owns the order — confirm, write, embed — and
`alreadyEmbeddedIds` names the rows. `scripts/discover-writes.test.mjs`
reproduces the live alarm with the old order as a control. **Rows
already damaged are not detectable** (their title and the stored title
agree; only the vector is old) — at ~2 a day since the confirmation
landed, a few dozen at most; `?force=1` on a category is the repair if
one matters. The general gap remains: a title-changed row NOT embedded
in the same run (past `embedLimit`, or gated) has its title overwritten
beside a stale vector, and nothing records which title a vector was
built from. An `embedding_title` column is the real fix.

The same week's crypto run hit `embedded-titles read: page after
4641295 (size 62): statement timeout` — this read is unscoped by design,
so 0018's `(sport_tag, platform, id)` index cannot serve it, and past
`4641295` the key space is a long run of unembedded numeric Polymarket
ids. Migration `0030` adds `markets (id) where embedding_v is not null`.

### Soccer: the two venues barely list the same games

**Measured 2026-09-05, and it decides the question.** Kalshi lists 135
open soccer games across five leagues — `KXMLSGAME` 144 markets,
`KXLALIGAGAME` 90, `KXSERIEAGAME` 63, `KXEPLGAME` 54, `KXUCLGAME` 54.
Polymarket lists 116 game-shaped soccer events across **39 leagues that
are almost entirely different ones**: Azerbaijan, Bolivia, Georgia,
Latvia, Kazakhstan, Chile, Colombia, Slovakia, Romania.

**The exact join produces 6 pairs. All MLS, all on one date.**

- Polymarket has **no EPL, La Liga, Serie A or UCL games at all**. There
  is no Premier League tag on the exchange; `Serie A` (100618) and
  `Champions League` (1234) hold futures and outrights, not fixtures.
- Its MLS coverage is 17 games on **4 dates, three of them back in
  April**. That is a coverage gap, not a listing horizon — the one
  shared date has Kalshi at 14 games and Polymarket at 6.

So the three-way matcher is **not worth building yet**, and the reason
is not the matcher. Both venues model a soccer game the same way — one
Yes/No market per outcome, home/draw/away — so the work is
straightforward; there is simply almost nothing to join. Wiring
`KXMLSGAME` in would also **re-enable ingesting ~10,000 Polymarket
soccer rows**, since the Kalshi side would stop being empty, to win six
pairs that expire the same night.

Re-measure before building: this is a fact about Polymarket's current
coverage, not about the leagues.

### NHL has no Kalshi side to check against yet

`KXNHLGAME` returns **zero markets in every status** — open, unopened,
closed and settled — so the season is not listed at all. Polymarket
already lists **80 games, 2026-09-19 to 2026-10-02**.

That means the team-code vocabulary **cannot be verified in advance**,
and Polymarket's NHL codes are not the standard ones: `cal`, `mon`,
`las`, `nj`, `sj`, `tb`, `utah` where the league writes CGY, MTL, VGK,
NJD, SJS, TBL, UTA. `TEAM_CODE_ALIASES` is flat across leagues, so
these have to be checked against the existing entries when Kalshi does
list, not just against hockey.

Nothing to build until then — but the day it lists, a mismatch would
produce **zero pairs with every counter healthy**, which is the exact
failure that hid the MLB title-format change. So the workflow now fails
when **both venues keyed games and none joined**. Guarded on `polyKeyed`
too, so a league Kalshi lists and Polymarket does not — soccer today —
stays quiet rather than going red every day for a real absence.

### Marketing and social: `docs/marketing/brief.md`

Marketing has its own session since 2026-12-15, and
[`docs/marketing/brief.md`](docs/marketing/brief.md) is what it reads
first: the wording rules in one table, what a post may contain, where its
facts come from, the affiliate terms (30% for a member's first two years,
35% for good at ten paying referrals), and what posting by API would take
(possible on Instagram, Threads, and X; not set up; the owner posts by
hand). That session drafts and never changes the site: copy changes come
back here as `MARKETING -> SITE` blocks. **When a wording rule changes
here, change the brief's table in the same commit**, or the two drift.

### Trading research, the recorders and the box: `docs/research/`

The 15-minute market research (backtests, measurements, the late-favourite
and sharp-move rules), the WebSocket and Postgres recorders, the recorder
box's units and coverage checks, and the Polymarket US 15-minute market
live in [`docs/research/m15.md`](docs/research/m15.md). The research
session's working brief (live rules, standing rules, open tasks) is
[`docs/research/brief.md`](docs/research/brief.md).

Read them before touching `deploy/`, any `scripts/m15-*`, `scripts/*-stream*`,
`scripts/*-record*`, `lib/m15*`, `lib/sharpMove.js`, or the
`stream-archive` bucket. Two rules apply everywhere, not just there:
- Recorded Kalshi data stays private: never make the `stream-archive`
  bucket public, never commit recorded data.
- The box's .us key can trade; `scripts/no-order-endpoints.test.mjs` stays.

### Going private: what breaks, measured before the switch

**Done 2026-09-29.** The box pulls with its deploy key (`DONE`, and
`marketslap-update` clean afterwards), a manual watchdog run passed
after the switch, and the commit adding this paragraph was the test of
Vercel deploying from the private repo.

Three things depended on the repo being public, and none of them fails
loudly:

- **The box's code pull.** `marketslap-update.service` fetched over
  anonymous HTTPS; on a private repo that fails and the recorders keep
  running their last code. `deploy/git-deploy-key.sh` moves it to SSH
  with a READ-ONLY deploy key in `/var/lib/marketslap-git` — not the
  service account's home, which is the checkout the timer resets. Run it
  while the repo is still public.
- **Vercel Hobby deploys a private repo's commit only if its AUTHOR is
  the account owner.** Squash-merged commits on `main` are authored by
  `albatrossbird` (checked on #171), so production is fine. Branch
  commits pushed from a Claude session are authored "Claude", so PR
  preview deploys show as blocked — cosmetic, since only `main` deploys
  the site. **Never merge with a plain merge commit that fast-forwards a
  Claude-authored commit onto `main`**; squash.
- **Actions minutes stop being free**: 2,000 a month on GitHub Free,
  billed per job rounded up to the minute. Measured 2026-09-22..28:
  `refresh-prices` 5-7 runs a day at 2-3 min (~600/month, and it is
  duplicated by the box's refresh timer), `discover-markets` 15-20 min
  and `match-markets` 13-16 min daily (~1,000/month together). The
  refresh schedule is OFF as of 2026-09-29 (the box held every category
  at ~3 minutes old); moving discovery and matching to the box is what
  brings the total well under the cap.

### The recorded archives are private (migration 0028)

`m15_*` and `wx_*` were readable by anyone holding the anon key. **That
key is NOT in the browser bundle** — every `createClient` here is
server-side and there is no `NEXT_PUBLIC_SUPABASE_*` var — so it lives
only in Vercel, the repository secrets and the box. The first draft of
this section, and of 0028's header, said it "ships in the site's
JavaScript" and so the data was public; that was never checked, and was
wrong. 0028 is defence in depth — a leaked or later-exposed anon key
reads nothing recorded — not the closing of an open door. `0028` drops their read policies and revokes SELECT from `anon`
and `authenticated`; every analysis script and workflow reads with
`SUPABASE_SERVICE_ROLE_KEY`. **Revoking the grant matters as much as the
policy**: RLS with no policy returns zero rows with a 200, which reads as
an empty table; without the grant anon gets `42501 permission denied`,
which reads as what it is. A new table in `public` is anon-granted by
default — revoke it in the same migration that creates it.

### Retention

`/api/prune` (`?dry=1`, `?days=`) deletes rows from `markets` that
neither venue lists any more. Runs from `discover-markets.yml` **after**
the category loop — discovery is what refreshes `updated_at`, so running
it first is what makes "not seen in N days" mean *delisted* rather than
*not fetched yet*.

- **Never deletes a row referenced by `pairs`**, and refuses to run at
  all if the pairs read fails rather than pruning from a partial
  protection set.
- **14 days, chosen from the data**: at 21 days nothing qualified, at 14
  exactly 872 rows did — the finished MLB fixtures. First real run
  deleted those 872 of 23,342 with 144 protected and every tab unchanged.
- Sports fixtures go by the same "not seen" rule, *not* by game date:
  Kalshi keeps a game listed while it settles, and deleting mid-settlement
  would drop a row `pairs` may still point at.
- Reads without `embedding` (that is the read that was failing on payload
  size) and deletes in chunks of 200, per the `.in()` URL-length lesson.

**It prunes row count AND the one column nothing can read.**
`resolution` holds Kalshi's `rules_primary` and is stored for every
market, but the only path to it is `get_pairs`, which JOINS `pairs` — so
a row outside `pairs` carries text nobody can reach. 55,355 rows carry
it where roughly 2,000 can display it. Prune nulls it for unpaired rows,
**after** the delete so it never touches a row that just went, and
discovery rewrites it for anything that becomes paired, so it is
self-healing rather than lossy.

**Discovery and prune were undoing each other, measured 2026-09-28.**
Discovery wrote `resolution` onto every fetched market and prune nulled
it again: `cleared 61339 unreadable of 64799 carrying`, daily — ~65k
rows of multi-KB text rewritten and then updated back, three of prune's
200-row updates hitting 57014, and the heaviest payload on a politics
upsert that took 282s. Discovery now writes the text only on paired and
sports rows (`scopeResolution`, `lib/discoverWrites.js`) and nulls it on
the rest in the same write; a failed pairs read writes it everywhere
rather than strip live cards. Prune's clearing chunks now split on a
statement timeout instead of losing the chunk.

**`pruned 9059 of 200000 markets` was a cap, not a table size.** Prune
had its own pager with a silent `maxRows = 200000`, so every row past
the 200,000th id could never be pruned however long it had been
delisted — the invisible tail was the part that grew. It reads through
`lib/restPage.js` now, with no cap, over plain REST (no supabase-js),
and `scripts/prune.test.mjs` drives it against a 201,000-row fake.
Its `resolution IS NOT NULL` read becomes sparse once discovery stops
writing the text; migration `0030`'s second index keeps it a seek.

**Nulling a TOASTed value does not shrink the database.** It marks the
space reusable by the table; the reported size falls only on a rewrite
(`VACUUM FULL`, which takes an exclusive lock and needs free disk about
equal to the table). What this stops is the GROWTH. Dropping an INDEX,
by contrast, returns its space immediately.

### Measured storage

**Resolved, 2026-09-02: `markets` is 301MB.** It was 776MB. The project
is on Supabase Pro (8GB included), so storage is no longer a constraint
— this section is kept as the record of what the cleanup consisted of,
not as an open problem.

What got it there, in order: `0014` dropped 114MB of never-scanned HNSW
indexes (immediate), prune nulled ~168MB of unreadable `resolution`
text, `0015` dropped the 266MB JSON `embedding` column, and a
`vacuum (full, analyze) markets` over a direct connection rewrote the
table to actually return the space. The catalogue GREW from 55,355 to
63,239 rows across the same period, so it now holds 14% more markets in
39% of the space.

**The vacuum reported `Failed to fetch (api.supabase.com)` and had
nevertheless completed.** The editor's request timed out; the statement
did not. Only a rewrite can take the table from 776MB to 301MB, so the
size is the evidence — do not re-run a `VACUUM FULL` on the strength of
an error message alone, because a needless one costs an exclusive lock
and several minutes of downtime.

### What the numbers were, 2026-09-01

The free tier is 500MB. The database was **800MB**.

| | size |
|---|---|
| `markets` TOAST | 581MB |
| `markets` indexes | 121MB |
| `markets` heap | 74MB |

Inside TOAST: `embedding` (JSON) **266MB**, `embedding_v` (vector)
**147MB**, and ~168MB of `resolution`.

**The three HNSW vector indexes had `idx_scan: 0`** — 114MB of the
121MB, never scanned, because `match_candidates()` is opt-in behind
`?matcher=sql` and stays off on performance. Migration `0014` drops
them; `0007` recreates them and is the way back.

**Migration 0007 is applied and is NON-DESTRUCTIVE**: it *added*
`embedding_v` rather than replacing `embedding`, which is why the
database grew when it was meant to shrink. Migration `0015` drops the
JSON column; `0014` drops the unused HNSW indexes.

**Everything reads `embedding_v` now** — `lib/matcher.js`,
`scripts/match-category.mjs` and every select in `embed.js` — and
`embed.js` writes only the vector. The two columns serialise
identically: pgvector renders `[0.1,0.2,...]`, exactly what
`JSON.stringify` produced, so the cutover was a column rename and a
shared `parseVector()`. That helper returns null rather than throwing,
because it runs inside the loop over every stored row and
`JSON.parse("")` would otherwise cost a whole category its run.

**Float4 carries less precision than the float64 JSON did, and
borderline candidates CAN move.** Verified on identical production
inputs: econ came back byte-identical at 34 pairs, crypto went 29 -> 30,
losing nothing and gaining one correct pair (Kalshi's
`above $109,999.99 by Dec 31 2026` against Polymarket's
`reach $110,000 by December 31 2026`). One moved in, none moved out — a
future run could move one the other way, and the GATES rather than the
score are what should catch that.

**`drop column` does not reclaim the space.** It marks the attribute
dropped without rewriting the table, so the TOAST entries stay and the
reported size does not fall. `vacuum (full, analyze) markets` returns
it, takes an ACCESS EXCLUSIVE lock for its duration, and needs free disk
about equal to the table.

### Hitting the routes by hand

```
/api/refresh                      # prices only, cheap, safe to hit often
/api/embed?sport=econ             # fetch + store + embed + match one category
/api/embed?matchonly=1&sport=econ # re-match only (no fetch, no re-embed) — use for threshold/gate iteration
/api/embed?matchonly=1&sport=econ&dry=1  # same, but writes nothing
/api/embed?force=1&sport=econ     # re-embed everything (needed after an embedding-model change)
```

**Use `dry=1` whenever you are trying a threshold out.** `matchonly`
deletes and rewrites the category's pairs by default, so "just looking"
at a lower threshold publishes whatever it produces — that is how 71
wrong crypto pairs once reached production.

**Three counters, and only one of them is an alarm.** The job polls
whole Kalshi *series*, and a series carries every strike and period
Kalshi lists while `markets` holds only what discovery kept — so
`kalshiNotStored` (418 of 995 fetched) is expected and large, not a
drop. `kalshiPairedMissed` names paired markets whose series was polled
and which Kalshi still did not return: settled fixtures and finalized
long shots, also expected — its first run reported 9, all of them MLB
games played the day before plus two `status: finalized` crypto
markets. **`kalshiSeriesUnpolled` is the one that must stay empty**: a
series a paired ticker points at that the job never polls means those
prices freeze forever with nothing to say so, which is exactly the
hand-maintained `KALSHI_SERIES` bug this job was rewritten to remove.

A counter that can only ever be non-zero teaches you to ignore it, which
is why the first version of this — a single "paired but not refreshed"
number — was worse than useless.

`/api/refresh` scopes itself to markets that appear in `pairs`: it derives
the Kalshi series to poll from the paired tickers (`<SERIES>-<event>-<outcome>`)
and fetches only the paired Polymarket ids. Those are the only markets
the site renders; unpaired rows get their prices from the daily discovery
run. A hand-maintained `KALSHI_SERIES` constant is what left every crypto
and politics series unrefreshed.

## Scalar-market matching (the core non-sports problem)

Embedding similarity alone **does not work** for threshold markets, and this is not fixable by tuning the threshold. Kalshi models GDP/CPI/Fed-rate as a family of ~9 near-identical binary questions per period ("above 0.5%", "above 1.0%", … "above 4.0%"); their titles share ~95% of their text, so wrong-threshold pairs score *higher* (0.88–0.93) than any cutoff that would still admit real matches. An audit of 43 embedding-only pairs found nearly all wrong.

The fix is embeddings for candidate generation + a **hard signature gate** before acceptance, in `embed.js`:

- `extractNumericClaim(title)` → `{unit, op, value|low/high}`. Units are `percent`, `count` ("5 or more rate hikes"), `bps` ("25 bps increase"). A **unit mismatch is always incompatible** — a rate-*level* question is not a rate-*hike-count* question even though they're correlated.
- `extractPeriod(title)` → `{quarter, year}`.
- `mentionsNonUsRegion(title)` — Kalshi's econ series (KXFED/KXCPI/KXGDP/KXRECESSION) are implicitly US-only and never say "US", while Polymarket covers many countries with identical phrasing and thresholds. Blocks country names **and their adjective forms** (`\bjapan\b` does not match "Japanese") **and** foreign central banks (ECB, BOE, BOJ, …), which name no country at all. Scoped to `sportTag === "econ"` since it's a fact about that Kalshi series, not a general rule.
- `extractUsdStrike(title)` → `{unit: "usd", op, value}`. Crypto is the same bucket problem with `$` where econ has `%`: "XRP above $6.50" vs "XRP reach $6.00" scored 0.917. Handles `$100k`/`$129,999.99` notation, normalises Kalshi's cent-below convention (`above $99,999.99` **is** the $100,000 market), and reads direction from both vocabularies — `above/reach/hit` vs `below/dip to/drop to` — because "XRP above $2.00" and "XRP dip to $2.00" are the same strike and opposite bets at 0.919. Strikes compare **exactly, in cents**: `NUMERIC_EPS` is an absolute margin sized for percentages and called `$0.02` and `$0.06` the same market. `"hit $50,000 before $100,000"` is a race between two strikes, not a threshold, and gets its own unit so nothing can pair with it.
- `extractDeadline(title)` / `deadlinesCompatible(a, b)` — the numeric gate is inert on politics and crypto titles that carry no number at all, so deadlines are what separate "Tempo launch a token **before Jan 1, 2027**" from "**by December 31, 2027**" (0.962, a full year apart). Tolerance is 3 days, small but non-zero: "before Jan 1, 2027", "before 2027" and "end of 2026" name the same boundary while parsing a day apart. `by <year>` reads as the *start* of that year (Kalshi's own `side_label` confirms it — "by 2027" is labelled "Before 2027"); `in <year>` reads as the whole year.
- `hasUnresolvedDeadline(title)` — Polymarket routinely drops the year ("by June 30?"). A stated cutoff we can see but cannot resolve is **not** a missing signature, so it is rejected against a side that does state its year. Two vague titles still fall through.
- `strikePresenceCompatible(a, b, titleA, titleB)` — a market that names a strike and one that does not are not the same claim. This is what finally killed the "positive return in 2026" family, which carries no threshold, deadline or unit and so passed every other gate. **The guard matters more than the rule**: absence of a *parsed* claim is not absence of a claim, so it only rejects when the bare title states no value at all (years, **quarters and calendar dates** excluded — stripping only years left "Q3" and "December 31" reading as stated thresholds, which waved six GDP thresholds through against one strikeless "US GDP Growth in Q3 2026?"). A first version of this returned the side already known to be null and therefore always rejected — it cost a labeled case, and only the eval caught it.
- `rankingCompatible(a, b)` — a superlative on exactly one side (best, worst, highest, lowest, top, most, all-time high). "Positive return in 2026" against "best performance in 2026" scored 0.896: one asks whether an asset clears zero, the other whether it beats every other. Neither states a strike, so claim asymmetry cannot separate them.
- - `econMetrics(title)` / metric sets — what the market actually
  measures (gdp, gdp_nominal, inflation, fed_rate, regime,
  unemployment, recession, net_worth, debt, equities, tariff). Every
  other gate reads a number, a period or a deadline, so two econ
  markets stating none of those are separated by nothing:
  "State of the economy — Soft landing" against "Fed Rate Hike in
  2026?" scored 0.794. Compared as sets, rejecting only on
  **disjointness**, so a title naming both metrics or naming none
  blocks nothing. `gdp_nominal` drops the generic `gdp` tag, because
  "current-dollar gross domestic product" matches both patterns and
  the sets would otherwise still intersect — nominal ran ~2 points
  above real through 2026, which is exactly the gap that renders as
  free money.
- **Touch vs terminal.** Kalshi runs both shapes on the same coin,
  strike and date: `KXBTCMAX150` resolves if the price is above the
  strike at ANY POINT before the date; `KXBTCY` resolves on the average
  of the sixty seconds before 12 AM EST, AT that moment. A touch market
  is always at least as likely to resolve Yes, so pairing the two
  manufactures an edge. Read from the VERB — "reach", "hit", "above … by"
  describe a window whatever date follows — because Kalshi states a
  window's end as a moment ("above $6.00 by 11:59 PM ET **on** Dec 31,
  2026") and letting the moment decide called five correct XRP pairs
  terminal.
- **A missing year does not make the month unreadable.** Polymarket US
  drops years constantly ("Elon Musk Net Worth on August 31?").
  Rejecting every bare date would have killed four correct December
  pairs along with the August one; comparing month and day separates
  them. The comparison is circular over the year so Dec 31 and Jan 1
  read as one day apart.
- **Direction on counted changes.** "Exactly 1 cut" and "1 Fed rate
  hike" share unit `count` and value 1 and are opposite bets. `dir` is
  a separate field, not part of the unit, so a title whose direction
  cannot be read still compares on unit and value.
- **Kalshi's bucket labels put the number first** — `6.1% or Above`,
  `0.0% or Below`, `2.6% to 3.0%`. Every comparator-first pattern
  missed them and they parsed to nothing at all. Ranges compare with
  one tick of slack on the **low** edge only: Kalshi labels a bucket by
  its first included value where Polymarket writes the boundary, so
  1.1–1.5 and 1.0–1.5 are the same bucket while 2.6–3.0 and 2.0–2.5
  are not.
- **Thresholds spelled out in words** — "hit zero", "negative growth".
  Teaching the extractor one side of such a pair without the other
  turns a correct match into an asymmetry rejection, which is how
  `0.0% or Below` ↔ `Negative GDP growth` nearly died.

`scalarSignaturesCompatible(a, b, sportTag)` combines them. **Reject only when both sides have an extractable signature and it disagrees** — anything unrecognized falls through to embedding score alone, so the extractors don't need to understand every phrasing to be useful. The deadline rules above are the deliberate exception: absence of a *resolvable* year, where a year is clearly being stated, is itself information.

Matching is **globally greedy**: build all gate-passing `(kalshi, poly, score)` candidates, sort by score descending, then assign. Assigning per-Kalshi-row in DB order (the old way) meant whichever row was processed first claimed a contested Polymarket market, not the best-scoring one.

`matchNonSportsMarkets()` is shared by both `matchonly` and normal mode. They were separately duplicated for a while and drifted (a diagnostic added to one branch, missing in the other) — keep them unified.

## Sports matching (an exact join, not a text match)

Sports does **not** use embeddings or similarity. Both venues publish
the game as structured identifiers, so matching is a join on
`{date, unordered pair of team codes}`:

```
Kalshi ticker  KXMLBGAME-26AUG271910MILNYM-NYM
                          ^date    ^teams ^side
Poly    slug   mlb-mil-nym-2026-08-27
```

Helpers live in **`lib/sportsKeys.js`**, imported by both `embed.js`
(which builds the pairs) and `markets.js` (which prices them). They must
agree on the team-code vocabulary — a divergent copy would pair a game
correctly and then price the wrong half of it.

- The Kalshi side suffix (`-NYM`) is what makes the concatenated team
  blob splittable: `MILNYM` minus `NYM` leaves `MIL`. There is no other
  unambiguous split point between two variable-length codes.
- `TEAM_CODE_ALIASES` maps Kalshi codes to Polymarket's, and is
  deliberately codes rather than names. Diffing all 32 NFL codes on both
  venues turned up exactly two disagreements, same as MLB's two — the
  venues agree on nearly everything, which is why this replaced a
  30-entry full-name map per league.
  **The Los Angeles pair is a trap**: Polymarket writes the Rams as
  `LA` but the Chargers as `LAC`, so `LAR→LA` while `LAC` needs no
  alias. One rule for "both LA teams" pairs the wrong club and prices
  the wrong half of the game.
  The map is flat across leagues, so a new league's codes have to be
  checked against the existing entries, not just against its own venue.
- **`polyOutcomeIndex()` decides which Polymarket price belongs to a
  Kalshi side.** Slug order matches `outcomes` order on every 2026
  fixture Polymarket lists (45/45), so it is a lookup. Do not go back to
  keyword-matching the side label: `"A's"` has no token longer than two
  characters, so it matched nothing and fell through to outcome 0 — the
  *opponent's* price — and `"New York M"` matches "New York Yankees" as
  readily as "New York Mets". Both render a large fake arbitrage.
- Games whose date has passed are skipped at match time.
- A market with no parseable key cannot join. That closes the hole where
  a Polymarket futures market (`mlb-world-series-champion-2026`, no date
  in the slug) matched a single game, because the old `datesCompatible()`
  read a missing date as permission to pair.
- Kalshi titles its game markets from one side ("San Francisco wins"),
  so the display title is rebuilt from `rules_primary`, which states the
  matchup and date in full. Matching does not depend on this.

**Why it was rewritten:** Kalshi changed its wording from
`"Cincinnati vs Chicago WS Winner? — Chicago WS"` to
`"San Francisco wins"`, the title regex returned null for all 74 open
MLB markets, and every one was skipped. Only stale rows still in
`markets` parsed, so a discovery run reported 66 new pairs of which 61
were games played two weeks earlier — and reported success throughout.
`matchDiagnostics.kalshiKeyFailures` exists so the next format change is
loud instead of silent.

### College football keys on NAMES, because its codes cannot be trusted

`KXNCAAFGAME` is **250 open games** against MLB's 106, and the biggest
sports addition available. It does not fit the code-based join:

- **178 of 275 Kalshi codes disagree with Polymarket's.** That is an
  alias map two orders of magnitude past MLB's two entries, and it
  would rot every time either venue renamed a school.
- **Kalshi REUSES three codes for different schools** — `CSU` is both
  Colorado St. and Central State (OH), `KSU` is Kansas St. and Kentucky
  State, `WEB` is Weber St. and Webber International. A flat map cannot
  say "KSU means Kansas State here and Kentucky State there", so it
  would key two fixtures to one game and pair the wrong teams.

Both venues publish clean **names** — Kalshi's `yes_sub_title`,
Polymarket's `teams[].alias` and its moneyline `outcomes` — and names
are unique on both sides (Polymarket reuses no code at all). So
`NAME_KEYED_LEAGUES` keys these on the normalised name and needs no
alias table.

- A single Kalshi market names only **its own** side, so the two sides
  are regrouped by event (`kalshiEventOf`) before a two-name key exists.
- **CFB slugs carry digits in the code** (`cfb-lcdbfc25-nwst-2026-08-27`),
  which the letters-only pattern in `polyGameKey` rejects outright —
  hence `polyGameDate`, which reads the date without the codes.
- `outcomeIndexByName` resolves which Polymarket outcome a Kalshi side
  refers to. On this league it is a lookup, where the keyword fallback
  would be a guess.

**Measured against the live slate: 219 of 250 games join, 0 key
failures, and all 219 outcome indexes resolve.** The 31 that do not
join are Kalshi carrying a mascot ("Central Washington Wildcats")
where Polymarket has the school ("Central Washington"), plus games
Polymarket does not list. **Prefix matching would recover some and is
NOT safe**: "michigan state" starts with "michigan".

**polymarket.us DOES list CFB, and two bugs hid it.** `.us` names the
league **`cfb`** where our sport tag says `ncaaf`, so the slug builder
produced `aec-ncaaf-…`, every one of which 404s. And
`fetchPolymarketUsGames` was entirely code-keyed, so a name-keyed
league could not name a game to ask for. `usLeagueFor()` maps the token
and the US fetch now takes the name-keyed path.

**Test the gateway with `?slug=`, not a path segment.** A market is
`/v1/markets?slug=<slug>`; `/v1/markets/<slug>` returns 404 for
*everything*, including slugs the site renders. That false negative is
what produced the claim above, and a control — a known-good MLB slug —
is what caught it. Never conclude "not listed" from a probe that has
not been run against something known to exist.

**The live tag is `100351`, not `636`.** `636` ("college football") is a
2025 archive — 53 events, all closed but one futures market — and
reading it is how this league was first, wrongly, written off as
unlisted by Polymarket. `scripts/sports-keys.test.mjs` pins the three
collisions and the near-misses a fuzzy matcher paired wrongly.

### Prime-time games date a day apart on the two venues

**Kalshi dates a game by its US EASTERN date; Polymarket dates the same
game by its UTC one.** An afternoon kickoff agrees. A 8:15pm ET kickoff
is 00:15 UTC the NEXT DAY, so Thursday Night, Sunday Night and Monday
Night Football were unjoinable as a class — measured on the live slate,
**7 of 32 NFL games**, every one +1 day, every one with a UTC kickoff
between 00:15 and 00:35, while all 25 that joined kick off between
17:00 and 20:25 UTC. They are also the most-watched games of the week.

**Do not "fix the timezone properly" — the measurement says it breaks
MLB.** MLB joins **41 of 41** on the ticker date as it stands. Rebuilding
the key from Kalshi's own `occurrence_datetime` scores 39/41 and from
`close_time - 48h` scores 23/41, so either principled-looking rule
*loses* games that work today. Polymarket's date convention differs per
league — a fact about their sports feeds, not something derivable.

So `WEEKLY_LEAGUES` (nfl, ncaaf) get a **one-day retry**, and the list
is the safety argument: a retry is only sound where a fixture cannot be
adjacent to another meeting of the same two teams. NFL and college
football play once a week; **MLB, NBA and NHL play series on
consecutive days**, where +1 could pair Monday's ticket with Tuesday's
book. `scripts/sports-keys.test.mjs` pins all three exclusions.

Two further guards, both load-bearing:

- **Every exact key is claimed before any retry runs.** Interleaving the
  passes would let an early Kalshi row's retry take the game a later row
  matches exactly.
- **A retry only takes a Polymarket row no exact key wants.**

`joinedNextDay` in `matchDiagnostics` counts them, so a venue changing
convention shows up as a number rather than as a quietly smaller slate.

**Verified in production 2026-09-05.** NFL `joined` went 50 -> **57**
with `joinedNextDay: 7` and an EMPTY `unjoinedKalshiKeys`; the recovered
seven are all on polymarket.com, which took that venue 25 -> 32. MLB
came back `joinedNextDay: 0`, `unjoinedKalshiKeys: []`, 76 pairs — the
retry never fired, which is the guard working rather than the guard
being untested.

### An unscoped read hit the row cap and re-embedded forever

`embedRemaining` for politics went **4233 -> 3692 -> 4384** across three
consecutive runs, spending 1,200 Voyage embeddings each time and
converging on nothing.

The embedded-titles read — the one that decides `needsEmbedding` — had
**no `sport_tag` filter**, so it asked for every embedded row on the
exchange (econ 28,797 + politics 26,239 + crypto 22,684) against
`fetchAllRows`'s `maxRows` of 60,000. Past the cap it returned what it
had **silently**, so every row beyond read as never-embedded, was
re-embedded, and *which* rows fell past it moved with page order — hence
a number that wanders instead of falling.

A category run only ever asks about rows in its own category, so the
other ~50,000 were paid for and never looked up. It is scoped now.

**Hitting the cap is a truncation, not an answer**, and `fetchAllRows`
now says so through the `errors` channel it already had —
`embeddedReadErrors` in the response. A read that cannot distinguish
"the tail does not exist" from "I stopped looking" is the same class as
the `Set` that collapsed 79 frozen series into one null.

**Verified in production 2026-09-05: politics went from 4,384 stuck to
`embedded=79 remaining=0`.** The backlog was never a backlog — it was
the same rows being bought again every run. `embed` fell from 15-21s to
**1.5s**, and the series gate went from holding back ~5,000 rows to
**567**, because it is now reading a set that means what it says.

### Implausible pairs are hidden, not just unflagged

**Two venues do not disagree by 15 points on the same claim.** The
`IMPLAUSIBLE_SPREAD_PTS` guard used to suppress only the arb badge, so
the card still rendered "Kalshi 92% / Polymarket 10%" side by side — and
a reader who sees that concludes the site is broken, which costs more
trust than showing nothing and is the CORRECT conclusion, because the
pair is wrong. `/api/markets` now drops them and counts them under
`hidden.implausibleSpread`, named separately from `longShots` because a
long shot is the product working and this is the matcher failing.

Measured 2026-09-03: **24 of 535 displayed legs** were over the
threshold, 22 of them politics. Every one read by hand was a matching
fault rather than an edge. Four distinct failure modes, three now gated:

- **Negation.** "Zelenskyy and Putin meet before 2027" against "Will
  Zelenskyy and Putin NOT meet before 2027" — 0.908 similar, priced 7%
  against 92%. `hasNegation` uses a SHORT list of inverters; "no" is
  excluded because it is load-bearing in "no more than 3 cuts" and
  would cost a family of correct threshold pairs.
- **Opposing modifiers.** "Red wave in 2026" against "Blue wave in
  2026" — 0.913, priced 6% against 77%. Each side must commit to one
  pole and only one, so a title naming both parties states no
  preference and is not caught.
- **National versus state.** "Democrats win exactly 5 seats in the U.S.
  House" against "House Seats … In Arizona — 5". `statesNamed()`
  already existed and did not catch it: the asymmetry rule rejects only
  on MUTUAL disagreement, and the national side names no state. That
  rule is right nearly everywhere and wrong here — on a title that says
  "U.S." explicitly, naming no state IS the claim.
- **Participant scope** ("Trump meet Putin" against "Trump, Putin AND
  Zelensky meet together") is NOT gated. Every rule that catches it
  also rejects correct pairs where one title omits a name, and the
  display filter catches it anyway.

Some implausible pairs are not text-diagnosable at all — Delcy
Rodríguez "de facto head of state" against "the leader of Venezuela"
reads as the same claim and prices 81 points apart. The gates handle
what the words reveal; the display filter is what makes the rest
invisible to a reader.

### Why a pair is missing is usually latency, not the matcher

`?explain=<kalshiId>` on `/api/embed` scores one Kalshi row against
every Polymarket row in its category and reports the score **and** the
gate verdict per candidate. It writes nothing and reads one row on the
Kalshi side, so it answers in seconds where a full politics `matchonly`
does not fit in Vercel's 300s ceiling at all.

**The first thing it found was that the matcher was right.** Searching
"government shutdown" returned 9 markets and 0 matched;
`KXGOVTSHUTDOWN-26OCT01` against `gsc-usfedgvmt-by-2026-10-01` scores
**0.8836**, passes every gate, and appeared in the very next dry run.
It was simply **not written yet**. Discovery and matching are DAILY, so
a newly listed market waits up to 24 hours to be paired — measured at
**135 politics pairs pending** (882 the matcher would write against 747
stored). Before theorising about a gate, check whether the matcher has
run since the market was ingested.

Two of the four "gaps" sampled this way were the matcher being
**correct**: `recession` is Kalshi's US markets against Polymarket's
Japan and UK ones (the `mentionsNonUsRegion` gate), and `tariff` is
Kalshi's `at least 10%/20%/30%` ladder against Polymarket's "a tariff
increase", which states no threshold (`strikePresenceCompatible`).
**"0 matched" is not evidence of a gap.**

### How someone leaves office is part of the claim

Auditing the pending 882 turned up three wrong pairs of one shape:
Kalshi counts members who **lose** a primary or a re-election where
Polymarket counts members who **retire**. "Exactly 6 House Republicans
lose their primary" was matched against "the number who retire is 44 or
more".

The numeric gate does not save these. It rejects only when BOTH sides
parse, and `be 44 or more?` is a phrasing `extractNumericClaim` does not
read, so two counts a factor of seven apart passed on score alone.
Teaching it that phrasing would help but would not fix this: six
retirements and six primary losses are different markets even when the
number agrees.

`departureModes()` compares them as sets and rejects only on
disjointness, like `econMetrics` — a title naming both modes or naming
none blocks nothing, which keeps it inert on the ordinary "will X win"
races that are most of the category. `lose_primary` drops the generic
`lose_general` tag, or "lose their primary" would match both patterns
and the sets would still intersect.

### Diagnostics convention

Both modes return `matchDiagnostics` with `threshold`, embedded counts, `acceptedPairs` (what was actually paired, post-gate, post-exclusivity), and `topScores` (best candidate per Kalshi row **regardless of threshold or gate**). `topScores` is what distinguishes "real candidates just under threshold" from "nothing close" from "gate correctly rejecting". Write routes return per-stage `writes` counts and real error strings. **Keep this** — nearly every bug this codebase has had was invisible until the relevant counter/error was surfaced in the response.

## Polymarket US is a different exchange

`polymarket.com` and `polymarket.us` are **separate venues**, not
regions of one site: different market sets, different slugs, different
books. A US account can only trade `.us`, so pricing a Kalshi leg
against a `.com` book produces an edge the reader cannot take. Both are
stored — `markets.platform` is `polymarket` or `polymarket_us` — and a
game pairs against every venue that lists it.

Same claim, same moment, to show the books genuinely differ:

```
Kalshi         Bitcoin above $199,999.99 by Dec 31 2026   0.03 / 0.04
Polymarket US  Bitcoin above $200k by 12/31/2026          0.05
```

Public market data: **`gateway.polymarket.us/v1`, no API key** — and a
key would not add any. Polymarket US's own quickstart says market data
needs no authentication, and describes the keyed API as the one you
"use to trade". The **one** thing a key unlocks that matters here is
`wss://api.polymarket.us/v1/ws/markets` — market data, order book and
trades over a socket, which is key-gated and would replace the polling
this project does. It needs app KYC, and a socket needs an always-on
worker Vercel functions cannot host, so it is an architecture change
rather than a config one.

- **Open games ARE in the list endpoints now** (2026-12-24:
  `/v1/events?closed=false` held 3,691 events and 1,968 open `aec-` game
  markets; `/v1/markets?closed=false` has them too). They held none when
  `.us` game discovery was built, which is why it builds slugs from the
  `.com` side. It still does: nobody has checked that the lists hold EVERY
  game, so compare against the slug lookups before switching to them.
- **`seriesSlug` is silently ignored.** `?seriesSlug=mlb-2026` and
  `?seriesSlug=mlb` return byte-identical pages of 2025 NFL games —
  the same trap as polymarket.com's ignored `tag=`/`search=`.
  `closed=false` is a real filter; assume nothing else is without
  checking that two different values return different rows.
- Slugs are `aec-<league>-<away>-<home>-<yyyy-mm-dd>` using the **same
  team codes and the same order as `.com`**, so a `.us` slug rebuilds
  from a `.com` slug with no second alias table, and `polyOutcomeIndex`
  carries over unchanged.
- **A `.us` WEB url is not `/event/<slug>`, and both shapes 404 in their
  own way.** A game is
  `/sports/<league>/<slug minus the aec- prefix>?marketSlug=<full slug>`.
  Everything else is addressed by its PARENT EVENT —
  `/event/us-saa-q3-2026-10-29?marketSlug=gdpc-us-saa-q3-2026-10-29-gt2pt0`,
  where `/event/gdpc-...-gt2pt0` is a not-found page. Both were read off
  polymarket.us's own markup; `lib/titles.js` builds them and
  `scripts/poly-us-url.test.mjs` pins both branches.
- **The event slug cannot be derived and is not on the market.** A `.us`
  market carries no eventSlug, eventId or ticker, the family prefix
  varies in length (gdpc, cpc, enwc, nphc, ushsscc, pnwpc, rdc, vtc),
  and `cpc-btc-100k-10-31-2026` belongs to the event `btc-100k` — the
  date is dropped. `fetchUsEventSlugs()` pages `/v1/events?closed=false`
  to build the map and stores it in `event_ticker`. It is a lookup only,
  so a gap there costs a link, never a market.
- **Status codes cannot test a `.us` URL.** The wrong route answers
  **200** and renders its not-found state client-side, and the `<title>`
  is inconsistent between identical requests — the same URL gave
  "Seattle Mariners vs. Boston Red Sox" once and a bare "Polymarket" the
  next time. Grep the body for a `page-not-found` marker AND for content
  that only the right page has, against a deliberately-wrong control.
- **`/bbo`'s `bidDepth`/`askDepth` count PRICE LEVELS, not contracts**
  (found 2026-12-23, checked on 52 games: `bidDepth: 20` on a book with
  56,276 contracts at the best bid). They were stored as sizes for months,
  so every .us `maxContracts` and `edgeDollars` was wrong in both
  directions. Prices and sizes now come from `/book` (`fetchUsBook` +
  `usTouch`), in discovery and the refresh; `fetchUsBbo` no longer returns
  them. The refresh reads the ~1,370 paired US books one at a time (25s, none
  failed) WHILE it reads Kalshi. Kalshi is the slow part: 244s on a runner
  with 429 back-off, and nothing is written until every read is in; the log
  prints `timings`. **The box was not finishing it (2026-12-23)**: no box
  write for 14 minutes on a 5-minute timer, and the watchdog's own log shows
  prices 10-20 minutes old most of the time since at least Dec 16. Probably
  the unit's 240s limit (not confirmed: the box's log was not read). The
  Vercel cron is what keeps prices moving, in ~4 minutes of its 5. A failed read writes null
  sizes. The stored sizes are the slug's FIRST team's: a Kalshi side on the
  second team takes the other queue (`sizesForOutcome`). A US pair can
  report `depthKnown: true`; `polymarket.com`'s market list has no depth.
- **A game winner can be re-listed as `<slug>-v2`** (2026-12-23: every NBA
  and NFL game from Dec 25 on; NHL and college still plain). The old name
  leaves `/markets` but answers 200 on `/bbo` and `/book`, empty, with
  `MARKET_STATE_EXPIRED`. A `-v2` waiting to open reads `closed: true`, so
  discovery asks again daily. `fetchUsGameMarket` tries the plain name, then
  `-v2`; both rows can be stored, and the join takes the higher
  `listingVersion`. A refresh of an expired name empties its prices, or the
  page fell back to the last one. **Links drop `-v2` from the path and keep
  it in `marketSlug`.** .us dates a game in Eastern time, as Kalshi does, so
  a prime-time NFL game sits a day later on .com only: the US lookup borrows
  the .com slug's team order across that day (11 NFL games had none).
  College rows take the side name that agrees with .com's school name; the
  longest one is often the mascot, which cost 18 of 29 bowl games their US
  leg. Any new regex on a .us slug must allow `-v\d+` after
  the date. `scripts/us-relist.test.mjs`.
- **`/v1/markets/<slug>/book` publishes the FULL LADDER**, and this file
  said for a long time that it did not. Probed 2026-09-18 against a live
  MLB market: 200, with **21 bid levels and 23 offer levels**, sizes
  included. The claim was never tested, only inherited — and it cost the
  depth walk every US leg, on the venue the site's default filter shows,
  so the feature was invisible to most readers by construction.
  **The ask side is keyed `offers`, not `asks`**, which is very likely
  how it was written off: reading `asks` returns undefined, and an
  undefined ladder looks exactly like an absent one.
- **Which outcome a `.us` book quotes is PROVEN per market, never
  assumed.** `/book` takes a market slug and says nothing about its
  side, and this venue's `outcomes`/`outcomePrices` are already
  documented as misaligned. `usPolyOffers()` compares the book's touch
  against the leg's stored touch: equal means the book is this leg's
  side, complementary means mirror it, neither means SKIP. A book
  symmetric about 50c matches both tests and is refused as ambiguous —
  a ladder for the wrong outcome is worse than no ladder, because it is
  confident. `scripts/us-book-side.test.mjs` pins all four cases.
- **Fees differ per venue.** US prices its taker fee off
  `feeCoefficient` against `.com`'s `feeSchedule.rate` of 0.05. It is
  **0.11 on every open .us market since 2026-12-23** (2.75c at 50c; it was
  0.0695, 1.74c): the rate for app and website traders under $10,000 over
  30 days, then 0.10, 0.09 at $50,000, and 0.0695 at $250,000. **API orders
  still pay 0.0695**, so the research code keeps it. .us rounds each FILL's fee to the cent, half to even. Read it
  per market; never assume the two charge alike.
- `outcomes`/`outcomePrices` are misaligned here too — a market with
  `outcomes ["No","Yes"]` returned `["0.0400","0.97"]` where 0.04 is the
  YES. Read `marketSides`, where each side carries its own price.
- **The listing horizon is the next SLATE, not a fixed number of days.**
  This file said "~2 days ahead" and NFL disproved it on the first run:
  12 US-tradable legs for fixtures 12 days out. Measured on 2026-09-01
  against pairs the site actually holds — MLB +0 to +2 days, NFL +12 —
  which is what a daily sport and a weekly one look like under the same
  rule. Do not code against a day count.

  A 404 means *not listed yet*, not an error; `fetchUsGameMarket`
  returns `notListed` so the two cannot be confused, and that is what
  makes the horizon a non-issue in practice.

  **Probe with REAL fixtures.** Testing this with constructed slugs
  proves nothing: `aec-nfl-was-dal-2026-09-13` comes back absent
  because WAS at DAL is played on the 20th, not because the venue is
  behind. An invented matchup and an unlisted one are the same 404.
- **Reads must use `POLY_PLATFORMS`, never `.eq("platform",
  "polymarket")`** — that filter excludes `polymarket_us` exactly, which
  is how 30 successfully fetched US markets produced zero US pairs while
  every counter looked healthy.
- Testing from a sandbox: a 403 reading `Host not in allowlist:
  gateway.polymarket.us` is the local egress proxy, **not** Polymarket
  and not the code. curl is proxied differently — verify with curl, or
  against the deployed route.

## Executable pricing (books + fees)

The arb number is what the trade actually costs, not what the midpoints
suggest. `lib/fees.js` owns the maths; `/api/markets` returns
`feesIncluded: true`.

**Both venues charge takers on the same quadratic curve** — most
expensive at 50/50, near zero at the extremes. The site prices taker
legs only, because an arb is two orders that cross:

```
Kalshi      contracts x 0.07 x fee_multiplier x p(1-p)
Polymarket  shares    x rate x (p(1-p))^exponent
```

**Fee parameters come from the APIs, never hardcoded.** Kalshi's
`fee_multiplier` is per-series on `/series/<ticker>` (0.5 on KXMLBGAME);
Polymarket's `feeSchedule` is on the market (`{rate, exponent,
takerOnly, rebateRate}`, rate 0.05 for sports). Polymarket changed its
rates mid-2026 — a constant in code goes stale silently and produces
confident wrong answers. Both are stored per market row.

- **A missing `fee_multiplier` means 1, not 0.** Defaulting it to zero
  prices every Kalshi leg as free and manufactures edges.
- **Kalshi sports games DO charge makers.** `fee_type` on
  `/series/<ticker>`, checked 2026-10-15: `quadratic_with_maker_fees`
  on KXMLBGAME (multiplier 0.5 since 2026-08-07, 1 before), KXNFLGAME,
  KXNBAGAME, KXNHLGAME, KXNCAAFGAME, KXNCAAMBGAME, KXWNBAGAME and
  KXEPLGAME; only KXMLSGAME is plain `quadratic`. That maker fee is
  0.0175 x fee_multiplier x C x p(1-p), rounded like the taker's
  (`kalshiMakerFee`). The 15-minute series are `quadratic`, so the m15
  maker backtests' zero fee does not carry over to sports.
  `/series/fee_changes?series_ticker=X&show_historical=true` lists past
  and scheduled changes; backtest a period at the fee it had.
- **Kalshi rounds its fee UP per ORDER, to the ACCOUNT's precision** —
  $0.01 for an FCM-cleared account, **$0.0001 for a direct member**
  (Kalshi's "Fee Rounding" page: per-fill fee ceil'd to $0.000001, the
  balance aligned to the account's precision, overpayment rebated per
  order). Measured on the trader's direct account 2026-10-14: six
  one-contract KXBTC15M fills charged exactly ceil($0.0001) of the
  formula (0.005733 -> 0.0058), where whole-cent rounding charged 1c on
  every one. `kalshiTakerFee` defaults to $0.0001 (every m15 backtest, the
  paper bot, the trader's vendored copy); the SITE passes
  `KALSHI_FCM_FEE_PRECISION` and still prices the cent, as its `/fees`
  copy says — true for FCM accounts, pessimistic for direct ones.
  `scripts/kalshi-fee.test.mjs` pins the six fills.
  **The order reply's `average_fee_paid` is not the charge.** It is per
  contract, truncated to 4 decimals (0.00527 -> 0.0052), so multiplied by
  the count it reads up to C x $0.0001 LOW and never high. On the trader's
  first 10-contract fill (2026-10-19) a fee stop checking it wrote a false
  KILL and held live trading for ~7 hours. Six 10-contract fills
  (2026-10-19..20) matched the formula exactly on the fill channel's fee
  total. The fee is concave in price, so the per-level sum is at or below
  the formula at the average price. Kalshi's per-fill rounding to
  $0.000001 adds at most a tick, so a $0.0001 overcharge tolerance is
  enough.
- **Polymarket quotes one book per market, on outcome 0.** The other
  outcome is its exact complement in a binary CLOB, so it is derived at
  read time (`complementBook`) using the same identifier-based outcome
  index the sports join uses. Storing both would let the copies
  disagree.
- **Depth goes stale far faster than price, and the cron is slower than
  it claims.** A stored 917-contract queue was really 44 by the time it
  was read — turning "+1.26¢, ~$11.55" into ~$0.56, a 20x overstatement
  on the one number a reader would act on. `/api/markets` therefore
  re-checks the Kalshi touch size **live** for pairs the maths calls
  profitable (a handful, batched by series) and reports
  `pricing.depthChecked` / `depthCorrected`. Prices tolerate staleness;
  sizes do not.
- **An edge without a size is not a finding.** The same Bitcoin strike family offered 7 contracts at one price and 710 at another — six cents of profit versus fifteen dollars. Kalshi publishes size on the YES book only, which covers both directions: taking NO at `no_ask` is the same trade as selling YES at `yes_bid`, so the YES bid queue backs it.
- **A missing ask yields `null`, not a big number.** "No executable
  price" and "no edge" are different answers; the card says which.
- **The threshold is $1.00**, because that is what a matched pair pays
  out. The old `< 0.97` cushion was standing in for costs that are now
  measured.
- **The <=15pt implausible-spread guard lives in the API, with the
  calculation — never only in a client.** It was in `pages/index.js`
  alone, so the site did not render the bad pair but `/api/markets`
  published `profitable: true` on it and every other consumer believed
  it. The live case: Kalshi had Delcy Rodriguez at 0.89/0.92 for
  Venezuela's de facto head of state — consistent with its own outcome
  set, which sums to 1.15 — against Polymarket's 0.09/0.10 on the
  identical-reading claim. Executable pricing called that a 78c edge
  because both legs were individually takeable.
  `pricing.implausibleArbs` counts what the guard catches, so degrading
  match quality stays visible.

Worked example — Kansas City vs Toronto on live books:

```
old  min(0.53, 0.545) + min(0.47, 0.455) = 0.9850  -> flagged ARB
new  0.5388 + 0.4724                     = 1.0112  -> -1.1c, not a trade
```

### The edge is priced at a size you could actually fill

`DEFAULT_ORDER_SIZE` (100) is a modelling convention: it exists so
Kalshi's per-order cent rounding is not charged in full against a single
contract. It stops being realistic the moment the book holds less than
that, and on live data that is **302 of 669 legs**.

The error is not academic. The rounded-up cent amortises over the size
actually traded, so a 4-contract book pays it over 4 rather than 100 —
measured at up to **0.92¢ per pair**, and enough to flip a real market:
an econ pair quoted **99.979¢ at the convention size and 100.149¢ at the
four contracts on offer**. The site was badging that as an arb, and
there was no size at which it was one.

`tradeableArb()` prices at `min(DEFAULT_ORDER_SIZE, maxContracts)`.
Only ever **smaller** — past ~100 contracts the rounding is already
amortised to nothing, so modelling a bigger order changes nothing and
`maxContracts` above 100 leaves the figure untouched.

- **Live effect: profitable legs 53 -> 52, 284 legs repriced.** Losing
  one is the point, not a cost — precision over recall, and an edge that
  exists only at a size nobody can fill is not an edge.
- **It is less optimistic, not a guarantee.** `maxContracts` is itself an
  upper bound wherever Polymarket publishes no depth, so `depthKnown`
  still has to be read.
- `edgeDollars` multiplies by `maxContracts`, so it was compounding the
  error: a per-contract edge computed at 100 contracts, scaled by a
  ceiling of 4. It now scales a figure that is true at the size on offer.
- `pricedAt` is reported, so the card and the calculator can be **seen**
  to agree rather than differing by a rounding artefact a reader cannot
  place. Two prices for one trade, ten pixels apart, costs more trust
  than the hundredth of a cent between them is worth.

**The rounding penalty is lumpy, not monotonic** — on one fixture it is
+0.25¢ at 1-3 contracts, **exactly 0 at 4**, and +0.107¢ at 7. A test
fixture that lands on a cent boundary passes while proving nothing;
`scripts/position-size.test.mjs` therefore asserts the strict case at 7
and the weak case (`never cheaper`) across a range.

### One panel, because two calculators disagreed by 7x

The card showed a walked-ladder figure — "$40.03 across 11,317
contracts" — in its own box, directly above a size input whose **max
was 1,126**. Both described the same trade. A reader asked the obvious
question: which is it?

Both were right about their own arithmetic, which is what made it bad.
`profitCurve` walks 94 Kalshi levels against 60 Polymarket ones and
finds the profit-maximising size. `positionAtSize` knows ONE price
level, so it is exact up to the touch's own depth and cannot price a
contract past it — the cap was the calculator honestly refusing to
lie, next to a box advertising a trade it would not let you enter.

**Raising the cap alone would have been worse.** Pricing 11,317 at the
touch rate gives **$59.10** against the true $40.03: a 48%
overstatement that looks consistent, where the contradiction at least
announced itself. `scripts/curve-position.test.mjs` pins that number
so the shortcut is not taken later.

So there is one panel. Above the touch depth the calculator prices off
the curve, and **that is exact rather than approximate**: every curve
point is a level boundary, and between boundaries the marginal price is
constant, so profit is linear and interpolation is arithmetic rather
than estimation. It holds only while the curve carries every boundary,
which is why `profitCurve`'s cap moved 40 -> 250 — measured first, at
the old cap one leg of 34 was thinned at all and every curve on the
response cost 36KB of 1.44MB.

**The copy names the trade instead of the technique.** It said "walking
the book to 0.26c each", which assumes the reader already knows what
the panel is telling them. It now says the best price only holds N
contracts worth $X, that buying more means taking worse prices further
down, and that past the best size the next contract costs more than it
pays. The two chips are "best price" and "most money" rather than one
unexplained `max`.

### Naming the venue is the whole point of the row

The bars read `KALSHI` / `POLY US` / `POLY`. Two labels differing by two
characters, a few cents apart, read as the same venue listed twice or a
typo — and worse, **the unqualified one is the one a US reader cannot
trade**: a reader who has heard of Polymarket takes the bare `POLY` for
the real one, and that is `polymarket.com`. It is now `POLY GLOBAL`, so
both labels name a jurisdiction and neither reads as the default.

The label column is 96px and `nowrap`; `POLY GLOBAL` wrapped to two
lines at 86px on a 375px screen. The "widest book" caption's
`paddingLeft` tracks that width plus the row gap, or it stops lining up
with where the bars start.

### /api/refresh is the exception, and deliberately so

Every other job route 401s the moment `CRON_SECRET` is set. This one
does not, because **the browser calls it**: `pages/index.js` requests
an on-demand read whenever what is on screen is over
`ON_DEMAND_AFTER_SECONDS` old. Gating it identically would have flipped
price freshness from ~20 seconds to whatever the throttled cron
manages — 45 minutes to 3.5 hours — the moment the secret was set, and
silently, because on-demand failure is silent by design.

So an unauthenticated caller is **allowed and pays the cooldown**:
`effectiveIfStale()` floors `ifStale` at 180s for them. The ↻ button
still refreshes whenever the prices are genuinely stale; what it cannot
do is force a venue read in a loop. Only a credentialed caller gets
`ifStale=0`.

**The floor applies whether or not one was asked for.** Omitting
`ifStale` entirely would otherwise buy an unconditional venue sweep,
which is precisely the thing being bounded — and it is the case a naive
implementation gets wrong. `scripts/cron-auth.test.mjs` pins it, along
with the requirement that nothing changes at all while `CRON_SECRET` is
unset.

The routes that spend money have no such exception: `/api/embed`
(Voyage), `/api/v2/extract` and `/api/v2/extract-eval` (Anthropic), and
the destructive `/api/prune` all close completely.

### Job routes are gated, including the ones that spend money

`lib/cronAuth.js` covered `/api/refresh`, `/api/embed` and `/api/prune`
from the start. It did **not** cover the v2 routes, which are the more
expensive half: `/api/v2/extract` and `/api/v2/extract-eval` spend
**Anthropic credits** per call, `/api/v2/backfill` and
`/api/v2/rematch?write=1` write through the service-role key. The repo
is public, so those urls are public. All four are gated now.

The gate is permissive until `CRON_SECRET` is set, so **setting that one
variable is what actually closes them** — on Vercel *and* as a GitHub
repository secret, or the workflows start 401ing. Verified open on
2026-09-03: `/api/prune?dry=1` answered 200 with no credential.

### An empty book is not a wide one

Both venues quote an untraded market as **best bid 0 / best ask 1** —
no orders, so the touch spans the whole probability range. Read
literally that is a two-sided market a hundred points wide, and the
card said exactly that: *"widest book 100.0pt"* next to a leg reading
*"no executable price"*. It also fed `bookMid`, which averaged 0 and 1
into a confident-looking **50%** and displayed it as the venue's price.

`realBook()` in `lib/fees.js` empties it. **Both edges are required**: a
one-sided book — a real bid with nothing offered, or an offer with no
bid — is genuinely quoted and stays, because "you can sell but not buy"
is a fact about the market rather than an absence of one. Kalshi's YES
and NO books are separate and each is tested on its own.

The complement is taken from the ALREADY-EMPTIED book, not from the
row: mirroring a raw 0/1 gives 0/1 back and the emptiness is lost.

**`complementBook` mirrored an ABSENT book into a `{bid: 1, ask: 1}`
quote**, because `Number(null)` is 0 and the finite check let it
through — a venue offering to sell at $1.00 that does not exist.
`bestArb` prices that out of any edge, so it hid inside the arb figure
and surfaced as a 100% mid on the card instead. Found by writing
`scripts/real-book.test.mjs`, not by reading the page.

### One card, N venues

A Kalshi market listed on both `polymarket.com` and `polymarket.us`
produces two rows in `pairs`, and the site used to render them as two
cards: the same fixture twice, a few cents apart, with nothing saying
they were the same claim. 66 sports pairs were 35 games. Since a US
account cannot trade `.com`, "which of these is mine?" was the first
question that layout raised and the last one it answered.

`/api/markets` now merges on `kalshi_id` and returns `legs[]`; the
response still calls them `pairs` but `pairCount` says how many stored
pairs it took.

- **Merged in the API, not the client**, for the same reason the
  implausible-spread guard is: the arb figures are computed there, and a
  client that recombined them would be a second place for that maths to
  live and a first place for it to drift.
- **Every leg keeps its own arb, cost and match score.** A single
  blended "best" number would quote an edge on `.com` to a reader who
  can only trade `.us`. The venues are separate exchanges, not mirrors.
- **The venue filter filters LEGS and drops cards left with none.**
  Filtering whole cards would hide a game the reader *can* trade just
  because its `.com` twin exists; leaving the other leg attached would
  quote them a price they cannot take.
- Every derived figure — spread, volume, age, arb badge, the stat row —
  reads the legs currently displayed, never all of them.
- The React key is the Kalshi id again. It was `pairId` precisely
  because one Kalshi market yielded two rows; merging removes the
  collision at its source.

### The 1000-row cap reached the front door

**`?category=all` returned `pairCount: 501` and `hidden.total: 499` —
exactly 1000** of the 1,418 rows in `pairs`. PostgREST caps an RPC at
1000 rows and `get_pairs` was never given a limit; every `.select()` in
this codebase carries one for that reason, and the RPC path was missed.

`get_pairs` orders by `similarity DESC`, so sports — an exact join, so
similarity 1.0 — filled the front and the rest was cut by score:
**politics came back 228 cards of 376, economics 8 of 29.**

**The symptom was on the home page, and it did not look like
truncation.** A Kalshi market listed on both Polymarket venues is TWO
rows, and the cut landed BETWEEN them, so the same card returned two
legs under `?category=politics` and a lone **global-only** leg under
`?category=all`. The front door was therefore featuring markets a US
account cannot trade while 38 US-tradable politics cards sat outside the
window — which reads as a product decision about jurisdictions and is
actually a row cap.

**The first diagnosis was wrong.** It looked like the home page's
three-card window being too narrow to contain a US-tradable card
(politics' first sits at index 4, crypto's at index 8). That is real and
worth fixing, but it is not why the legs were missing: they never
arrived.

**A CLIENT `.limit()` DOES NOT LIFT THIS, and trying it was the first
wrong fix.** `db-max-rows` is a server-side maximum in PostgREST: a
client may ask for fewer rows than it, never more. Raising the limit to
20,000 left the response at exactly 1000 — and the truncation check
written against that number could never fire, which is the same defect
as a counter that can only be non-zero.

Two fixes, and only the first is the bug:

- **`?category=all` FANS OUT**: one `get_pairs` call per tab, each
  comfortably under the cap (the largest, politics, is ~940 pairs),
  concatenated and deduped on `(kalshi_id, polymarket_id)`. That is why
  the per-category tabs were always correct and only the combined view
  was short, and it makes `all` the sum of the tabs by construction with
  no migration. A group returning EXACTLY the cap is reported by name —
  that is the day this needs real pagination, which in turn needs a
  deterministic `ORDER BY` in `get_pairs`, since its similarity sort has
  no tiebreaker and OFFSET paging over an unstable order skips rows.
- **US-tradable cards sort ahead of global-only ones BEFORE
  `perCategory` is applied**, so the home page's per-category window
  cannot exclude the only card its reader can act on. Ranking before the
  cap rather than widening the window and hoping.

A category with genuinely no US-tradable market still shows its global
card — crypto is 3 of 15 and can hit zero on a given read — but it now
**says so on the card** rather than leaving the reader to infer it from
a venue label.

### The front door leads with the category we can prove

Ranked by Kalshi contracts, the four home cards came out **politics,
economics, crypto, sports** — a presidential-nomination market trades
millions of contracts where a ball game trades thousands. True about the
venues, and a bad front door.

Politics is **70% of the catalogue** (289 of 410 cards, measured
2026-09-04) and the category matched by embeddings plus gates, where
wrong pairs are a known and recurring cost. Sports is matched by an
**exact join on the game identifier** and cannot pair the wrong
fixture. The strongest thing to be judged on was in the last slot.

The order of the four now follows the `CATEGORIES` map, so one place
decides it. Selection WITHIN a category is still most-traded, which is
what the caption claims.

### Sports is the home page; one header everywhere (2026-12-03)

Superseded the "two doors" home page the same day: on a phone the alpha
notice under the doors read as labelling the sports board, and the board
read as second to the prediction markets. Now:

- **`/` is Sports.** `proxy.js` (`homeTarget`) rewrites `/` to the board
  app (`/sports-app/index.html`) for anyone with a session cookie, or for
  everyone while the wall is off; a signed-out visitor with the wall on gets
  `/welcome` instead, at the same address. `/sports` redirects to `/`
  (`next.config.mjs`), so shared links still land.
- **`/welcome` shows the board BLURRED, and what is blurred is placeholder
  rows.** A blur is CSS: real rows under it would be in the network tab.
  The only live data is `/api/board-summary` (`summarizeBoard` in
  `lib/sportsBoard.js`: arbs, +EV prices, games, books, sports, scan age;
  no game, line, price or link), outside the wall and edge-cached.
  `scripts/board-summary.test.mjs` pins that it carries nothing else.
- **Prediction markets are `/markets`** (`pages/markets.js`, the old
  `pages/index.js`), walled like the board. Categories are
  `/markets?category=`.
- **One header, `components/SiteHeader.js`**: Sports | Prediction markets
  (Markets on a phone) | Pricing | Account, and a menu adding About, FAQ,
  Contact. No emoji anywhere in navigation. `AccountShell`, `LegalPage`
  and the markets page use it; the board app carries the same tabs,
  written in by `scripts/build-sports-app.mjs`. `SiteFooter` is the shared
  disclaimer and links.
- **`/about`, `/faq`, `/contact`** are drafts. The FAQ reads its prices from
  `lib/billing/plans.js` and the free caps from `lib/entitlements.js`, so it
  cannot quote a number the site does not charge or show.

### The free bonus bet calculator (`/bonus-bet-calculator`, 2026-12-14)

The promo converter's front door for people who are not arbers: anyone
with a sportsbook app gets bonus bets, no-sweats and boosts, most do not
know they are worth cash, and they expire in about a week. The page is
PUBLIC (outside the wall, in the sitemap, linked from the menu and footer)
and is MATHS ONLY: it runs `lib/promoMath.js`, the board's own `promoMath`
formula (bonus, no-sweat, boost, cash), on odds the reader types, and shows
no line, price, game or hedge from the scanner. The free page and the Pro
converter must never disagree about what a bonus bet is worth, so the
formula lives once; `scripts/promo-math.test.mjs` pins it by hand.
Measured on the board's Dec 10 scan (1,108 promo lines with a hedge): a
bonus bet keeps a median 38% under +100, 57% at +100..+199, 68% at
+200..+299, 72% at +300..+499, 63% at +500+; 23% of lines kept 70%+. It
sells the converter at the end (day pass for a sign-up bonus, Pro for
weekly promos), under the wording rules: "converted correctly, you profit
whichever side wins", never "risk-free". FAQPage structured data from the
same Q&A the page renders.

**X ads land here: no way to place a bet, and no sportsbook links.** X
approved the account for "Gambling Content - Aggregators & Affiliates" in
the US on 2026-12-21 (case POLICY-33263): ads only to the 24 states on the
form and ages 21+. The owner read the policy on 2026-12-22: "Ads must not
directly link to gambling operator sites", and "There cannot be any ability
to place a bet in either the ad text or on the landing page". So a
sportsbook link on a landing page is NOT banned, but one that opens a bet
slip could be read as placing a bet. **Never add a bet-slip link to this
page, `/promos`, or `/convert/<book>` without telling marketing.**
- This page is held to more than X asks: no off-site link at all, checked by
  `scripts/ad-landing.test.mjs` over the page and every component it
  renders. Run it after changing the page, the header, or the footer.
- `/promos` and `/convert/<book>` show each book's own offer link, passed
  through from the scanner's `offers`. On 2026-12-22 all 7 were Bally Bet
  event pages (`play.ballybet.com/sports#event/<id>`) with no bet in the
  URL. Nothing on our side checks that, so look at the links before an ad
  lands on either page.

**The Pro pitch on these pages is `components/PromoPitch.js` (2026-12-22)**:
"One bonus bet can pay for a month of Pro", every dollar computed from
`lib/billing/plans.js` and `lib/promoMath.js`, plus `ResultNudge` under the
calculator's result, which says what the READER's own result covers (a month,
a day pass, or nothing). `scripts/promo-pitch.test.mjs` fails if the low end
of a $100 bonus bet stops covering Pro. The arb version of "pays for itself
in a day" is not used: Dec 13-21, the first ten arbs of a morning at $500
each made a median $41, cleared $39 on 4 of 8 days, with ~$5,000 in play.
Never "every line you can place a promo on": promo.json is a selection.
Every page says "profit" for what the reader keeps, not "cash" (owner,
2026-12-22); "cash" is only the money the hedge needs, or a withdrawal.

**`/promos` and `/convert/<book>` (2026-12-14)** are the public pages
around it: the books' own public offers ("Running now", from promo.json's
`offers`) and one guide per bettable sportsbook (`BOOK_SLUGS` in
`lib/promoPublic.js`, static paths), each with the calculator, that book's
offers and the converter pitch. They read `/api/promo-offers` (public,
cached 300s, allowed in robots.txt): offers plus COUNTS of converter lines
by book and the best bonus-bet conversion at each (`converterByBook`,
promoSummary's rule); `scripts/promo-public.test.mjs` pins that no game,
line, price or hedge link leaves. No book-specific offer amounts are
written into the guides: offers come from the feed and change weekly. The
pages say MarketSlap is paid by no sportsbook (no affiliate links: most
states license sportsbook affiliates).

**Server-rendered and book-specific (2026-12-23, marketing's ask).** The
guides were one text with the name swapped, filled in by the browser.
- `/promos`, `/convert` (the hub), `/convert/<book>`, and `/bonus-bet-value`
  are ISR pages (`lib/promoServer.js`, rebuilt at most every 15 minutes, one
  promo.json read shared), then refreshed in the browser from
  `/api/promo-offers`. A failed rebuild THROWS so the last good page stays; a
  failed read at build time builds the page empty and retries in a minute.
  Times are spelled out in Eastern, never "2 min ago".
- `/bonus-bet-value` is the scanner's `bonusValue` as a table (`bonusTable`):
  anything under the minimum is left out, never zero.
- **Text that is the same at every book lives once**, on `/convert` or the
  calculator, and guides carry `<PromoPitch short />`. Guides shared every
  five-word phrase before, 65% to 73% after (the calculator, links, and
  disclaimer are the rest). Do not add shared paragraphs to `[book].js`.
- **Each book's expiry and minimum odds are in `lib/bookTerms.js`**, from the
  book's OWN terms, named and dated (`CHECKED`), never a review site: they
  disagreed on most. A source is LINKED only when it is on that book's own
  site; terms republished elsewhere (DraftKings' on foxsports.com, Caesars'
  on massgaming.com) are named as text, or the footer's statement on
  outbound links is untrue. Two kinds of minimum are kept apart: on the bonus bet
  itself (only BetRivers' was found: longer than -200) and on the cash bet that
  earns it. BetRivers' last 30 days, the rest 7. bet365 refuses automated
  reads, so its lines are from search results and need a check by hand.
- **DraftKings' terms name "betting both sides of a game or matchup to complete
  play-through or promotion requirements"** as abuse it may withhold rewards
  for. Its guide quotes that; do not remove it.
- "Convert it" shows only on an offer with `convert`: a fixed boost has none.
- `housedge.vercel.app` pages 308 to marketslap.com (`next.config.mjs`);
  `/api/` there does not. The `www` redirect is a Vercel domain setting.
- `scripts/promo-pages.test.mjs`.

### Visitor counts (2026-12-24)

Vercel Web Analytics, `lib/analytics.js`. **Enabling it is a dashboard click
(Analytics, Enable), and the script is a 404 until the next deployment after
that.** Page visits from every page drawn by `_app.js`; the signed-in board is
a static file and is NOT counted, so "/" means the signed-out landing.
- **`beforeSend` drops every query value but `utm_` tags**, and never sends
  `/auth/` pages: our addresses carry a sign-in token, a Stripe session id,
  and `next`. A new page with something private in its PATH needs a rule here.
- **Two events, no properties**: "Signed up" (from `/auth/done`, which only a
  NEW account passes through) and "First payment" (from `/account` when
  `/api/billing/confirm` says `firstPayment`: live, over $0, no earlier
  payment; the $1 trial and the day pass count). Ad blockers hide some, and a
  buyer who never returns from Stripe is missed: `profiles` and `payments`
  are the exact counts.
- **Never use `@vercel/analytics/server`**: it forwards the visitor's cookies,
  session tokens included, and the request URL.
- Filtering by `utm_` tag needs Web Analytics Plus ($10 a month); referring
  sites do not. The privacy page has its own date, `LEGAL.privacyEffective`.
- `scripts/analytics.test.mjs`.

### Search engines and AI search (2026-12-09)

- **What crawlers can read is the signed-out site**: `/` (the landing,
  `/welcome` rewritten there), Pricing, FAQ, About, Responsible gambling,
  Contact, Terms and Privacy, and the promo pages (calculator, `/bonus-bet-value`,
  `/promos`, `/convert` and its guides). `public/sitemap.xml` lists exactly those; add a
  page there when one becomes public. The board, markets and fees are walled.
- **`public/robots.txt`** lets every crawler in (search and AI search alike)
  except `/api/`, `/account` and `/auth/`, with `/api/board-summary` allowed
  because the landing page renders its live counts from it.
- **One address per page**: `_app.js` writes `<link rel="canonical">` and
  `og:url` from the path, and `/welcome` names `/` as its own.
- **Titles and descriptions per page**: `LegalPage` and `AccountShell` take
  `metaTitle`, `description` and `head`; Pricing is indexed (`index`).
- **Structured data** (`components/JsonLd.js`): Organization, WebSite and
  WebApplication on the landing, WebApplication with offers on Pricing
  (prices read from `lib/billing/plans.js`), FAQPage on the FAQ (from the
  same `qa()` the page renders).
- No llms.txt: Google's May 2026 guide says AI search needs no special files.
- **The share card is drawn, never hand-made** (2026-12-14): `scripts/make-og.mjs`
  renders `OG_IMAGE` from `lib/coverage.js` (HEADLINE, SCAN_LINE, the venue
  names), and `_app.js` reads the same constant for og:image. Twice a
  one-off PNG went stale: the first kept the old hero line, the second kept
  "Every sports arb" (banned wording) and "every 5 minutes" for a week after
  both changed. On any change, give `OG_IMAGE` a NEW file name and rerun the
  script: iMessage, X and Slack cache a preview by image URL, so an
  overwritten file keeps showing the old card. The old files stay in
  `public/` so already-sent previews keep an image.

### Google Ads certification (prepared 2026-12-14, not yet filed)

[`docs/google-ads-certification.md`](docs/google-ads-certification.md) is
the application, answer by answer, from Google's own pages read that day.
The facts that shape it:
- **Applications are in the Google Ads account only** (Admin, Policy,
  Account, "Apply for certification") since 2026-11-19; one per country;
  category "online gambling-promoting content" (aggregator).
- **Eleven states, from Google's own "Aggregator allowances" column** (sports
  betting, read 2026-12-24): AZ, CO, LA, MD, MA, MI, NJ, PA, TN, VA, WV. An
  operator's list is longer; do not use it. Then leave out of an ad's
  targeting any state where a book its landing page links to is not licensed:
  `/promos` linked only Bally Bet that day, which is not in LA, MI, PA, or WV.
- **A gambling landing page is not a way round the rules**: Google's policy
  covers information and comparison sites by name, judges the whole
  destination and the business, and treats a page built to look clean to
  reviewers as circumvention (suspension, not a declined ad).
- **Google's Prediction Markets policy bars us from advertising the
  prediction-market half**: only CFTC DCMs and NFA brokers may advertise
  prediction markets, and informational sites with "trading signals, tips
  or speculative trading information" are named as prohibited. So ads sell
  only the sportsbook-promo pages (calculator, /promos, the guides), and
  the mixed domain is the application's known risk; the fallback is a
  separate domain for the promo product.
- **The footer now carries the outbound-links statement** Google wants from
  an aggregator (`LINKS_STATEMENT` in `lib/legal.js`, on `SiteFooter`, the
  fees page, and the board app's footer), written as what is true:
  state-licensed sportsbooks, CFTC-designated exchanges (all four are on the
  CFTC's list; Novig is Ludlow Exchange, LLC), paid by none. Google suspends
  accounts for a false declaration, so:
  - **Never link to polymarket.com** (since 2026-12-24). It is named and
    priced as plain text; Polymarket US is linked. Every link read from
    storage or a feed goes through `venueLink` (`lib/titles.js`): cards,
    search, movers, the board, and `/api/v2/markets`, which is not walled.
  - **No other outside link without checking it against the statement.** The
    only exception is ncpgambling.org, the help Google asks for.
    `scripts/outbound-links.test.mjs` fails on any new host, on a page with no
    footer statement, and on a stored polymarket.com link getting through.
  - `/markets` drew its footer inside the category view, so its overview and
    search had none (no 21+, no helpline) until 2026-12-24.
- Never claim
  per-state authorization for the reader's location: the board links every
  venue whatever state is picked, and exchange sports contracts are
  contested in some states. The privacy page names MarketSlap LLC as the
  data controller.

### Public wording: what the board covers (2026-12-09)

**"Every 2 minutes"**, never "about every 2 minutes" (owner, 2026-12-18:
"about" reads as sloppy), though heavy slates stretch a scan to ~2.5
minutes. **A +EV bet's "EV +$Y" is an
average over many bets like it**, never "locked in"; only an arb's profit
is locked in.

**"Pregame" is not public wording (owner, 2026-12-15).** A pitch says
"limit-friendly" (pricing's "Every limit-friendly arb the board finds",
the headline, bios); a statement of coverage says "games before they
start" or "no live betting", so the reader still learns live arbs are not
on the board (FAQ, the landing's coverage line). The promo converter
"turns sportsbooks' promotions into profit" (was "into cash"), next to
"converted correctly" where there is room; what the reader keeps is
"profit" in figures too since 2026-12-22 ("60% to 75% of its face value in
profit"), "cash" is only the hedge money, and Google and Meta ad text keeps "cash"
(X ads say "profit"; owner, 2026-12-22). The board app's own copy follows both since board v63 (2026-12-18): its Promos hint says "into profit" and
"pregame" appears nowhere on it. `lib/coverage.js` has the rules.

**Never "every sports arb".** The board sees 9 US sportsbooks and 4
exchanges, pregame, every 3 minutes, so arbs on other books, live, or
between scans are not on it. Say "sports arbs and +EV prices across
<COVERAGE>" or "every arb and +EV price the board finds". **No venue
counts in public copy** (owner, 2026-12-09): `COVERAGE` is "sportsbooks and
prediction markets", and the headline is the value proposition in one
line: **"Limit-friendly arbs and +EV betting, at a fraction of the price."**
(`HEADLINE`, and `TITLE` for titles and the share card). "Odds that slap"
was tried and dropped; "low risk arbs" was rejected, because readers hear
money risk, which an arb still carries, and regulators police it like
"risk-free". The landing has NO slogan for now (owner, 2026-12-10): it
states the value plainly (`SUMMARY`) and lists five points in priority
order: lower limit risk, a fraction of the price, prediction markets built
in, simple to use, honest about results.
**The three value points** (owner, 2026-12-10), each with the line it must
not cross, are written in `lib/coverage.js`: pregame arbs carry LOWER limit
risk than live ones (never "no limits"); +EV comes with quality flags (never "high-quality", never a past-results
figure: owner, 2026-12-21); after fees, at the Pro price (never "from"), "most arb tools
charge $80 a month or more" (no competitor named; re-check before ads).
**The promo converter's line** (owner, 2026-12-12): a promo "converted correctly" profits "whichever side wins"; keep "correctly" in it, and still never "risk-free" or "guaranteed".
**Oxford comma** in every list of three or more (owner, 2026-12-11): "A, B, and C", on the site, in bios and posts; `list()` in `lib/coverage.js` does it for the venue lists. The board app's own copy is inplay-lab's.
The venue lists live once, in `lib/coverage.js`; landing, pricing, sign-up,
FAQ, share card and structured data read them. Pricing said "17
sportsbooks and exchanges" until then; the bettable count is 13 (the
fair-price-only books are never offered).

### The account wall (`proxy.js`, 2026-12-02)

**With `ACCOUNTS_MODE=on`, nothing is readable without an account**, free
things included (decided by the owner; it supersedes the reasoning in the
next section). `proxy.js` (Next 16's middleware) runs before pages, APIs
and the CDN cache and only checks that a session cookie is PRESENT; what a
plan unlocks is still verified by the routes. It walls an explicit list
(`/sports-app/*`, `/markets`, `/fees`, `/api/markets`, `/api/movers`,
`/api/search`, `/api/sports-board`; `/` is decided by `homeTarget`), so job routes and crons are never
walled by accident. Pages go to `/signup?next=…&ref=…` (the affiliate code
survives), APIs answer 401. Pricing, Terms, Privacy, sign-up and account
stay open. Off in `off`/`preview`; `REQUIRE_ACCOUNT=0` turns it off in `on`.
The cost is the share card and indexing; `/signup` now says what free and
Pro include, since it is the front door for anyone new.

### An alpha notice, instead of a password

**Removed 2026-12-03.** It sat under the two doors and on a phone read as
labelling the sports board alpha. The footer keeps the not-live-book line.

Gating the site was the alternative and it is worse on every axis: it
costs the share card, indexing, and anyone we send to the domain —
Vercel wants Enterprise or a **$150/mo** Pro add-on for it, and the
Cloudflare Access route needs the orange cloud we deliberately turned
off. None of that touches the actual risk, which is a reader ACTING on
a pair the matcher got wrong. Arguably a gate makes it worse: an invite
list is people who will trade.

So the page says what it is, next to the prices. Muted and small — a
warning that shouts on every visit stops being read by the third one.

### The stat row leads with the price gap, not the arb count

Measured across all four tabs: **sports is 160 cards and ZERO arbs** —
and sports is the front door, the category chosen precisely because an
exact join cannot pair the wrong fixture. So the row's first number
greeted most visitors with **"Arb signals 0"**, on the tab we most want
judged. Across the whole site, 575 cards produce **9 US-tradable arb
legs**.

The gap is the thing that is always there — median **5.0pt** on sports,
3.8 econ, 3.1 crypto, 2.4 politics — and it answers the question a
reader actually arrives with: *I am about to bet this, where should I
do it.* Being 5 points cheaper on the right venue is real money on every
card; arbitrage is real money on nine of them.

- **Median, not mean.** The distribution has a long right tail, so an
  average reports a gap most cards do not have.
- **The arb count is coloured only when it is non-zero.** An accent on a
  zero draws the eye to the absence.
- The arb machinery is unchanged — it stops being the promise, not the
  product.

### The card says which sport it is

The sports tab mixes leagues in one grid, and "New York Y vs San Diego"
does not say whether that is baseball or football. Team names are the
only clue and they are ambiguous exactly where the cities overlap.
`LEAGUE_LABEL[market.category]` renders as a badge on sports cards
only, because the other tabs hold one kind of thing and the label would
be noise.

### Search is on every view, including the front door

The box lived inside the category branch, so the home page — the first
thing anyone sees — had no way to ask about a specific market. The
catalogue is **~86,000 markets against the ~960 that are paired**, so
the grid could only ever answer "what did we find" while the question a
reader arrives with is "what about this one".

- **`SearchBox` is one component rendered in three places** (home hero,
  above the category tabs, above the results). Duplicating the markup
  would be three places for the placeholder, the clear button and the
  Escape key to drift apart.
- **Order differs by view, deliberately.** On the home page the box sits
  UNDER the hero: a control before any context asks the reader to act
  before they know what the site is. On a category tab it leads, because
  they already know.
- **It must render in search mode too**, or typing makes the thing you
  are typing into disappear — the box only existed inside the branches
  that searching replaces.
- Searching replaces the whole view rather than appearing under it.
  Leaving the home cards below the results answers a question nobody
  asked, underneath the answer to the one they did.

### The home page shows cards, not a description of cards

The front door read as a hero paragraph, four category tiles and a list
of twelve titles. It told a new reader what the site was and gave them
no reason to care: a price-comparison product that compared no prices
above the fold.

It now leads with **four real `MarketCard`s, one per category**, taken
from `?category=all&perCategory=3` — which the API already ranks by
Kalshi contracts, so the first of each tab is that tab's most-traded
market and the split is a single pass over the response.

- **The tiles are the FALLBACK, not the front door.** Each card header
  carries the category, its `byCategory` count and the way into that
  tab, so a tile row above them says the same four things twice and
  pushes the product below the fold. They render only when there are no
  cards — a cold cache or a failed read still needs a way into every
  tab.
- **The home cards show the venue you can trade, and SELECTION MOVES
  WITH THE FILTER.** Every category tab defaults to `venue = "us"` and
  the front door did not, so the same market rendered three bars here
  and two there — `POLY US 16%` above `POLY GLOBAL 14%`, with the
  untradable row reading as a third opinion. Filtering alone is not
  enough: crypto's most-traded market is on polymarket.com and **not**
  on polymarket.us, so dropping its only Polymarket leg leaves a
  price-*comparison* card with one price. The featured card is
  therefore the most-traded one in each category **that has a US leg**,
  falling back to the plain top card if a category has none — its
  global leg beats an empty slot, and that leg already says "can't
  trade from the US" on its own line.
- **No venue toggle here.** Each card header carries `See all N →` into
  the tab, where the full US / Global / Both control lives with real
  counts. A venue filter over four cards is a control whose effect the
  reader cannot yet see the point of.
- **The list below shows what the cards do not.** `featured` takes the
  first of each category and `rest` takes the remainder, so nothing
  appears twice and the list keeps its own job, which is breadth.
- **`onPin` is optional on `MarketCard`.** Pinning answers "keep this
  in view while I scroll past four hundred others", which the home
  page's four cards do not raise; rendering the control there would
  offer a button whose effect is invisible on the page you are on. The
  age label takes over the auto margin that the pin button carried.
- **`showTrending` is off here.** `market.trending` is a volume FLOOR
  (`> 5000`), not a trend, so on a page that selects the top-volume
  market in each category it is true on every card by construction. A
  badge that is always lit says nothing and costs a glance. That the
  flag is misnamed everywhere is a separate, open problem.
- The "Also trading" rows put the category ABOVE the title rather than
  in a column beside it: a 74px label column plus a volume column left
  a 375px screen about 120px for the title, which wrapped to four lines
  and made the secondary list taller than the cards above it.

### Mobile

**There was no viewport meta tag in the app at all**, so a phone laid
the page out at ~980px and scaled the result down: every card "fit" and
every word was unreadable. It lives in `_app.js`; Next rejects a
viewport tag in `_document` and warns.

The grid needs no media query. `minmax(380px, 1fr)` forces a track
wider than a 375px screen; `minmax(min(380px, 100%), 1fr)` clamps it to
the container, so one declaration gives two columns on a laptop and one
on a phone. Gutters are `clamp(12px, 4vw, 24px)`.

Verified in Chromium at 375x812 and 1280x900 against captured
production data: `scrollWidth === clientWidth` at both.

### What the card must admit

The arb number is only as good as what the reader knows about it, so
every uncertainty in the calculation has a surface in the UI. This is
not decoration — each one exists because its absence misled someone.

- **Price age** (`0010`, `priceAgeSeconds`). The header used to read
  "Updated 3:42 PM" off the **browser's fetch clock**, which is not a
  fact about the prices on screen: `refresh-prices.yml` asks GitHub for
  every 15 minutes and gets 45 minutes to 3.5 hours, so a book read at
  noon rendered as current. A pair reports the **staler** of its two
  legs — it is only as current as its worse side — the header reports
  the stalest leg on the tab, and both go amber past two hours, which
  is long enough that a run was actually missed rather than merely
  late. Cards carry their own age next to the arb badge: a flagged edge
  on a three-hour-old book is the one combination that costs money, and
  it looked exactly like a fresh one.
- **`depthKnown: false`** and the `≤` prefix — Polymarket publishes no
  size, so `maxContracts` is an upper bound set by the Kalshi leg.
- **`arb: null`** renders as "no executable price", never as zero edge.
- **`hidden`** — pairs stored but not shown (long shots outside
  0.05–0.95, settled fixtures, missing price). Economics is 6 pairs out
  of 2,208 Kalshi markets and that is the product working, but "we
  found almost nothing" and "we found things and hid them" look
  identical from outside. It was counted all along and reported only
  behind `?debug=1`, where no reader would see it.
- The legend says prices come from a scheduled read, not that the page
  "auto-refreshes every 60s" — true of the page, not of the numbers.
- **Volume is three different quantities and is never summed.** Kalshi
  reports CONTRACTS (`volume_fp`), polymarket.com reports US DOLLARS
  (`volumeNum`), and polymarket.us carries no volume on the MARKET object
  — but its `/v1/markets/<slug>/bbo` does: `sharesTraded` (all-time) and
  `openInterest`, cached 30s (checked 2026-10-12; no 24h figure, so a
  recent rate needs our own snapshots). The site has not read it yet, so
  the card still shows .us volume as null. Adding them produced a "Total volume" that reconciled with
  neither exchange. Kalshi's is also the TOTAL, not `volume_24h_fp`:
  across KXFED's 98 markets the 24h figure sums to 72k against the
  total's 4.29M, so every market read about sixty times too small.
  polymarket.us volume is `null`, not `0` — a fabricated zero read as
  "nobody has traded this", which is a claim about the market rather
  than about our data.
- **"No trades yet"** replaces `Vol $0`, and only where the venue
  actually reports zero. A cost figure on a market nobody
  has traded is not a quote anyone can take, and `$0` beside "104.9¢ to
  own both sides" reads as a number rather than a warning. Six of
  eighteen economics cards are in that state.

And what it must NOT repeat. `cleanTitle()` in `markets.js` strips
Kalshi's raw markdown (`**real GDP**` reached the card verbatim) and
drops a trailing side label only when the question already states that
exact value with its unit. The rule is deliberately narrow because the
failure modes are asymmetric: a label left on is noise, a label wrongly
removed loses which side the price belongs to — a looser first version
turned "Miami vs Washington (Aug 29) — Miami" into a card that no longer
said which team was at 51%. For the same reason the match score and the
Polymarket title now render only when similarity < 1: on a sports pair,
which joins on the game identifier, they were "100% match" and a
paragraph restating the card title, on every card.

`supabase/migrations/0004` adds `bid`/`ask`/`no_bid`/`no_ask`,
`bid_size`/`ask_size`, `fee_multiplier`/`fee_schedule`, and rebuilds
`get_pairs`. **`no_bid`/`no_ask` are Kalshi-only on purpose**: a Kalshi
binary has a genuinely separate NO book (not `1 - yes`), while
Polymarket's is a derived complement.

Because the migration is run by hand, a deploy can land before it does.
Both write paths detect the missing columns, retry without them, and
return a warning naming the migration — a price refresh degrades instead
of failing outright.

## Current match reality (as of last verification)

Every pair below was read and confirmed by hand; the counts are small on
purpose. A wrong pair renders a fake arbitrage, so precision beats recall.

| Category | Cards | Stored pairs | US-tradable cards | Floor |
|---|---|---|---|---|
| sports (ncaaf) | 148 | 219 | 0 | exact join, by NAME |
| sports (mlb) | 44 | 69 | 38 | exact join |
| sports (nfl) | 25 | 37 | 25 | exact join |
| economics | 24 | 34 | 20 | 0.81 |
| crypto | 15 | 27 | 3 | 0.88 |
| politics | 373 | 881 | 31 | 0.86 |

All five rows read from `/api/markets` on 2026-09-01, not carried over
from an earlier revision. **Only "Stored pairs" is stable.** "Cards" and
"US-tradable" are functions of LIVE PRICES — a pair whose quote drifts
outside 0.05-0.95 stops rendering and comes back later — so they move
between reads without anything being wrong. Politics went 51 -> 31
US-tradable in a day on price movement alone. Treat a change in those
two columns as weather; treat a change in "Stored pairs" as the
matcher having run.

"Cards" is what the site renders — one per Kalshi market, with a leg per
Polymarket venue. "US-tradable" counts cards carrying a `polymarket_us`
leg, which is what a US account can actually act on and what the venue
filter defaults to.

"Shown" is lower than "stored" because `markets.js` drops prices outside
0.05–0.95, and the extra politics pairs are long shots (the seven-person
Venezuela set, pardon markets) trading under a nickel.

**Politics went from 4 pairs to 905, and the gates are why.** Kalshi's
Elections category is 12,331 embedded rows against Polymarket's 11,367,
and the first run off Vercel accepted 1,234 pairs of which roughly 84%
were wrong. Four audit rounds took it to 905 with two known-wrong. What
the rounds cost is recorded in `scripts/gate-cases.test.mjs` — 48
rejections against 43 pairs verified by hand — and every gate there
exists because a real run produced a real wrong pair.

**Read the whole accepted list before publishing, never the log tail.**
`scripts/match-category.mjs --out=` writes every pair as TSV and the
workflow uploads it; the log prints 40 and `acceptedPairs` caps at 100.
A thousand pairs is only auditable collapsed into templated families —
a systematically wrong family is one entry with 419 members, and
invisible spread across 419 rows.

**84 politics legs price as profitable, and that is not 84 findings.**
80 of them are polymarket.com only, which a US account cannot trade,
and of the 5 that are US-tradable NONE has ten contracts behind it. The
largest edge on the tab is a quarter of a cent. The count looks alarming
and the substance is thin, which is exactly what "an edge without a size
is not a finding" means at scale.

Economics: **6 verified-correct pairs** out of 2,208 Kalshi econ markets
— five annual/quarterly real-GDP thresholds and the negative-growth
market. Each was read by hand against Kalshi's `rules_primary`, not its
title.

It was 1 pair out of 163 until `KALSHI_CATEGORIES` gained `econ` and
started fetching the whole Economics category instead of four hardcoded
series. **"No overlap" was a claim about a truncated input, and it was
wrong** — the same mistake as the `.us` listing sweep. Before concluding
a venue does not list something, check what the fetch actually asked
for.

Widening it produced 26 pairs, of which roughly 6 were right, and
getting from there to 6 correct took three audit rounds. The gates that
came out of it: direction on counted changes, calendar coordinates
excluded from `hasUnparsedValue`, bare `X% to Y%` spans, number-first
bucket labels (`6.1% or Above`), spelled-out thresholds (`hit zero`,
`negative growth`), nominal-vs-real GDP, and econ metric sets.

**An audit is only valid against the run it was read from.** Matching is
globally greedy, so rejecting one candidate re-opens its counterparty to
everything ranked below it. Round 3's wrong pair did not exist in round
2's output — it appeared *because* the nominal-GDP pair was fixed. Re-run
`matchonly&dry=1` and re-read after every gate change.

Econ's floor moved 0.78 -> **0.83**. Every verified-correct pair scores
0.835 or better, and three audit rounds found nothing but wrong pairs
below 0.83 — each one a claim shape no gate yet read. It is defence in
depth behind the gates, **not** a substitute: the worst pairs found here
scored 0.924 (nominal vs real GDP) and 0.869 (zero rates vs any cut),
well above any floor worth setting.

Kalshi lists ~9 GDP threshold buckets per quarter where Polymarket lists
one, and Polymarket's "interest rates" tag (131) is mostly ECB/Bank of
England — both correctly filtered.

Crypto's floor is 0.88. It sat at 0.90 only because the "positive
return" family had no gate; with `strikePresenceCompatible` and
`rankingCompatible` rejecting that family on claim shape rather than on
score, the floor moved to what real matches need — the genuine
Kalshi/Polymarket US overlap ("above $199,999.99" vs "above $200,000 in
2026") scores **0.890** and was missing the cut by a hundredth.

The historical reason it could not be 0.94: Kalshi phrases every
strike as "<COIN> trimmed mean be above $X" against Polymarket's "Will
<Coin> reach $X" — real matches land at 0.91–0.93, and 0.94 admitted
nothing at all. The strike and deadline gates do the rejecting instead
of the score. **0.90 is a gate limit, not a tuning preference**: below
it, Kalshi's "Which of these cryptocurrencies will have a positive
return in 2026?" family starts pairing with unrelated strike markets
("Will Chainlink reach $26?", "Solana all time high?") and nothing
currently catches it. Handling that claim type is what would let the
floor come down to ~0.88, which is worth about 5 more correct pairs.

## v2 schema (live, running alongside v1)

The v1 model can't express a third venue or a multi-outcome market (see `docs/architecture-v2.md` for the full argument). The v2 schema is **built and backfilled**, running in parallel — v1 still serves the live site.

- **Migrations now live in `supabase/migrations/`.** Run them in the Supabase SQL editor; both are idempotent.
- **The dashboard SQL editor times out at ~60 SECONDS, and it cannot be
  raised from the dashboard.** The failure surfaces as
  `Error: Failed to fetch (api.supabase.com)` with `0 rows` — which
  looks like a broken statement and is a broken *request*. The statement
  is cancelled when the connection drops, so nothing half-applies.
  Anything long — `VACUUM FULL`, a big backfill, an index build over a
  large table — has to run over a **direct connection** instead
  (Project Settings -> Database -> **Session pooler**, port 5432; the
  transaction pooler on 6543 does not support session-level settings):

  ```
  psql "<session-pooler-url>" -c "set statement_timeout = 0;" \
                              -c "vacuum (full, analyze) markets;"
  ```

  Do not hand a `VACUUM FULL` to the SQL editor and expect it to run;
  at 776MB it never had 60 seconds' hope.
- **Always hand over a LINK, never just a migration number.** Anything
  the user has to run by hand — a migration, a diagnostic query, a
  one-off statement — is delivered as
  `https://github.com/albatrossbird/housedge/blob/main/supabase/migrations/<file>`,
  because the SQL editor is a different window from the repo and
  "run 0014" makes them go looking for it. Paste the SQL inline only
  when asked, or when there is no file to point at.
  - `0001_v2_schema.sql` — `events` → `outcomes` → `listings` → `quotes`, plus `latest_quotes` and `v2_market_view`.
  - `0002_v2_rls.sql` — RLS on v2 tables only (v1's posture is untouched so the live path can't break).
- **Writes to v2 tables need `SUPABASE_SERVICE_ROLE_KEY`** (set in Vercel). It bypasses RLS; anon is SELECT-only. Server-side API routes only — never a `NEXT_PUBLIC_*` var. `lib/v2/db.js` falls back to anon and reports `credentialInUse()` so a missing key fails loudly.
  - Vercel only exposes an env var to deployments built *after* it's added. Adding the key without redeploying reads as `credential: "anon"`.
- **Routes**: `/api/v2/health` (credential + live RLS probe + row counts), `/api/v2/backfill` (`?dry=1`, `?category=`), `/api/v2/markets` (read path).
- **Current state**: 67 events, 134 outcomes, 2566 listings (268 matched / 2298 unmatched), 2566 quotes. Re-running backfill is a no-op.

Key v2 design points:
- `listings` are unique on `(venue_id, venue_market_id, side)`. One Kalshi binary ticker is tradable from both sides and its no-side has its own bid/ask — **not** `1 − yes` — so each side needs its own quote stream.
- `listings.outcome_id` is nullable by design; unmatched is a valid state and those rows are the review-queue backlog.
- `quotes` is append-only and **write-on-change** (`lib/v2/quotes.js`), with a 6h heartbeat. Unconditional 5-min polling would be ~170k rows/day and fill the 500MB free tier in ~a month recording duplicates. It's also the only table that cannot be backfilled.
- `lib/v2/claims.js` holds the claim extractors, imported by both `embed.js` and the v2 layer — v2 persists these as columns, so a divergent copy would write wrong data rather than just misreport it.

### LLM claim extraction (evaluated, not yet wired in)

`lib/v2/extract.js` extracts structured resolution claims via the Claude API, as the eventual replacement for the regex gate. Model choice was decided by measurement — see `docs/extraction-model-eval.md`.

- **Use `claude-haiku-4-5`.** It matched Sonnet 5 and Opus 5 on every measured axis (16/16 labeled decisions, zero regressions vs regex) at ~1/6 the cost and half the latency. ~$0.51 per 1k markets; the full 1,283-title backfill is ~$0.66.
- Coverage roughly doubles vs regex (extracts a claim on ~50 of 100 markets where regex returns nothing) with zero cases where regex saw something the LLM missed.
- **The eval saturated** — all three models scored 100%, so it cannot discriminate on accuracy. Add harder cases before trusting any of them on a new venue's phrasing.
- Nullable enums in the JSON schema must use `anyOf: [{type,enum},{type:"null"}]`. A `type: ["string","null"]` union alongside `enum` is rejected with a 400.
- Run one model per `/api/v2/extract-eval` request; three models x 100 markets exceeds the Vercel function timeout.
- Requires `ANTHROPIC_API_KEY` in Vercel env (and a redeploy, same as the service-role key).

**v2 is fee-aware too, as of migration 0006.** Its quotes were backfilled from v1 before v1 stored books, so they carried `mid` only and the arb calc fell back to it. `0006` adds `bid_size`/`ask_size` to `quotes` and `fee_multiplier`/`fee_schedule` to `listings`, the backfill seeds real books (deriving Polymarket's no-side as the complement rather than storing it twice), and `computeArb` prices every leg through `lib/fees.js`. Both `/api/markets` and `/api/v2/markets` now report `feesIncluded: true`.

v2's calc is the generalisation v1 cannot express: it sums N outcomes across any number of venues, picking the cheapest venue per outcome, and caps the set at its thinnest leg. **`0006` drops and recreates both views** — `latest_quotes` and `v2_market_view` — because `CREATE OR REPLACE VIEW` can only append columns and these insert them mid-list. Drop the dependent view first.

## v1 database (Supabase, schema still dashboard-only)

The v1 `markets`/`pairs` schema and the `get_pairs` RPC live only in the Supabase dashboard — that SQL is not checked in. Changes must be made there directly.

- **`markets`** — one row per market side. `id` (text PK — Kalshi IDs start with `KX`, Polymarket IDs are numeric strings), `platform`, `title`, `embedding` (JSON, null for sports), `yes_price`, `no_price`, `volume`, `sport_tag`, `event_ticker`, `side_label`, `slug`, `outcomes`, `outcome_prices`, `updated_at`. `platform` is NOT NULL — this matters, see pitfalls.
- **`pairs`** — `id` (serial), `kalshi_id`, `polymarket_id`, `similarity`, `created_at`. UNIQUE on `(kalshi_id, polymarket_id)`.

```sql
CREATE OR REPLACE FUNCTION get_pairs(sport_tags text[])
RETURNS TABLE (
  kalshi_id text, polymarket_id text, similarity float,
  k_title text, k_yes_price float, k_no_price float, k_volume float,
  k_sport_tag text, k_event_ticker text, k_side_label text, k_close_time text,
  p_title text, p_yes_price float, p_no_price float, p_volume float,
  p_slug text, p_side_label text, p_outcomes text, p_outcome_prices text
) AS $$
  SELECT p.kalshi_id, p.polymarket_id, p.similarity,
    k.title, k.yes_price, k.no_price, k.volume, k.sport_tag, k.event_ticker, k.side_label, k.close_time,
    pm.title, pm.yes_price, pm.no_price, pm.volume, pm.slug, pm.side_label, pm.outcomes, pm.outcome_prices
  FROM pairs p
  JOIN markets k ON k.id = p.kalshi_id
  JOIN markets pm ON pm.id = p.polymarket_id
  WHERE k.sport_tag = ANY(sport_tags)
  ORDER BY p.similarity DESC
$$ LANGUAGE sql SECURITY DEFINER;
```

## Known pitfalls (don't re-discover these)

### Supabase

- **A paused free-tier project is the first thing to check when writes silently fail.** Free-tier Supabase auto-pauses after inactivity; DNS then fails to resolve the project host entirely. The symptom is `TypeError: fetch failed` with `cause.code === "ENOTFOUND"`, and unchecked `const { data } = await supabase...` calls just yield `undefined`/`[]`, so it looks like "no rows" rather than an outage. This burned most of a debugging session. Always surface `error`, and check `cause.code` before theorizing about query shape.
- **`upsert()` with a partial column set fails on NOT NULL columns even when the row already exists.** `INSERT ... ON CONFLICT DO UPDATE` validates the attempted insert row *before* resolving the conflict, so sending `{id, embedding, updated_at}` into `markets` fails every row with `23502 null value in column "platform"`. Either send the full row, or use a plain `.update()`.
- **Selects silently cap at 1000 rows.** Any unbounded `.select()` on `markets` needs an explicit `.limit()` and, where applicable, a `sport_tag` filter. This bit both `refresh.js` and `embed.js`'s matchonly query.
- `supabase-js` flattens network-layer errors to a bare `"TypeError: fetch failed"` string. Where the real cause matters, the raw REST helpers in `embed.js`/`refresh.js` (`restFetch`, `upsertRows`) preserve `cause.code` and HTTP status/body.
- **Never `select=*` from `markets` in a price path.** The refresh job's select-merge-upsert pulled the full row so the payload would carry every NOT NULL column, which dragged a ~20KB embedding per row through the select *and* back through the upsert to rewrite a few price fields. Postgres killed the 100-row chunk with `57014 canceling statement due to statement timeout` and `polyUpdated` came back 0. List the columns instead — all of them except `embedding`, because a partial payload still fails NOT NULL `platform` with 23502.
- **A read that fails must not look like an empty table.** `fetchAllRows` did `if (error || !data || !data.length) break` and returned what it had, so a first-page failure returned `[]`. Selects carrying `embedding` are ~20KB a row, so a 1000-row page is ~20MB, and once crypto and politics passed ~4,000 Polymarket rows the first page stopped coming back — the category read as zero stored markets while the live site served pairs built from those rows. Paging now halves the page and retries before giving up.
- **An error channel that cannot carry an error is worse than none.** `matchonly` declared `const kalshiReadError = null` and mapped it into `readErrors`, so the response reported `readErrors: []` because it was structurally incapable of anything else. Check that a diagnostic field *can* be non-empty before trusting it.
- **PostgREST rejects a bulk insert whose objects have different keys** (`PGRST102`, "All object keys must match"). Kalshi and Polymarket rows are upserted together and legitimately diverge — only Kalshi has `no_bid`/`no_ask`/`series_slug`/`fee_multiplier`, only Polymarket has `fee_schedule`. `alignKeys()` fills the gaps with null. This was invisible until migration 0004 ran, because stripping the absent columns from both platforms happened to make the key sets match.
- **`.in()` puts its values in the query string, so a few thousand ids build a URL long enough to kill the request.** Clearing politics' pairs meant `.in("kalshi_id", [...1774 ids])` — a ~40KB URL — and supabase-js returns that as an error object the call sites were ignoring, so clearing looked like it worked. The visible symptom was a re-match at a corrected threshold writing its new pairs while every stale wrong one survived. Chunk at ~200 ids and check the error.
- Non-sports matching in normal mode must clear existing pairs for the category before rematching, or stale wrong pairs survive: upsert only overwrites when *both* ids match, so a Kalshi row matching a *different* Polymarket market just adds a second row.

### Kalshi

- Base URL must be `https://api.elections.kalshi.com/trade-api/v2` — `api.kalshi.com` and `trading-api.kalshi.com` are wrong/dead.
- Prices come from `yes_ask_dollars`/`yes_bid_dollars` as decimal strings (`"0.4200"`), not the `_fp` fields (those return `"0.00"`).
- Default `/markets` is dominated by `KXMVE*` parlay tickers — always filter `!ticker.startsWith("KXMVE")`.
- **`/events` has NO server-side category filter.** `?category=Economics`,
  `?category=Crypto` and a deliberately-invalid value return
  **byte-identical pages** — the same trap as polymarket.us's
  `seriesSlug` and polymarket.com's `tag=`/`search=`. `?series_ticker=`
  IS real (an invalid one returns `[]`), but Elections alone is 1,662
  series against 62 pages for the whole exchange, so per-series calls
  are far worse than paging. Category selection has to happen
  client-side, which is why the sweep pages everything and filters.
- **A whole-exchange sweep is 62 pages / 12,356 open events** (measured
  2026-09-01). Any sweep reporting materially fewer has not seen the
  exchange, whatever its own counters say — the first version reported
  `truncated: pages >= maxPages`, which is FALSE when the loop broke on
  an HTTP error, so econ shipped **600 of 12,356 events and reported a
  clean run**. `complete` is now true only on an exhausted cursor, a
  failed page retries four times with backoff and then names the status
  and body, and an incomplete sweep fails the workflow. The sweep is
  also fetched **once per invocation and shared**: econ ran Economics
  and Financials through `Promise.all`, paginating the same 12,356
  events twice, concurrently, against an endpoint that rate-limits
  datacenter IPs.
- **Web URLs are three segments**: `/markets/<series>/<event-slug>/<event-ticker>`, all lowercase.

  ```
  kalshi.com/markets/kxmlbgame/professional-baseball-game/kxmlbgame-26aug271910milnym
  kalshi.com/markets/kxrecogsomali/somaliland-recognition/kxrecogsomali-29
  ```

  **The series segment alone is not a route** — `kalshi.com/markets/kxgdp` errors, and an earlier note in this file claiming it resolved is what made every Kalshi link on the site dead. A path built from the full market ticker also fails.

  The middle segment is the **series title, slugified** (`"Somaliland recognition"` → `somaliland-recognition`). It is returned by `/series/<ticker>` and appears nowhere on the market or the event, so `embed.js` fetches it once per series — on the same call that reads `fee_multiplier` — and stores it as `markets.series_slug`. The other two segments come from the ticker (`id.split("-")[0]` and `event_ticker`).

  Without a slug there is no constructible market URL, so `markets.js` falls back to `kalshi.com/search?q=<title>`, which is a real route. **Never fall back to the bare series path.**

  Note that kalshi.com sits behind Vercel bot protection and returns 429 to datacenter IPs, so these URLs cannot be verified with curl from a sandbox — they were confirmed against pages in a search index instead.

### Polymarket

- Default `/markets?active=true&closed=false` only returns high-volume *featured* markets. Individual markets require `/events?tag_id=X` with `offset` pagination. Only numeric `tag_id` filters — `tag=`, `label=`, `search=` are silently ignored.
- Polymarket publishes no fixed tag list; discover IDs by paging `/tags` and matching label/slug. Known: soccer `100350`, nba `745`, nhl `899`, mlb `100381`, federal reserve `129`, interest rates `131`, Macro Inflation `101249`, recession `100201`, GDP `370`.
- The `?id=` batch filter needs the key repeated (`?id=1&id=2`), not comma-joined.
- **`?id=` silently omits closed markets** unless `closed=true` is also passed, and a non-integer id 422s the *whole batch*.
- **`/markets` applies a default `limit` of 20 no matter how many `id=` values you pass**, and returns the truncated list with a 200. A 50-id batch came back with 20; two batches came back with 40, which was `polyFetched` exactly while 34 of 35 global Polymarket sports legs sat five hours stale. Always send `limit` explicitly, and compare asked-for against came-back — `polyShortfall` does. Both are why `/api/refresh` returns fewer Polymarket rows than it asked for; the omission is correct behaviour for us (a closed market should not display), the 422 was not, and is now filtered on.
- The "event has ≤4 markets" heuristic separates single games from tournament futures for **sports only** — a Fed decision legitimately has more outcomes. `fetchPolymarkets()` skips that filter for non-sports tags.
- `outcomePrices` doesn't always align index-for-index with `outcomes`. Still unfixed; mitigated only by the ≤15pt arb spread guard.

### Matching generally

- Bulk keyword/fuzzy matching across all markets (the original approach) produced repeated false positives — cross-sport matches on shared words, tournament-winner markets matching single games, sibling markets within an event getting swapped, date noise diluting scores. Hence per-category scoping and structured gates.
- Game identity lives in IDs, not in the titles — which is the whole basis of sports matching now. See "Sports matching".

## Known bugs / open work (priority order)

1. **Embedding storage is the real tier pressure, and `/api/prune` does not touch it.** ~11,300 embedded rows (politics 7,443, crypto 3,870) at ~20KB of JSON-encoded floats each is roughly 225MB of a 500MB tier, and only 62 of them are in a pair. They cannot simply be deleted — the unpaired ones *are* the candidate pool, and dropping them means re-embedding next run. **pgvector is the lever**: `vector(1024)` as float4 is ~4KB against ~20KB, a 5x reduction with no loss of function. Already the plan in `docs/architecture-v2.md`; now the thing standing between this project and the ceiling.
2. **Polymarket publishes no depth.** Gamma exposes aggregate liquidity but no size at the touch, so any leg on that venue reports `depthKnown: false` and `maxContracts` is an upper bound set by the Kalshi leg alone. Closing this means the CLOB API (`clob.polymarket.com/book`), which is a per-market call on a different host.
3. **Polymarket outcome-price ordering** — `outcomePrices` vs `outcomes` index misalignment can attribute the wrong side's price. A sanity check (`prices[0] + prices[1] ≈ 1.0`, both in 0.05–0.95) would catch a misindexed pick.
5. **We fetch four of Kalshi's 262 per-game series, and two are out of
   season.** `KXWCGAME` (World Cup) and `KXNHLGAME` both had **zero**
   open markets on 2026-08-31, which is why soccer sat at 9,888 stored
   Polymarket rows against **zero** pairs — a fifth of the catalogue
   paying storage for a Kalshi side that was never wired up. Live and
   unfetched on the same day: `KXMLSGAME` 132, `KXLALIGAGAME` 63,
   `KXEPLGAME` 60, `KXSERIEAGAME` 60. NFL is now wired (below); the
   rest are the obvious next win.

   The series list is `/series?category=Sports` — 3,627 of them, 262
   ending in `GAME`. Before concluding a league is absent from Kalshi,
   check that list rather than the four tickers this file used to name.
6. **NFL specifics.** Kalshi's tickers carry **no start time**
   (`26SEP21NYGLAR`) where MLB's do (`26SEP031940MIAKC`);
   `kalshiGameKey` already strips an optional `HHMM`, so both parse.
   Polymarket's NFL tag is **450**, its game events carry 29 markets
   (spreads, totals, props) and are kept by the `teams.length === 2`
   branch rather than the `<= 4 markets` heuristic, then narrowed by
   `sportsMarketType === "moneyline"`. `scripts/sports-keys.test.mjs`
   pins the join, the outcome index and the LA/LAC alias.
7. **NHL and soccer are still unverified against the join** — both had
   zero open Kalshi markets when it was built. `kalshiKeyFailures` in
   `matchDiagnostics` is what will say so.
6. **Polymarket US non-sports titles come from `titleShort`, not `question`.** Every market in a templated family shares ONE question — all six GDP strikes are "US GDP Growth in Q3 2026?", every candidate in a race is the same "Who will win…?" — and the distinguishing text ("Above 2.5%", "$200,000", "Jon Ossoff (D)") lives in `titleShort`. 5,866 of 5,877 non-sports US markets share a question with a sibling, so reading only `question` stored the catalogue as **1,073 distinct titles instead of 5,877**.

   This was recorded here for a long time as a measured fact about venue overlap ("crypto matches exactly one, politics matches zero"). It was this bug. Reading `titleShort` took econ from 0 US-tradable pairs to 14 and crypto from 1 to 4. **The lesson is the same one the `.us` listing sweep and the truncated Kalshi econ fetch taught: before concluding a venue does not list something, check what the fetch actually kept.**

   Politics really does match zero, and that claim is now worth something: the full 5,640-market US politics catalogue is ingested with correct titles and embedded, and everything down to threshold 0.80 was read by hand. The near-misses are all 0.86–0.89 and all wrong — Kalshi's "next person to leave the Trump Cabinet" is an exclusive race against Polymarket's "announced out in 2026", which is not, so someone leaving *second* resolves NO on one and YES on the other.
7. Polymarket's `outcomes`/`outcomePrices` alignment is still unverified for non-sports markets. Sports no longer depends on it (the index comes from the identifiers), but crypto/politics/econ still read `outcomePrices[0]`.

**Fixed since the last revision of this file:** automated refresh (both
GitHub Actions workflows), crypto and politics wired end to end, the
1000-row server-side cap, and `.in()`-based pair clearing.
