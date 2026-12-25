import { fetchUsBook, usTouch, usBookExpired } from "./polymarketUs.js";
import { authHeaders } from "../lib/supabaseHeaders.js";
import { classifyPaired, kalshiCloseHasPassed, lookupKalshiTickers } from "./kalshiClosed.js";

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

// WHAT IS READ: THE PAIRED MARKETS THAT ARE STILL OPEN, ONE BY ONE
// (2026-12-25), because those are the only ones a card can show.
//
// This job used to read every open market in every Kalshi series that had a
// pair: ~6,700 markets for the 786 a card could show, plus a lookup of 2,900
// pairs that had closed months ago. By December a run took 276s on a GitHub
// runner. The box stops one at 240s and nothing is written until the reads are
// done, so prices moved only with Vercel's 10-minute backup and a card could be
// 20 minutes old. The reads below took 7s on the same kind of runner.
//
// Asking by ticker also removes the bugs the series read kept having. There
// is no series to derive (79 series with no KX prefix once froze for 8 hours
// because theirs came out as null) and no page to miss (706 markets in one
// series, 200 read).
//
// The cost: Kalshi markets with no pair show up only in search, and get their
// prices from the daily discovery run instead of as a side effect of this.

// Paired Kalshi ids -> the ones that may still trade, by the rule /api/markets
// hides on: a pair is gone once its Kalshi close_time has passed. Not knowing
// is a reason to ask, never to skip, so a row with no close_time, or one that
// could not be read, is asked about. A market Kalshi later re-opens or extends
// gets its new close_time from discovery, and is read again from then on.
const CLOSE_CHUNK = 200;   // `.in()` values go in the URL
async function stillOpenIds(ids) {
  const closed = new Set(), errors = [];
  for (let i = 0; i < ids.length; i += CLOSE_CHUNK) {
    const { data, error } = await restFetch(
      `markets?select=id,close_time&id=in.(${ids.slice(i, i + CLOSE_CHUNK).map(encodeURIComponent).join(",")})`
    );
    if (error) { errors.push(JSON.stringify(error).slice(0, 200)); continue; }
    for (const r of data || []) if (kalshiCloseHasPassed(r.close_time)) closed.add(String(r.id));
  }
  return { open: ids.filter(id => !closed.has(id)), closed: closed.size, errors };
}

