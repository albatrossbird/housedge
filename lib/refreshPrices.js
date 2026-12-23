import { seriesTickerOf } from "./kalshiTicker.js";
import { fetchUsBook, usTouch, usBookExpired } from "./polymarketUs.js";
import { authHeaders } from "../lib/supabaseHeaders.js";
import { classifyPairedMissed, lookupKalshiTickers } from "./kalshiClosed.js";

const num = v => (v == null || v === "" ? null : (isFinite(Number(v)) ? Number(v) : null));

// Columns added by supabase/migrations/0004, which is run by hand in
// the Supabase dashboard. A deploy can land before the migration does,
// and PostgREST rejects an entire batch that names a column it doesn't
// know — which would stop price refreshes outright instead of degrading
// to what it can still write.
const BOOK_COLUMNS = [
  "bid", "ask", "no_bid", "no_ask", "bid_size", "ask_size",
  "fee_multiplier", "fee_schedule",
];

function stripBookColumns(row) {
  const out = { ...row };
  for (const c of BOOK_COLUMNS) delete out[c];
  return out;
}

function isMissingColumnError(error) {
  const s = typeof error === "string" ? error : JSON.stringify(error || "");
  return /PGRST204|42703|column .* does not exist|Could not find the .* column/i.test(s);
}


// Seed series, kept so a run still refreshes the core sports and econ
// books even if the pairs table is empty. The real list is discovered
// from the data - see kalshiSeriesToRefresh().
const SEED_KALSHI_SERIES = [
  "KXWCGAME", "KXNBAGAME", "KXNHLGAME", "KXMLBGAME",
  "KXBTC", "KXETH", "KXFED", "KXCPI", "KXRECESSION", "KXGDP", "KXPRES",
];

// The seed list was the whole list, and it silently excluded every
// series the crypto and politics categories added: KXXRPMAXY,
// KXTOKENLAUNCH, KXRECOGSOMALI, KXVENEZDEFACTO and the rest. Those
// markets are paired and on the live site, and their prices were frozen
// at whatever the last /api/embed run wrote - the exact stale-price
// symptom this job exists to fix, just in the categories nobody had
// checked yet.
//
// A Kalshi ticker is "<SERIES>-<event>-<outcome>", so the series is
// recoverable from the ids already in the pairs table. Scoped to paired
// markets because those are the only ones the site renders; unpaired
// rows get their prices from the daily discovery run.
// WAS `s.startsWith("KX") ? s : null`, WHICH FROZE 79 SERIES.
//
// Kalshi's newer series carry the KX prefix and its older ones do not:
// HOUSENH1, SENATEAR, GOVPARTYOR, CONTROLS, RSENATESEATS and 74 more
// are live, paired and rendered. Every one returned null here, so none
// was ever polled and none was ever refreshed — 8.3 hours stale and
// climbing, while this route reported 1,743 rows updated, zero failed
// series and an empty unpolled list.
//
// Shared with lib/embedGate.js so the poll list and the embed gate
// cannot disagree about what a series is.
const seriesOf = seriesTickerOf;

const CHUNK = 100;

// Every column on `markets` EXCEPT `embedding`.
//
// This read was `select=*`, which drags a ~20KB JSON-encoded float
// array per row through the select AND back through the upsert, since
// the merged payload is the existing row plus the new prices. A
// 100-row chunk is then ~2MB in and ~2MB out to rewrite a handful of
// price fields, and Postgres killed it with 57014 "canceling statement
// due to statement timeout". The counter was honest about it -
// polyUpdated was 0 - but the run still returned 200 and every other
// number looked healthy.
//
// Listed explicitly rather than excluded, because the upsert has to
// carry every NOT NULL column: `markets.platform` is NOT NULL, and
// PostgREST validates the attempted insert row BEFORE resolving the
// conflict, so a partial payload fails every row with 23502.
const REFRESH_COLUMNS = [
  "id", "platform", "title", "yes_price", "no_price", "volume",
  "sport_tag", "event_ticker", "side_label", "slug", "outcomes",
  "outcome_prices", "close_time", "updated_at",
  "bid", "ask", "no_bid", "no_ask", "bid_size", "ask_size",
  "fee_multiplier", "fee_schedule", "series_slug",
].join(",");

// Kalshi rate-limits datacenter IPs, and this job fires one request per
// series. Twenty-seven at once from a Vercel function draws 429s, and
// the old code turned every one of them into an empty market list:
// `r.ok ? r.json() : { markets: [] }` with a bare `.catch(() => [])`.
// A throttled series then looked exactly like a series with no open
// markets, so its rows simply never updated - indefinitely, and with
// every counter in the response still reporting success. That is how
// ten crypto markets sat 17 hours stale while the job claimed 274 rows
// refreshed.
const KALSHI_CONCURRENCY = 4;

// A SERIES IS NOT ALWAYS ONE PAGE. KXHOUSERACE lists 706 open markets;
// this asked for 200 and read the first page, so 506 paired rows could
// never refresh no matter how often the job ran. They did not look like
// a failure either — a market the poll does not return is counted as
// "paired but missed", the bucket meant for settled fixtures.
//
// Capped at KALSHI_MAX_PAGES so a cursor that never terminates cannot
// spend the whole function budget on one series, and the cap is
// REPORTED rather than silent, because "we read what there was" and
// "we stopped early" are the two answers this bug turned on.
const KALSHI_PAGE = 200;
const KALSHI_MAX_PAGES = 12;
// A measured run polls 233 series in 67s against a 300s ceiling, so the
// budget for backing off a throttle is real. Worst case here is roughly
// 1.5 + 3 + 6 + 12s on one series, four at a time.
const KALSHI_ATTEMPTS = 5;

async function fetchKalshiSeries(series) {
  const markets = [];
  let cursor = null;

  for (let page = 0; page < KALSHI_MAX_PAGES; page++) {
    let url = `https://api.elections.kalshi.com/trade-api/v2/markets` +
      `?status=open&limit=${KALSHI_PAGE}&series_ticker=${encodeURIComponent(series)}`;
    if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;

    let body = null;
    for (let attempt = 0; attempt < KALSHI_ATTEMPTS; attempt++) {
      const last = attempt === KALSHI_ATTEMPTS - 1;
      let waitMs = 400 * Math.pow(2, attempt);
      try {
        const r = await fetch(url);
        if (r.ok) { body = await r.json(); break; }
        // 429 and 5xx are worth another go; a 404 is a real answer.
        if (r.status !== 429 && r.status < 500) {
          return { series, markets, error: `HTTP ${r.status}` };
        }
        if (last) return { series, markets, error: `HTTP ${r.status}` };
        if (r.status === 429) {
          // A RATE LIMITER DOES NOT RELENT IN 400ms. Widening the poll
          // list from 124 series to 233 drew 16 straight 429s in one
          // run, and three tries 400ms apart is not a retry against a
          // throttle — it is three more requests into it. Each 429 that
          // exhausts its tries freezes that series until the next run,
          // which is between 45 minutes and 3.5 hours away.
          const retryAfter = Number(r.headers.get("retry-after"));
          waitMs = Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter * 1000, 15000)
            : 1500 * Math.pow(2, attempt);
        }
      } catch (err) {
        if (last) return { series, markets, error: err.message };
      }
      await new Promise(res => setTimeout(res, waitMs));
    }
    if (!body) return { series, markets, error: "exhausted retries" };

    const got = body.markets || [];
    markets.push(...got);
    cursor = body.cursor;
    // An exhausted cursor is the only clean end. An empty page ends it
    // too, or a series that keeps handing back the same cursor would
    // loop until the page cap.
    if (!cursor || got.length === 0) return { series, markets, pages: page + 1 };
  }
  return { series, markets, pages: KALSHI_MAX_PAGES, truncated: true };
}

// Bounded concurrency, so the burst that triggers the throttling never
// happens in the first place.
async function fetchAllKalshiSeries(seriesList) {
  const results = [];
  for (let i = 0; i < seriesList.length; i += KALSHI_CONCURRENCY) {
    results.push(...await Promise.all(
      seriesList.slice(i, i + KALSHI_CONCURRENCY).map(fetchKalshiSeries)
    ));
  }
  return results;
}

// Retries didn't change the outcome, which rules out plain transient
// flakiness. Bypassing supabase-js with raw REST calls here so failures
// carry the real underlying cause (err.cause / err.name) instead of the
// generic "TypeError: fetch failed" string the JS client's error object
// reduces everything to - that's the only way left to tell a DNS/TLS/
// connection-reset failure apart from something else without dashboard
// access to Vercel/Supabase logs.
function describeError(err) {
  const cause = err.cause;
  return {
    name: err.name,
    message: err.message,
    cause: cause ? { code: cause.code, message: cause.message, name: cause.name } : undefined,
  };
}