// One trading Kalshi market -> what it writes to its row.
function kalshiRefreshUpdate(m, now = Date.now()) {
  return {
    id:         m.ticker,
    yes_price:  parseFloat(m.yes_ask_dollars),
    no_price:   1 - parseFloat(m.yes_ask_dollars),
    // Total, matching embed.js — 24h understated it ~60x.
    volume:     parseFloat(m.volume_fp || m.volume_24h_fp || 0),
    // YES and NO are separate books on Kalshi, so all four edges are kept.
    bid:        num(m.yes_bid_dollars),
    ask:        num(m.yes_ask_dollars),
    no_bid:     num(m.no_bid_dollars),
    no_ask:     num(m.no_ask_dollars),
    bid_size:   num(m.yes_bid_size_fp),
    ask_size:   num(m.yes_ask_size_fp),
    updated_at: Math.floor(now / 1000),
  };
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
// READ WHILE THE OTHER VENUES ARE, not after them: nothing is written until
// every venue is in, and this can be the slow one (one at a time, none failed:
// 416 books in 27s on 2026-12-24, 392 in 4s the day after). Different hosts,
// so this raises the request rate at neither.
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
    const startedAt = Date.now();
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

    const { open: kalshiIds, closed: kalshiAlreadyClosed, errors: closeTimeErrors } =
      await stillOpenIds([...new Set(pairRows.map(r => String(r.kalshi_id)))]);
    const openIds = new Set(kalshiIds);
    const openPairs = pairRows.filter(r => openIds.has(String(r.kalshi_id)));
    const usRead = readUsBooks(openPairs);

    // Kalshi: every paired market still open, by ticker. The same answer
    // carries the price of one that trades and the end of one that stopped
    // since the last run (see lib/kalshiClosed.js: FEDHIKE-26DEC31 closed
    // three months early and stayed on the site at 94/95, flagged as an arb).
    const looked = await lookupKalshiTickers(kalshiIds);
    const unasked = new Set(looked.failedIds);
    const kalshi = classifyPaired(kalshiIds.filter(id => !unasked.has(id)), looked.markets);
    // Only a market that is TRADING gets a price. A paused or not yet open one
    // keeps the last one it had, and its age: nobody can take it.
    const trading = kalshi.open.filter(o => o.status === "active");
    const kalshiUpdates = trading.filter(o => o.market.yes_ask_dollars).map(o => kalshiRefreshUpdate(o.market));

    // Fetch fresh prices from Polymarket for pairs already in DB.
    //
    // Paged, not .limit(): Supabase enforces a 1000-row cap SERVER-side,
    // so a larger client limit is silently ignored. An earlier fix here
    // raised .limit() to 5000 and appeared to work, but the query kept
    // returning exactly 1000 rows — confirmed later when embed.js showed
    // the same stuck-at-1000 behaviour. Range paging is the only way past
    // it, and without this refresh silently stops updating every
    // Polymarket market beyond the first thousand.
    // Only the Polymarket side of an OPEN pair. Refreshing all ~10k stored
    // Polymarket rows meant ~200 sequential Gamma calls and an 83-second
    // run for prices nothing displays. Everything else gets its prices from
    // the daily discovery run.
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
      openPairs.map(r => String(r.polymarket_id)).filter(id => /^\d+$/.test(id))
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

    // Started before the Kalshi read; see readUsBooks.
    const { usIds, usUpdates, usErrors, usExpired, usMs } = await usRead;

    const readMs = Date.now() - startedAt;
    const kalshiResult = await applyUpdates(kalshiUpdates);
    // The REAL close_time, and nothing else: no price, no updated_at.
    // The price genuinely is as old as it says, and a closed market's
    // row must keep saying so rather than look freshly observed.
    // /api/markets hides any pair whose Kalshi close_time is past.
    const closedResult = kalshi.closed.length
      ? await applyUpdates(kalshi.closed.map(c => c.write))
      : { updated: 0, errors: [], warnings: [] };
    const polyResult   = await applyUpdates(polyUpdates);
    const usResult     = usUpdates.length ? await applyUpdates(usUpdates) : { updated: 0, errors: [], warnings: [] };

    return {
      pairsSeen: pairRows.length,
      // A pairs read that stopped partway: every pair past it went unread, and
      // nothing below can say so. An alarm.
      ...(pairErrors.length ? { pairReadErrors: pairErrors.slice(0, 3) } : {}),
      // Pairs whose Kalshi market had already closed: not read, and not on the
      // site. Large and expected, since nothing deletes a finished pair.
      kalshiAlreadyClosed,
      // EVERY MARKET ASKED ABOUT IS IN ONE OF THESE, named rather than
      // counted, so a price that stopped moving always has a reason:
      //   updated    its price was written
      //   closed     it stopped trading, and left the site (expected)
      //   notTrading paused, not open yet, or a status we do not know (a warning)
      //   unknown    Kalshi does not know the ticker (a warning)
      //   noPrice    trading, yet the answer had no price (an alarm)
      //   failed     never answered: these prices did not move (an alarm)
      //   notStored  priced, but `markets` has no such row, so nothing shows it
      kalshiAsked: kalshiIds.length,
      kalshiFetched: kalshiUpdates.length,
      kalshiUpdated: kalshiResult.updated,
      kalshiClosed: kalshi.closed.length,
      kalshiClosedIds: kalshi.closed.slice(0, 20)
        .map(c => `${c.id} ${c.status || "?"}${c.result ? `/${c.result}` : ""} closed ${c.closeTime}`),
      kalshiClosedWritten: closedResult.updated,
      kalshiNotTrading: kalshi.open.filter(o => !trading.includes(o)).slice(0, 20).map(o => `${o.id} ${o.status || "?"}`),
      kalshiUnknown: kalshi.notFound.slice(0, 20),
      kalshiNoPrice: trading.filter(o => !o.market.yes_ask_dollars).slice(0, 20).map(o => o.id),
      kalshiFailed: looked.failedIds.length,
      kalshiFailedIds: looked.failedIds.slice(0, 20),
      kalshiNotStored: kalshiResult.skipped,
      kalshiErrors: looked.errors.slice(0, 3),
      // Asked about anyway (see stillOpenIds), so a warning.
      closeTimeErrors: closeTimeErrors.slice(0, 3),
      polyUpdated: polyResult.updated,
      polyFetched: polyUpdates.length,
      polyUsUpdated: usResult.updated,
      polyUsRequested: usIds.length,
      polyUsErrors: usErrors.slice(0, 3),
      polyUsFailed: usErrors.length,
      timingsMs: { read: readMs, polyUs: usMs, write: Date.now() - startedAt - readMs },
      polyUsExpired: usExpired.slice(0, 20),
      polyAsked: polyIds.length,
      polyShortfall,
      errors: [kalshiResult, polyResult, closedResult, usResult].flatMap(r => r.errors).slice(0, 5),
      warnings: [...new Set([kalshiResult, polyResult, closedResult, usResult].flatMap(r => r.warnings))],
      polyFetchErrors: polyFetchErrors.slice(0, 5),
    };
}