async function restFetch(path, options = {}) {
  const url = `${process.env.SUPABASE_URL}/rest/v1/${path}`;
  try {
    const r = await fetch(url, {
      ...options,
      headers: {
        ...authHeaders(process.env.SUPABASE_ANON_KEY),
        "Content-Type": "application/json",
        ...options.headers,
      },
    });
    const text = await r.text();
    if (!r.ok) return { error: { httpStatus: r.status, body: text.slice(0, 300) } };
    return { data: text ? JSON.parse(text) : null };
  } catch (err) {
    return { error: describeError(err) };
  }
}

// Select-merge-upsert instead of hundreds of individual update() calls:
// pulling the existing full row first means the upsert payload always has
// every NOT NULL column (so it's safe even though it's upsert, not a
// plain update), in a small number of bulk round trips instead of one
// call per row.
// What one Polymarket US book read writes to its row.
//
// /book, not /bbo: /bbo's "depth" counts price levels, not contracts.
//  - Read failed: the sizes become unknown. The price and its age stay, so
//    it keeps saying how old it is.
//  - Expired (the venue re-listed the game under "-v2"): there is no price.
//    `outcome_prices` is emptied too, or the page falls back to the last
//    one it held; it keeps its two slots so the outcome lookup still works.
export function usRefreshUpdate(slug, book, now = Date.now()) {
  if (!book || book.notListed) return null;
  if (book.error) return { id: slug, bid_size: null, ask_size: null };
  const t = usTouch(book);
  return {
    id: slug,
    bid: t.bid,
    ask: t.ask,
    bid_size: t.bidSize,
    ask_size: t.askSize,
    yes_price: t.ask,
    no_price: t.ask == null ? null : Math.round((1 - t.ask) * 10000) / 10000,
    ...(usBookExpired(book) ? { outcome_prices: "[null,null]" } : {}),
    updated_at: Math.floor(now / 1000),
  };
}

// Polymarket US books. Its market ids ARE slugs, and /book is a per-market
// call, so this costs one request per paired market. It is also where
// non-sports US rows get their books at all: discovery stores them from the
// bulk list endpoint, which carries prices but no book.
//
// READ WHILE KALSHI IS BEING READ, not after it. One at a time, this is the
// longest part of the job (1,347 markets on 2026-12-23), and nothing is
// written until every venue is in: one after the other took 293s on a
// runner, past the 240s the box allows. They are different hosts, so
// overlapping them raises the request rate at neither. Do not run these in
// parallel with each other: the gateway answers bursts with HTTP 429.
// Never rejects: fetchUsBook returns its errors.
async function readUsBooks(pairRows) {
  const t0 = Date.now();
  const usIds = [...new Set(
    pairRows.map(r => String(r.polymarket_id)).filter(id => /^[a-z]/.test(id))
  )];
  const usUpdates = [], usErrors = [], usExpired = [];
  for (const slug of usIds) {
    const b = await fetchUsBook(slug);
    if (b?.error) usErrors.push(`${slug}: ${b.error}`);
    if (usBookExpired(b)) usExpired.push(slug);
    const u = usRefreshUpdate(slug, b);
    if (u) usUpdates.push(u);
  }
  return { usIds, usUpdates, usErrors, usExpired, usMs: Date.now() - t0 };
}

async function applyUpdates(updates) {
  let updated = 0;
  let skipped = 0;   // fetched, but no such row in `markets`
  const errors = [];
  const warnings = [];

  for (let i = 0; i < updates.length; i += CHUNK) {
    const chunk = updates.slice(i, i + CHUNK);
    const ids = chunk.map(u => u.id);
    const idList = ids.map(id => encodeURIComponent(id)).join(",");

    const { data: existing, error: selectError } = await restFetch(
      `markets?select=${REFRESH_COLUMNS}&id=in.(${idList})`
    );

    if (selectError) {
      errors.push(`select: ${JSON.stringify(selectError)}`);
      continue;
    }

    const existingById = new Map((existing || []).map(row => [row.id, row]));
    const kept = chunk.filter(u => existingById.has(u.id)); // never insert rows /api/embed hasn't created
    skipped += chunk.length - kept.length;
    const merged = kept.map(u => ({ ...existingById.get(u.id), ...u }));

    if (merged.length === 0) continue;

    const send = payload => restFetch("markets?on_conflict=id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify(payload),
    });

    let attempt = merged;
    let { error } = await send(attempt);

    if (error && isMissingColumnError(error)) {
      warnings.push(
        "bid/ask columns missing - run supabase/migrations/0004_bid_ask_and_fees.sql; " +
        "refreshing mid prices only until then"
      );
      attempt = merged.map(stripBookColumns);
      ({ error } = await send(attempt));
    }

    if (!error) { updated += merged.length; continue; }

    // A WHOLE CHUNK LOST FOR ONE BAD ROW, EVERY RUN.
    //
    // Measured across six consecutive runs: exactly one chunk of ~48
    // failed on `57014 canceling statement due to statement timeout`,
    // every time. Random IO pressure would vary; a constant of one says
    // the same rows fail each run, so ~100 markets were never
    // refreshing and their prices were frozen — and the error said only
    // "upsert: {...}", naming none of them, so nothing could tell you
    // which.
    //
    // Halving isolates it: a transient timeout passes on the retry, and
    // a genuinely pathological row is narrowed to ONE id while the
    // other 99 are written. Same shape as fetchAllRows halving its page
    // on a payload-size failure, for the same reason.
    const split = await sendSplitting(attempt, send);
    updated += split.written;
    if (split.failed.length) {
      // Named, because a frozen market nobody can identify is the
      // stale-price bug this job exists to prevent.
      errors.push(`upsert: ${split.failed.length} row(s) failed after splitting `
        + `[${split.failed.slice(0, 20).join(", ")}${split.failed.length > 20 ? ", ..." : ""}] `
        + JSON.stringify(split.error));
    }
    if (split.written) {
      warnings.push(`upsert recovered ${split.written} row(s) by splitting a failed chunk`);
    }
  }

  return { updated, skipped, errors, warnings: [...new Set(warnings)] };
}

// Write `rows`, halving on failure until either everything lands or the
// offending rows are isolated to single ids. Depth is bounded by the
// halving itself (100 rows reaches 1 in seven splits).
async function sendSplitting(rows, send) {
  const { error } = await send(rows);
  if (!error) return { written: rows.length, failed: [], error: null };
  if (rows.length === 1) {
    return { written: 0, failed: [rows[0].id], error };
  }
  const mid = Math.ceil(rows.length / 2);
  const a = await sendSplitting(rows.slice(0, mid), send);
  const b = await sendSplitting(rows.slice(mid), send);
  return {
    written: a.written + b.written,
    failed: [...a.failed, ...b.failed],
    error: a.error || b.error,
  };
}

// The page's own on-demand refresh floor, mirroring
// ON_DEMAND_AFTER_SECONDS in pages/index.js. An unauthenticated caller
// cannot ask for anything more aggressive than this.
export const ON_DEMAND_FLOOR_SECONDS = 180;

// The price refresh job itself, separated from the route that used to
// be its only caller.
//
// WHY IT MOVED. /api/refresh ran on Vercel every ~2 hours from GitHub
// Actions and did all the venue reading there: ~8-12 runs a day at ~90
// seconds each. Measured 2026-09-07 that was the dominant consumer of
// the Hobby plan's 4 Fluid Active CPU-hours a MONTH, at 3 of 4 used —
// spent almost entirely on cron traffic hitting our own API, with
// essentially no visitors.
//
// Nothing about reading two public venues and writing Supabase needs a
// serverless function, so the SCHEDULED sweep now runs in the Actions
// runner (free and unmetered on a public repo), the same way
// match-markets.yml and the m15 jobs already do.
//
// THE ROUTE STAYS, and that is the point of extracting rather than
// moving. pages/index.js calls /api/refresh on every visit where the
// prices on screen are over three minutes old, and that on-demand path
// is what keeps freshness at ~3 minutes instead of the 45 minutes to
// 3.5 hours the throttled cron manages. Both callers run THIS function,
// so the two can never drift.
//
// `ifStale` is resolved by the CALLER, because the policy differs by
// caller and the job should not care: the route floors an
// unauthenticated request at ON_DEMAND_FLOOR_SECONDS, while the
// scheduled runner passes 0 and always reads the venues.
export async function runRefresh({ ifStale = null, cooldownFloored = null } = {}) {

    // ?ifStale=<seconds> — do the work only if the stored prices are
    // already older than that, otherwise no-op.
    //
    // This is what makes an on-demand refresh safe to expose to the
    // page. Every visitor whose prices look stale asks for one, and
    // without a cooldown that is an unbounded number of Kalshi and
    // Polymarket calls for the same answer. The check is a single
    // one-row read, and it is server-side on purpose: a client-side
    // cooldown is one open tab away from not existing.
    //
    // Freshness is read from the data rather than from a timer, because
    // there is no shared state between serverless invocations to keep a
    // timer in. `markets.updated_at` is written by this job and by
    // discovery, so "something wrote prices N seconds ago" is exactly
    // the question worth asking.
    if (Number.isFinite(ifStale) && ifStale >= 0) {
      const { data, error } = await restFetch(
        "markets?select=updated_at&order=updated_at.desc&limit=1"
      );
      if (!error && data && data.length) {
        const newest = Number(data[0].updated_at) || 0;
        const ageSeconds = Math.floor(Date.now() / 1000) - newest;
        if (ageSeconds < ifStale) {
          return {
            skipped: true, reason: "prices already fresh", ageSeconds, ifStale,
            ...(cooldownFloored ? { cooldownFloored } : {}),
          };
        }
      }
      // A failed freshness read falls through and refreshes. Skipping on
      // an error would turn a transient Supabase blip into "prices are
      // fine", which is the failure mode this whole file exists to stop.
    }

    // Every pair on the site, so both venues' refresh lists come from
    // what is actually rendered rather than a hand-maintained constant.
    // Read through restFetch rather than supabase-js, which was this
    // file's ONLY use of that package — and the reason the first
    // runner-based run died with ERR_MODULE_NOT_FOUND, since a runner
    // has no node_modules. Every other read here already used the raw
    // REST helper, which also preserves the HTTP status and body that
    // supabase-js flattens to a bare "TypeError: fetch failed".
    //
    // KEYSET, NOT OFFSET. `.range(from, from + 999)` was LIMIT/OFFSET
    // with no ORDER BY — the same defect that let the embedding read
    // skip rows and buy them again, and that made prune O(n^2) until it
    // timed out. `id` is selected only to give the pager a key; the
    // protection set is built from the other two columns.
    const pairRows = [];
    const pairErrors = [];
    let lastId = null;
    for (let page = 0; page < 200; page++) {
      const q = "pairs?select=id,kalshi_id,polymarket_id&order=id.asc&limit=1000" +
                (lastId != null ? `&id=gt.${encodeURIComponent(lastId)}` : "");
      const { data, error } = await restFetch(q);
      if (error) { pairErrors.push(JSON.stringify(error).slice(0, 200)); break; }
      if (!data || data.length === 0) break;
      pairRows.push(...data);
      if (data.length < 1000) break;
      lastId = data[data.length - 1].id;
      if (lastId == null) { pairErrors.push("pairs read: no id on row, cannot page"); break; }
    }
    // A failed pairs read is not an empty pairs table. Refreshing
    // nothing because the read broke is exactly the silent no-op this
    // job keeps being rewritten to stop.
    if (pairErrors.length && pairRows.length === 0) {
      throw new Error(`could not read pairs: ${pairErrors[0]}`);
    }

    const startedAt = Date.now();
    const usRead = readUsBooks(pairRows);

    const series = new Set(SEED_KALSHI_SERIES);
    for (const row of pairRows) {
      const s = seriesOf(row.kalshi_id);
      if (s) series.add(s);
    }
    const kalshiSeries = [...series];

    // Fetch fresh prices from Kalshi
    const kalshiResults = await fetchAllKalshiSeries(kalshiSeries);
    const kalshiMarkets = kalshiResults.flatMap(r => r.markets);
    // Named, not counted. "3 series failed" does not tell you that
    // every SOL and XRP market on the site is frozen; the series
    // tickers do.
    const kalshiSeriesFailed = kalshiResults
      .filter(r => r.error)
      .map(r => `${r.series}: ${r.error}`);
    // A series that returns zero open markets is not necessarily an
    // error - it may genuinely have none - but it is the shape a
    // silently throttled fetch takes, so it is worth seeing.
    const kalshiSeriesEmpty = kalshiResults
      .filter(r => !r.error && r.markets.length === 0)
      .map(r => r.series);

    const pairedKalshiIds = new Set(pairRows.map(r => String(r.kalshi_id)));

    const kalshiUpdates = kalshiMarkets
      .filter(m => m.ticker && !m.ticker.startsWith("KXMVE") && m.yes_ask_dollars)
      .map(m => ({
        id:         m.ticker,
        yes_price:  parseFloat(m.yes_ask_dollars),
        no_price:   1 - parseFloat(m.yes_ask_dollars),
        // Total, matching embed.js — 24h understated it ~60x.
        volume:     parseFloat(m.volume_fp || m.volume_24h_fp || 0),
        // The books this job has been discarding all along: it already
        // fetched them on every poll and kept only the ask, stored as
        // though it were a mid.
        bid:        num(m.yes_bid_dollars),
        ask:        num(m.yes_ask_dollars),
        no_bid:     num(m.no_bid_dollars),
        no_ask:     num(m.no_ask_dollars),
        bid_size:   num(m.yes_bid_size_fp),
        ask_size:   num(m.yes_ask_size_fp),
        updated_at: Math.floor(Date.now() / 1000),
      }));

    const fetchedIds = new Set(kalshiUpdates.map(u => String(u.id)));
    const polledSeries = new Set(kalshiSeries);

    // Split, because the raw "paired but not refreshed" number can only
    // ever be non-zero and would teach you to ignore it.
    //
    // A market Kalshi's open-series poll did not return is not open:
    // settled games and finalized long shots. Its first run reported 9,
    // and all 9 were exactly that - seven MLB fixtures played the day
    // before, plus an XRP and a ZEC market both `status: finalized`.
    // Benign, and permanent until /api/prune removes them.
    //
    // A market whose SERIES was never polled is the real bug: it means
    // the series could not be derived from the paired ticker, so those
    // prices freeze forever with nothing to say so. That is the shape of
    // the hand-maintained KALSHI_SERIES bug this job was rewritten to
    // remove, and it is the number worth alarming on.
    const missedIds = [...pairedKalshiIds].filter(id => !fetchedIds.has(id));
    const kalshiPairedMissedIds = missedIds.filter(id => {
      const series = seriesOf(id);
      return series && polledSeries.has(series);
    });
    // THIS ALARM COULD NOT REPORT THE BUG IT EXISTS FOR.
    //
    // Every non-KX ticker mapped to the SAME null, so a Set collapsed
    // 79 distinct unpolled series into one `null` entry — and a lone
    // null in a list of series names reads as a stray, not as "seventy
    // nine series of politics prices are frozen". The two failures are
    // split now: a series that exists and was not polled is named, and
    // a ticker whose series cannot be derived at all is reported as the
    // TICKER, because there is no series name to report.
    const kalshiSeriesUnpolled = [...new Set(
      missedIds.map(id => seriesOf(id)).filter(sr => sr && !polledSeries.has(sr))
    )];
    const kalshiUnderivableIds = missedIds.filter(id => !seriesOf(id));
    const kalshiPairedMissed = kalshiPairedMissedIds.length;

    // "PAIRED BUT MISSED" WAS AN EXPLANATION NOBODY CHECKED.
    //
    // This bucket was documented as settled fixtures and finalized long
    // shots, and it was — but nothing downstream knew that. A finalized
    // non-sports market kept its last live book and its original
    // close_time, and /api/markets rendered it: FEDHIKE-26DEC31 closed
    // early on 2026-09-16 when the Fed hiked, and was still on the
    // economics tab on 2026-09-30 at 94/95 with `profitable: true`,
    // 13 days stale. See lib/kalshiClosed.js.
    //
    // So ask Kalshi what each one is. /markets?tickers= answers in any
    // status, so this is one request per 50 missed ids — a few dozen on
    // a normal run — and it turns an assumption into a per-market fact.
    let kalshiClosedLookup = { closed: [], stillOpen: [], notFound: [] };
    let kalshiLookupErrors = [];
    if (kalshiPairedMissedIds.length) {
      const looked = await lookupKalshiTickers(kalshiPairedMissedIds);
      kalshiLookupErrors = looked.errors;
      const failed = new Set(looked.failedIds);
      kalshiClosedLookup = classifyPairedMissed(
        kalshiPairedMissedIds.filter(id => !failed.has(id)), looked.markets
      );
    }

    // Fetch fresh prices from Polymarket for pairs already in DB.
    //
    // Paged, not .limit(): Supabase enforces a 1000-row cap SERVER-side,
    // so a larger client limit is silently ignored. An earlier fix here
    // raised .limit() to 5000 and appeared to work, but the query kept
    // returning exactly 1000 rows — confirmed later when embed.js showed
    // the same stuck-at-1000 behaviour. Range paging is the only way past
    // it, and without this refresh silently stops updating every
    // Polymarket market beyond the first thousand.
    // Only the Polymarket side of a pair. Refreshing all ~10k stored
    // Polymarket rows meant ~200 sequential Gamma calls and an 83-second
    // run for prices nothing displays; the paired subset is two orders
    // of magnitude smaller. Unpaired rows still get prices from the
    // daily discovery run.
    //
    // Numeric-only: Gamma's ?id= rejects a non-integer with a 422 that
    // fails the whole batch, and stored ids are text.
    // Asked-for vs came-back, per batch. Not an error on its own -
    // Gamma omits closed markets by design, and paired polymarket_us
    // ids are not Gamma ids at all (those refresh through
    // fetchUsBook) - but a shortfall is what a silent truncation looks
    // like, so it has to be visible rather than inferred from a total.
    const polyShortfall = [];
    const polyIds = [...new Set(
      pairRows.map(r => String(r.polymarket_id)).filter(id => /^\d+$/.test(id))
    )];

    // Fetch Polymarket prices in batches
    const polyUpdates = [];
    const polyFetchErrors = [];
    for (let i = 0; i < polyIds.length; i += 50) {
      const batch = polyIds.slice(i, i + 50);
      // Gamma API needs `id` repeated per value — a comma-joined list is
      // silently rejected, same as the tag=/label=/search= params.
      const idsParam = batch.map(id => `id=${encodeURIComponent(id)}`).join("&");
      // `limit` is REQUIRED, and its absence is not an error.
      //
      // Gamma applies a default limit of 20 to /markets no matter how
      // many `id=` values you pass, and returns the truncated list with
      // a 200. Asking for 50 ids got 20 back; two batches got 40, which
      // is exactly the polyFetched count this job reported while 34 of
      // 35 global Polymarket sports legs sat five hours stale. The same
      // 50 ids with &limit=100 return all of them.
      //
      // This is the third variant of one bug in this file: a request
      // that quietly returns less than it was asked for, and a counter
      // that reports the short answer as a whole one.
      try {
        const r = await fetch(
          `https://gamma-api.polymarket.com/markets?${idsParam}&limit=${batch.length}`
        );
        if (r.ok) {
          const data = await r.json();
          const markets = Array.isArray(data) ? data : data.markets || [];
          if (markets.length < batch.length) {
            polyShortfall.push(`asked ${batch.length}, got ${markets.length}`);
          }
          for (const m of markets) {
            try {
              const prices = JSON.parse(m.outcomePrices || "[]");
              polyUpdates.push({
                id: m.id,
                yes_price: prices[0] != null ? parseFloat(prices[0]) : null,
                no_price:  prices[1] != null ? parseFloat(prices[1]) : null,
                volume:    parseFloat(m.volumeNum || m.volume || 0),
                bid:       num(m.bestBid),
                ask:       num(m.bestAsk),
                // Refreshed rather than written once: Polymarket has
                // changed its per-category rates mid-year, and a stale
                // schedule prices every edge in that category wrong.
                fee_schedule: m.feesEnabled && m.feeSchedule ? m.feeSchedule : null,
                updated_at: Math.floor(Date.now() / 1000),
              });
            } catch (err) {
              polyFetchErrors.push(`parse market ${m.id}: ${err.message}`);
            }
          }
        } else {
          polyFetchErrors.push(`gamma-api ${r.status}: ${(await r.text()).slice(0, 200)}`);
        }
      } catch (err) {
        polyFetchErrors.push(`fetch threw: ${err.message}`);
      }
    }

    // Started before the Kalshi reads; see readUsBooks.
    const { usIds, usUpdates, usErrors, usExpired, usMs } = await usRead;

    const readMs = Date.now() - startedAt;
    const kalshiResult = await applyUpdates(kalshiUpdates);
    // The REAL close_time, and nothing else: no price, no updated_at.
    // The price genuinely is as old as it says, and a closed market's
    // row must keep saying so rather than look freshly observed.
    // /api/markets hides any pair whose Kalshi close_time is past.
    const closedResult = kalshiClosedLookup.closed.length
      ? await applyUpdates(kalshiClosedLookup.closed.map(c => c.write))
      : { updated: 0, errors: [], warnings: [] };
    const polyResult   = await applyUpdates(polyUpdates);
    const usResult     = usUpdates.length ? await applyUpdates(usUpdates) : { updated: 0, errors: [], warnings: [] };

    return {
      kalshiUpdated: kalshiResult.updated,
      // Fetched from a series but absent from `markets`. Expected and
      // large: the job polls whole series, and a series carries every
      // strike and period Kalshi lists while we store only the ones
      // discovery kept. 539 written out of 959 fetched looked like a
      // fourth silent drop until this said otherwise.
      kalshiNotStored: kalshiResult.skipped,
      // Paired markets whose series WAS polled and which Kalshi still
      // did not return: settled fixtures and finalized long shots.
      // Expected to be non-zero, and named so the reason stays checkable.
      kalshiPairedMissed,
      kalshiPairedMissedIds: kalshiPairedMissedIds.slice(0, 20),
      // ...and what Kalshi says each of those is. `closed` had its real
      // close_time written so the site stops rendering it; named with
      // status and result so a reader can check it against the venue.
      kalshiPairedClosed: kalshiClosedLookup.closed.length,
      kalshiPairedClosedIds: kalshiClosedLookup.closed.slice(0, 20)
        .map(c => `${c.id} ${c.status || "?"}${c.result ? `/${c.result}` : ""} closed ${c.closeTime}`),
      kalshiClosedWritten: closedResult.updated,
      // Kalshi says these still TRADE, yet the open poll did not return
      // them. That is a poll defect — a page cap, a throttle — and the
      // price is freezing for a market that is live. An alarm.
      kalshiPairedMissedOpen: kalshiClosedLookup.stillOpen.slice(0, 20)
        .map(o => `${o.id} ${o.status || "?"}`),
      // Not returned by the by-ticker lookup at all.
      kalshiPairedUnknown: kalshiClosedLookup.notFound.slice(0, 20),
      kalshiLookupErrors: kalshiLookupErrors.slice(0, 3),
      // Series a paired ticker points at that this job never polls.
      // THIS is the alarm: those prices freeze with nothing to say so.
      // Must be empty.
      kalshiSeriesUnpolled,
      // A paired ticker this job cannot turn into a series is a market
      // it can never refresh, so it is named rather than counted.
      kalshiUnderivable: kalshiUnderivableIds.length,
      kalshiUnderivableIds: kalshiUnderivableIds.slice(0, 20),
      // Which series needed more than one page, and which hit the cap.
      kalshiSeriesPaged: kalshiResults
        .filter(r => (r.pages || 1) > 1)
        .map(r => `${r.series}: ${r.pages} pages${r.truncated ? " (CAPPED)" : ""}`),
      polyUpdated: polyResult.updated,
      kalshiFetched: kalshiUpdates.length,
      polyFetched: polyUpdates.length,
      polyUsUpdated: usResult.updated,
      polyUsRequested: usIds.length,
      polyUsErrors: usErrors.slice(0, 3),
      polyUsFailed: usErrors.length,
      timingsMs: { read: readMs, polyUs: usMs, write: Date.now() - startedAt - readMs },
      polyUsExpired: usExpired.slice(0, 20),
      polyIdsInDb: polyIds.length,
      kalshiSeriesRefreshed: kalshiSeries.length,
      polyShortfall,
      kalshiSeriesFailed,
      kalshiSeriesEmpty,
      pairsSeen: pairRows.length,
      ...(pairErrors.length ? { pairReadErrors: pairErrors.slice(0, 3) } : {}),
      errors: [...kalshiResult.errors, ...polyResult.errors, ...closedResult.errors].slice(0, 5),
      warnings: [...new Set([...(kalshiResult.warnings || []), ...(polyResult.warnings || []), ...(closedResult.warnings || [])])],
      polyFetchErrors: polyFetchErrors.slice(0, 5),
    };
}
