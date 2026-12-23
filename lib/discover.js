// pages/api/embed.js
// Hybrid matching engine:
// - SPORTS: structured team-name extraction (both teams must match)
// - ECONOMICS/CRYPTO/POLITICS: Voyage AI embeddings (semantic matching)
//
// Usage:
//   /api/embed?sport=mlb       — match MLB games
//   /api/embed?sport=soccer    — match soccer games
//   /api/embed?sport=econ      — embed + match economics markets
//   /api/embed?matchonly=1&sport=mlb — re-run matching without re-fetching
//   /api/embed?force=1         — re-embed even already-stored markets

import { createClient } from "@supabase/supabase-js";
import { scalarSignaturesCompatible } from "./v2/claims.js";
import {
  kalshiGameKey, polyGameKey, NAME_KEYED_LEAGUES,
  nameGameKey, kalshiEventOf, kalshiGameDate, polyGameDate,
  WEEKLY_LEAGUES, nextDayGameKey, listingVersion,
} from "./sportsKeys.js";
import { fetchUsGameMarket, usLeagueFor, fetchPolymarketUs, fetchUsEventSlugs, toMarketRow, POLY_US_PLATFORM } from "./polymarketUs.js";
// Matching lives in lib/ so this route and scripts/match-category.mjs
// cannot drift — see the note at the top of that file.
import { matchNonSportsMarkets, assignGreedy, cosineSimilarity, explainKalshiRow } from "./matcher.js";
import { seriesTickerOf } from "./kalshiTicker.js";
import { buildSeriesGate, allowEmbed } from "./embedGate.js";
import { storeThenEmbed, scopeResolution } from "./discoverWrites.js";
import { authHeaders } from "../lib/supabaseHeaders.js";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

// ── Raw Supabase REST writes ─────────────────────────────────────
// supabase-js's returned error object reduces every network-layer
// failure down to a generic "TypeError: fetch failed" string, and none
// of the upserts below were even checking that much - they were fired
// and forgotten. Writes go through raw REST calls instead so failures
// are actually diagnosable (see the /api/refresh fix history for why -
// this is the same class of bug, just never instrumented here).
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
    const cause = err.cause;
    return {
      error: {
        name: err.name,
        message: err.message,
        cause: cause ? { code: cause.code, message: cause.message } : undefined,
      },
    };
  }
}

// Columns added by supabase/migrations/0004. The migration is run by
// hand in the Supabase dashboard, so a deploy can land before it does —
// and PostgREST rejects the whole batch when a payload names a column
// that doesn't exist, which would take /api/refresh down entirely
// rather than degrading. When that happens these keys are dropped and
// the write retried, with a warning in the response so the cause is
// visible rather than looking like the fields were simply never
// populated.
const V1_BOOK_COLUMNS = [
  "bid", "ask", "no_bid", "no_ask", "bid_size", "ask_size",
  "fee_multiplier", "fee_schedule", "series_slug", "embedding_v",
  // 0011. Same reason as the rest of this list — a deploy can land
  // before the migration is run by hand, and PostgREST rejects the
  // whole batch over one unknown column.
  "resolution",
];

export function stripBookColumns(row) {
  const out = { ...row };
  for (const c of V1_BOOK_COLUMNS) delete out[c];
  return out;
}

export function isMissingColumnError(error) {
  const s = typeof error === "string" ? error : JSON.stringify(error || "");
  // PostgREST surfaces this as PGRST204 or Postgres 42703 depending on
  // whether it is the schema cache or the planner that notices first.
  return /PGRST204|42703|column .* does not exist|Could not find the .* column/i.test(s);
}

// A write that failed because the BATCH WAS TOO BIG, as opposed to
// because the data was wrong.
//
// 57014 is Postgres cancelling a statement that ran past
// statement_timeout, and it started appearing on econ once `markets`
// passed 133,000 rows: the same 50-row upsert does more index and TOAST
// work against a bigger table, so a batch size that was comfortable
// becomes marginal. 413 and 54000 are the payload-size equivalents.
//
// These are worth retrying SMALLER. Nothing else is — re-sending a
// 23502 NOT NULL violation in ten pieces fails ten times instead of
// once and buys nothing but latency.
export function isBatchSizeError(error) {
  const s = typeof error === "string" ? error : JSON.stringify(error || "");
  return /"httpStatus":(413|502|504)|57014|54000|statement timeout|too large|timeout/i.test(s);
}

// PostgREST requires every object in a bulk insert to carry the same
// keys, and rejects the whole batch with PGRST102 "All object keys must
// match" otherwise. Kalshi and Polymarket rows are upserted together and
// legitimately diverge — only Kalshi has a separate NO book, a series
// slug and a fee multiplier; only Polymarket has a fee schedule.
//
// This was masked until migration 0004 ran: with the columns absent,
// every book field was stripped from both platforms, which happened to
// make the key sets match again. Applying the migration is what exposed
// it, so the fix belongs here rather than in the column list.
//
// Filling the gaps with null is accurate, not merely convenient — a
// Polymarket row genuinely has no fee_multiplier.
function alignKeys(batch) {
  const keys = new Set();
  for (const row of batch) for (const k of Object.keys(row)) keys.add(k);
  return batch.map(row => {
    const out = { ...row };
    for (const k of keys) if (!(k in out)) out[k] = null;
    return out;
  });
}

// DEDUPED ON THE CONFLICT TARGET, because Postgres refuses a batch that
// names the same row twice:
//
//   21000  ON CONFLICT DO UPDATE command cannot affect row a second time
//
// and PostgREST fails the WHOLE batch, so 50 markets go unwritten. Econ
// hits this because its Polymarket side is five overlapping tags —
// federal reserve, interest rates, CPI, recession, GDP — and a Fed
// market carrying two of them is fetched twice and concatenated.
//
// Done here rather than at the call site because this is the choke
// point every write passes through, so no future caller has to remember.
// Keyed on `onConflict` rather than on "id" so the pairs table, whose
// target is (kalshi_id, polymarket_id), is covered by the same rule.
//
// The LAST occurrence wins: later sources in the concatenation are the
// more specific ones, and it matches what Postgres would have done had
// the rows arrived in separate statements.
function dedupeOnConflict(rows, onConflict) {
  const keys = String(onConflict || "id").split(",").map(k => k.trim()).filter(Boolean);
  const seen = new Map();
  for (const r of rows) seen.set(keys.map(k => String(r?.[k])).join("\u0000"), r);
  return seen.size === rows.length ? rows : [...seen.values()];
}

// 50 -> 25 -> 12 -> 6 -> 3 -> 2 -> 1. Deep enough to reach a single
// row, so the floor is "name the row that cannot be written" rather
// than "give up on a batch".
const MAX_SPLIT_DEPTH = 6;

async function upsertRows(table, rowsIn, onConflict, batchSize = 50) {
  const errors = [];
  const warnings = [];
  let count = 0;
  let stripBooks = false;
  let rowsFailed = 0;
  let splitRetries = 0;

  const rows = dedupeOnConflict(rowsIn, onConflict);
  // Named, not silent. A non-zero count is a fact about the venues'
  // tagging, not a fault — but it should be visible rather than inferred
  // from a write that quietly lost fifty rows.
  const duplicateIdsDropped = rowsIn.length - rows.length;

  const send = payload => restFetch(`${table}?on_conflict=${onConflict}`, {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify(payload),
  });

  // Write one slice, and on a SIZE-SENSITIVE failure split it and write
  // the halves instead of losing all of them.
  //
  // The failure this exists for: econ came back green with
  // `marketsUpserted: 13563` and a 57014 statement timeout logged as a
  // warning. A 50-row batch had failed, so ~50 markets were not written
  // and nothing downstream could tell them from markets the venues had
  // delisted — which matters, because /api/prune deletes on exactly
  // that "not seen in 14 days" rule.
  //
  // Splitting rather than retrying at the same size is the point: the
  // batch timed out BECAUSE of its size, so a plain retry reproduces
  // it. Halving bottoms out at a single row, which either writes or
  // names the one row that cannot be written.
  const writeSlice = async (slice, depth = 0) => {
    if (!slice.length) return;
    const batch = alignKeys(slice);

    let { error } = await send(stripBooks ? alignKeys(batch.map(stripBookColumns)) : batch);

    if (error && !stripBooks && isMissingColumnError(error)) {
      stripBooks = true;
      warnings.push(
        "bid/ask columns missing - run supabase/migrations/0004_bid_ask_and_fees.sql; " +
        "writing prices without books until then"
      );
      ({ error } = await send(alignKeys(batch.map(stripBookColumns))));
    }

    // Counted only on success. This used to increment per batch
    // attempted, so a run could report marketsUpserted=913 in the same
    // response that carried a write error — the failure looked like a
    // full write.
    if (!error) { count += slice.length; return; }

    if (slice.length > 1 && depth < MAX_SPLIT_DEPTH && isBatchSizeError(error)) {
      splitRetries++;
      const mid = Math.ceil(slice.length / 2);
      await writeSlice(slice.slice(0, mid), depth + 1);
      await writeSlice(slice.slice(mid), depth + 1);
      return;
    }

    // Out of options. Say how many rows went unwritten, not just that
    // something went wrong: a shortfall nobody can size reads as noise.
    rowsFailed += slice.length;
    errors.push(`${slice.length} row(s) unwritten to ${table}: ${JSON.stringify(error)}`);
  };

  for (let i = 0; i < rows.length; i += batchSize) {
    await writeSlice(rows.slice(i, i + batchSize));
  }
  return { count, errors, warnings, duplicateIdsDropped, rowsFailed, splitRetries };
}

// ── Paged reads ────────────────────────────────────────────────
// Supabase caps a single select at 1000 rows SERVER-side, so a client
// .limit(20000) is silently ignored — confirmed by observing kalshiCount
// stuck at exactly 1000 across repeated runs after raising the limit.
// Range-based paging is the only way to read past it.
//
// This matters more than it looks: the cap silently truncates BOTH
// matching (only the first 1000 rows are considered) and pair clearing
// (stale rejected pairs survive because their ids were never in the
// capped list), and neither reports anything wrong.
// KEYSET, AND ORDERED — it was NEITHER, and both halves were bugs.
//
// `.range(from, from + size - 1)` is LIMIT/OFFSET, and this issued it
// with NO ORDER BY at all. Postgres makes no promise about row order
// without one, and it is free to return a different order for the same
// query — so consecutive pages could overlap or SKIP rows outright.
// A skipped row here reads as "never embedded", and the pre-spend check
// caught exactly that: crypto asked for 1,200 embeddings of which 10
// already had vectors, on a read that reported no truncation.
//
// The OFFSET half is the same O(n^2) problem prune had: an offset makes
// Postgres scan and discard every row before the window, so the LAST
// pages are the slowest and a growing table eventually times out.
//
// Ordering by the key and seeking `key > last` fixes both: each page is
// an index seek, and the order is total, so no row can fall between two
// pages. Halving on error is kept — that is for payload-size failures,
// which are a different thing.
async function fetchAllRows(buildQuery, { pageSize = 1000, maxRows = 60000, errors = null, key = "id" } = {}) {
  const out = [];
  let size = pageSize;
  let last = null;

  while (out.length < maxRows) {
    let q = buildQuery().order(key, { ascending: true }).limit(size);
    if (last != null) q = q.gt(key, last);
    const { data, error } = await q;

    if (error) {
      // A page carrying `embedding` is enormous — roughly 20KB per row,
      // so a 1000-row page is ~20MB — and past some size the request
      // simply fails. When crypto and politics grew past ~4,000
      // Polymarket rows this started failing on the FIRST page, and
      // because the old code did `if (error) break` and returned [],
      // the category reported zero stored markets while the live site
      // was still serving pairs built from those very rows.
      //
      // Halve and retry before giving up: a smaller page nearly always
      // succeeds, so the read degrades in speed rather than in truth.
      if (size > 100) { size = Math.floor(size / 2); continue; }
      if (errors) errors.push(`page after ${last ?? "start"} (size ${size}): ${error.message || JSON.stringify(error)}`);
      break;
    }

    if (!data || data.length === 0) break;
    out.push(...data);
    if (data.length < size) break;
    last = data[data.length - 1][key];
    // A key not actually on the row would loop forever on the same page.
    if (last == null) {
      const msg = `fetchAllRows: key "${key}" is not in the selected columns; cannot page safely`;
      if (errors) errors.push(msg); else console.warn(msg);
      truncatedReads.push(msg);
      break;
    }
  }
  // HITTING THE CAP IS A TRUNCATION, NOT AN ANSWER.
  //
  // This returned a short list indistinguishable from a complete one,
  // and the embedded-titles read walked straight into it: past 60,000
  // rows every market read as never-embedded, so it was re-embedded
  // every run and embedRemaining never converged. Say so, in the shape
  // every other read here uses, so a caller that passes `errors` finds
  // out rather than believing the tail does not exist.
  if (out.length >= maxRows) {
    const msg = `fetchAllRows: hit maxRows cap of ${maxRows}; the read is TRUNCATED and rows beyond it are missing, not absent`;
    // ALWAYS, not only when a caller opted into an errors array. The
    // read that decided which markets to pay Voyage for did not pass
    // one, so its truncation was invisible for as long as the catalogue
    // has been over the cap. A silent cap is not a smaller answer, it
    // is a wrong one.
    if (errors) errors.push(msg); else console.warn(msg);
    truncatedReads.push(msg);
  }
  return out;
}

// ── Voyage AI embedding (used for non-sports markets) ──────────
async function embedTitles(titles) {
  if (!titles.length) return [];
  const BATCH_SIZE = 128;
  const allEmbeddings = [];

  for (let i = 0; i < titles.length; i += BATCH_SIZE) {
    const batch = titles.slice(i, i + BATCH_SIZE);
    const res = await fetch("https://api.voyageai.com/v1/embeddings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${process.env.VOYAGE_API_KEY}`,
      },
      body: JSON.stringify({
        model: "voyage-4-large",
        input: batch,
        input_type: "document",
      }),
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Voyage AI error ${res.status}: ${err}`);
    }
    const data = await res.json();
    allEmbeddings.push(...data.data.map(d => d.embedding));
  }
  return allEmbeddings;
}


// Numeric/period/region signature extraction now lives in
// lib/v2/claims.js so the v2 schema layer uses the exact same parsers —
// see that file for why these gates exist and how they're scoped.

// ── Candidate generation in the database (pgvector) ─────────────
//
// The JS matcher below reads every embedding out of Postgres and
// compares them in this process. That is ~20KB a row, which is what
// made a 1000-row page ~20MB and started failing outright once crypto
// and politics grew past a few thousand rows — a read failure that
// presented as an empty category.
//
// match_candidates() (migration 0007) does the comparison in the
// database and returns only (kalshi_id, polymarket_id, score), so no
// embedding crosses the wire. Titles still come back — they are small,
// and the scalar-signature gate needs them.
//
// Returns null when the RPC is unavailable (0007 not run yet), so the
// caller falls back to the JS path rather than failing.
async function candidatesFromDb(sportTag, topK = 10) {
  // PAGED. A set-returning RPC is capped at 1000 rows by PostgREST just
  // like a table read, and crypto alone asks for 323 x 10 = 3,230
  // candidates. Unpaged it returned exactly 1000 and produced 5 pairs
  // where the JavaScript matcher finds 23 — a silent truncation dressed
  // up as a faster matcher. econ "agreed" only because its single real
  // pair happened to land inside the first 1000.
  //
  // This is the same server-side cap that has already truncated market
  // reads, pair clearing and the embedding backfill in this codebase.
  // Assume every read is capped until it is paged.
  const rows = [];
  const PAGE = 1000;
  let error = null;

  for (let from = 0; from < 200000; from += PAGE) {
    const res = await supabase
      .rpc("match_candidates", { p_sport_tag: sportTag, p_top_k: topK })
      .range(from, from + PAGE - 1);

    if (res.error) { error = res.error; break; }
    const batch = res.data || [];
    rows.push(...batch);
    if (batch.length < PAGE) break;
  }

  if (error) {
    // "function does not exist" is the expected pre-migration state, not
    // a fault. Anything else is worth surfacing rather than silently
    // degrading to the slow path forever.
    const msg = error.message || JSON.stringify(error);
    return /does not exist|PGRST202|schema cache/i.test(msg)
      ? null
      : { error: msg };
  }
  return { rows };
}


// Same policy as the JS matcher — gate, then globally-greedy assignment
// — over candidates the database produced. Deliberately shares the
// assignment and diagnostics code path so the two cannot drift, which
// is the mistake matchonly and normal mode already made once.
function matchFromDbCandidates(rows, byId, threshold) {
  const topScores = [];
  const candidates = [];
  const bestPerKalshi = new Map();

  for (const r of rows) {
    const km = byId.get(String(r.kalshi_id));
    const pm = byId.get(String(r.polymarket_id));
    if (!km || !pm) continue; // row pruned between the RPC and the read
    const score = Number(r.score);

    const prev = bestPerKalshi.get(km.id);
    if (!prev || score > prev.score) bestPerKalshi.set(km.id, { score, km, pm });

    if (score >= threshold && scalarSignaturesCompatible(km.title, pm.title, km.sport_tag)) {
      candidates.push({ km, pm, score });
    }
  }

  for (const b of bestPerKalshi.values()) {
    topScores.push({ score: b.score, kalshi: b.km.title, poly: b.pm.title });
  }

  return assignGreedy(candidates, topScores, threshold, { matcher: "pgvector" });
}

// A Polymarket event carries several markets per game (moneyline, NRFI,
// ── Sports matching: join on the game, don't parse the title ───
//
// The title-regex approach broke silently and took the whole Sports tab
// with it. Kalshi changed its game-market wording:
//
//   stored Aug 11:  "Cincinnati vs Chicago WS Winner? — Chicago WS"
//   live   Aug 25:  "San Francisco wins — San Francisco"
//
// extractKalshiTeams() required "<A> vs <B> Winner?", so all 74 open
// MLB markets returned null and were skipped. Only the stale rows still
// sitting in `markets` parsed, which is why a fresh discovery run
// produced 66 pairs and 61 of them were for games played two weeks
// earlier.
//
// Both venues already publish the game as structured identifiers, so
// there is no need to read prose at all (see lib/sportsKeys.js):
//
//   Kalshi ticker  KXMLBGAME-26AUG271910MILNYM-NYM
//                             ^date    ^teams ^side
//   Poly    slug   mlb-mil-nym-2026-08-27
//
// Reduced to {date, unordered pair of team codes} these are the same
// key, so matching is an exact join: no similarity score, no 6-hour
// date window, and no 30-team alias map per league. On the live
// Aug 25-27 fixtures this joins 37 of 37 games.
//
// A market with no parseable key simply has no key and cannot join,
// which also closes the hole where a Polymarket futures market
// ("mlb-world-series-champion-2026", no date in the slug) could match a
// single game — datesCompatible() used to read a missing date as
// permission to pair.

// A Polymarket event carries several markets per game (moneyline, NRFI,
// spreads, totals). Only the moneyline is the same bet as Kalshi's
// "<team> wins".
function isMoneylineTitle(title) {
  const t = String(title || "").toLowerCase();
  return !/(inning|o\/u|over\/under|tied|score|spread|\(-|\(\+)/.test(t);
}

// A Polymarket game's two team names. The moneyline `outcomes` ARE the
// team names on a name-keyed league, which is what makes this possible
// without a second fetch.
function polyNameKey(pm) {
  const date = polyGameDate(pm.slug);
  if (!date) return null;
  let names = pm.outcomes;
  if (typeof names === "string") {
    try { names = JSON.parse(names); } catch { return null; }
  }
  if (!Array.isArray(names) || names.length !== 2) return null;
  const key = nameGameKey(date, names[0], names[1]);
  return key ? { key, date } : null;
}

// Both Kalshi sides of a game, grouped by event. Shared by the matcher
// and the .us fetch so the two cannot key the same game differently.
function kalshiNamesByEvent(rows) {
  const out = new Map();
  for (const km of rows || []) {
    const ev = kalshiEventOf(km.id);
    if (!ev || !km.side_label) continue;
    if (!out.has(ev)) out.set(ev, new Set());
    out.get(ev).add(km.side_label);
  }
  return out;
}

// The two team codes in a polymarket.com game slug, in slug order.
// Digits allowed: CFB codes carry them.
function comSlugCodes(slug) {
  const m = String(slug || "").match(/^(?:aec-)?[a-z0-9]+-([a-z0-9]+)-([a-z0-9]+)-\d{4}-\d{2}-\d{2}$/);
  return m ? [m[1], m[2]] : null;
}

// One Kalshi market plus the set of names seen across its event.
function kalshiNameKey(km, namesByEvent) {
  const date = kalshiGameDate(km.id);
  const ev = kalshiEventOf(km.id);
  if (!date || !ev) return null;
  const names = [...(namesByEvent.get(ev) || [])];
  // Exactly two sides, or this is not a head-to-head game market.
  if (names.length !== 2) return null;
  const key = nameGameKey(date, names[0], names[1]);
  return key ? { key, date, side: km.side_label } : null;
}

export function matchSportsMarkets(kalshiMarkets, polyMarkets, sportTag) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const nameKeyed = NAME_KEYED_LEAGUES.has(sportTag);

  const diagnostics = {
    kalshiRows: kalshiMarkets.length,
    polyRows: 0,
    kalshiKeyed: 0,
    polyKeyed: 0,
    pastGamesSkipped: 0,
    joined: 0,
    // The failure that hid this bug for two weeks. If a venue changes
    // its identifier format again, this goes to (near) zero while
    // everything else still looks healthy.
    kalshiKeyFailures: 0,
    sampleKeyFailures: [],
    unjoinedKalshiKeys: [],
  };

  // Index Polymarket by (game key, venue), preferring the moneyline
  // market. Keyed by venue as well as game because polymarket.com and
  // polymarket.us are different exchanges with different books, and a US
  // account can only trade the .us one — so a game should pair against
  // each venue that lists it rather than one of them winning.
  const polyByKey = new Map();
  for (const pm of polyMarkets) {
    if (pm.sport_tag !== sportTag) continue;
    diagnostics.polyRows++;
    const pk = nameKeyed ? polyNameKey(pm) : polyGameKey(pm.slug);
    if (!pk) continue;
    diagnostics.polyKeyed++;
    if (pk.date < todayIso) continue;

    const venue = pm.platform === POLY_US_PLATFORM ? POLY_US_PLATFORM : "polymarket";
    const mapKey = `${pk.key}|${venue}`;
    const existing = polyByKey.get(mapKey);
    const ml = m => (isMoneylineTitle(m.title) ? 1 : 0);
    // A re-listed .us game leaves its expired old row stored, and the old
    // name sorts first. The higher listing is the one that trades.
    if (!existing || ml(pm) > ml(existing)
        || (ml(pm) === ml(existing) && listingVersion(pm.slug) > listingVersion(existing.slug))) {
      polyByKey.set(mapKey, pm);
    }
  }

  // One pair per game. Kalshi lists a market per side and Polymarket
  // one two-outcome market, so both Kalshi sides key to the same game;
  // markets.js already resolves which Polymarket outcome a given side
  // refers to. Taking the lowest ticker keeps that choice deterministic
  // instead of dependent on row order.
  const bySide = new Map();
  // A name-keyed league needs BOTH teams to build a key, and a single
  // Kalshi market names only its own side — so the two sides are
  // regrouped by event first. Code-keyed leagues skip this entirely and
  // take the path they always took.
  const namesByEvent = nameKeyed ? kalshiNamesByEvent(kalshiMarkets) : null;
  for (const km of kalshiMarkets) {
    const kk = nameKeyed ? kalshiNameKey(km, namesByEvent) : kalshiGameKey(km.id);
    if (!kk) {
      diagnostics.kalshiKeyFailures++;
      if (diagnostics.sampleKeyFailures.length < 5) {
        diagnostics.sampleKeyFailures.push({ id: km.id, title: (km.title || "").slice(0, 60) });
      }
      continue;
    }
    diagnostics.kalshiKeyed++;
    if (kk.date < todayIso) { diagnostics.pastGamesSkipped++; continue; }

    const prev = bySide.get(kk.key);
    if (!prev || String(km.id) < String(prev.id)) bySide.set(kk.key, km);
  }

  const matched = [];
  diagnostics.joinedByVenue = {};

  // EXACT FIRST, EVERY GAME, BEFORE ANY RETRY.
  //
  // The one-day retry below is only sound against Polymarket rows that
  // no exact key wants. Interleaving the two passes would let an early
  // Kalshi row's retry claim the game a later row matches exactly —
  // which on a daily sport is Monday's ticket paired to Tuesday's book.
  const claimed = new Set();
  for (const [key] of bySide) {
    for (const venue of ["polymarket", POLY_US_PLATFORM]) {
      if (polyByKey.has(`${key}|${venue}`)) claimed.add(`${key}|${venue}`);
    }
  }

  const weekly = WEEKLY_LEAGUES.has(sportTag);
  diagnostics.joinedNextDay = 0;

  for (const [key, km] of bySide) {
    let any = false;
    for (const venue of ["polymarket", POLY_US_PLATFORM]) {
      let pm = polyByKey.get(`${key}|${venue}`);
      let nextDay = false;

      // Kalshi dates a game in US Eastern, Polymarket (for these
      // leagues) in UTC, so a prime-time kickoff lands a day apart —
      // see WEEKLY_LEAGUES. Only for a league that plays weekly, only
      // when the exact key found nothing, and only against a row no
      // exact key claims.
      if (!pm && weekly) {
        const alt = nextDayGameKey(key);
        const altMapKey = alt ? `${alt}|${venue}` : null;
        if (altMapKey && !claimed.has(altMapKey)) {
          pm = polyByKey.get(altMapKey);
          if (pm) { nextDay = true; claimed.add(altMapKey); }
        }
      }

      if (!pm) continue;
      any = true;
      diagnostics.joined++;
      if (nextDay) diagnostics.joinedNextDay++;
      diagnostics.joinedByVenue[venue] = (diagnostics.joinedByVenue[venue] || 0) + 1;
      matched.push({
        kalshi_id:     km.id,
        polymarket_id: pm.id,
        // An exact identifier join, not a similarity estimate.
        similarity:    1.0,
        created_at:    Math.floor(Date.now() / 1000),
      });
    }
    if (!any && diagnostics.unjoinedKalshiKeys.length < 10) {
      diagnostics.unjoinedKalshiKeys.push(key);
    }
  }

  return { newPairs: matched, matchDiagnostics: diagnostics };
}


// Kalshi's game markets are titled from one side only — "San Francisco
// wins" — which reads as a fragment in the UI and drops the matchup
// entirely. rules_primary states it in full:
//
//   "If San Francisco wins the Arizona vs San Francisco professional
//    baseball game originally scheduled for Aug 27, 2026 at 9:45 PM EDT..."
//
// so the display title can be rebuilt from it without a team-name table.
// Matching does not depend on this — that runs off the ticker — so a
// wording change here degrades the label, not the pairing.
function kalshiGameTitle(market) {
  const rules = String(market.rules_primary || "");
  const m = rules.match(
    /\bwins the\s+(.+?)\s+game\s+originally\s+scheduled\s+for\s+([A-Z][a-z]{2}\s+\d{1,2}),/i
  );
  if (!m) return null;
  // Trim the sport descriptor: "professional baseball", "Pro Basketball".
  const matchup = m[1].replace(/\s+(?:professional|pro)\s+\S+$/i, "").trim();
  if (!/\svs\s/i.test(matchup)) return null;
  // The date is part of the label, not decoration: a three-game series
  // produces three cards whose teams and sides are identical, and
  // without it they read as duplicated rows rather than three games.
  const side = market.yes_sub_title || market.title;
  const head = `${matchup} (${m[2]})`;
  return side ? `${head} — ${side}` : head;
}

// Kalshi's taker fee is quadratic in price and scaled by a per-series
// multiplier (0.5 on KXMLBGAME, absent-and-therefore-1 elsewhere). It
// lives on /series/<ticker>, not on the market, so it needs its own
// lookup — cached because it is static metadata and there are only a
// few dozen distinct series across everything we pair.
// Also the only source of the web URL's middle segment. Kalshi's market
// page is /markets/<series>/<event-slug>/<event-ticker>, and the
// event-slug is the SERIES title slugified — it appears on
// /series/<ticker> and nowhere on the market or the event. Verified
// against live pages: "Somaliland recognition" ->
// somaliland-recognition, "Professional Baseball Game" ->
// professional-baseball-game.
const seriesMetaCache = new Map();

function slugifySeriesTitle(title) {
  const t = String(title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return t || null;
}

// WHY A LOOKUP CAME BACK EMPTY, not just that it did.
//
// This returned silent nulls for every non-2xx, so a throttle and a
// genuinely unknown series were the same answer — the exact shape of
// bug that froze 79 politics series for 8.3 hours behind counters that
// all read healthy. The seed added in the fix above should have taken
// politics to near-zero fetches on its second run and took it from 600
// to 519, which is only explicable if most of those lookups return no
// slug; without a status breakdown that is a guess.
//
// A null slug is not cosmetic: markets.js falls back to a Kalshi
// SEARCH url without one, so a throttled series loses its direct link
// for every market under it.
const seriesMetaStatus = { ok: 0, noTitle: 0, notFound: 0, throttled: 0, serverError: 0, networkError: 0 };

// Modest, because this runs over hundreds of series inside a 300s
// budget that politics already spends 86s of. 429 and 5xx are worth
// another go; a 404 is a real answer and retrying it only burns time.
const SERIES_META_ATTEMPTS = 3;

async function seriesMeta(seriesTicker) {
  if (!seriesTicker) return { feeMultiplier: null, slug: null };
  if (seriesMetaCache.has(seriesTicker)) return seriesMetaCache.get(seriesTicker);

  let meta = { feeMultiplier: null, slug: null };
  for (let attempt = 0; attempt < SERIES_META_ATTEMPTS; attempt++) {
    const last = attempt === SERIES_META_ATTEMPTS - 1;
    let waitMs = 500 * Math.pow(2, attempt);
    try {
      const r = await fetch(
        `https://api.elections.kalshi.com/trade-api/v2/series/${encodeURIComponent(seriesTicker)}`
      );
      if (r.ok) {
        const d = await r.json();
        const m = d.series?.fee_multiplier;
        // A missing multiplier means the standard rate, i.e. 1 - not
        // "no fee". Defaulting it to 0 would price every Kalshi leg as
        // free and manufacture edges.
        let mult = m == null ? 1 : Number(m);
        if (!isFinite(mult)) mult = 1;
        const slug = slugifySeriesTitle(d.series?.title);
        // A 200 carrying no title is its own outcome: the series is
        // real, we simply cannot build a url for it, and no amount of
        // retrying changes that.
        if (slug) seriesMetaStatus.ok++; else seriesMetaStatus.noTitle++;
        meta = { feeMultiplier: mult, slug };
        break;
      }
      if (r.status !== 429 && r.status < 500) { seriesMetaStatus.notFound++; break; }
      if (r.status === 429) {
        // A rate limiter does not relent in 500ms — the same lesson
        // /api/refresh learned when widening its poll list drew 16
        // straight 429s.
        const retryAfter = Number(r.headers.get("retry-after"));
        waitMs = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 8000)
          : 1000 * Math.pow(2, attempt);
      }
      if (last) { (r.status === 429 ? seriesMetaStatus.throttled++ : seriesMetaStatus.serverError++); break; }
    } catch {
      // Leave nulls; fees treat null as 1, the url falls back to search.
      if (last) { seriesMetaStatus.networkError++; break; }
    }
    await new Promise(res => setTimeout(res, waitMs));
  }

  seriesMetaCache.set(seriesTicker, meta);
  return meta;
}

const num = v => (v == null || v === "" ? null : (isFinite(Number(v)) ? Number(v) : null));

// Attach each row's per-series fee multiplier. Done as a pass over the
// finished rows rather than inside the row builders so the /series
// lookups happen once per distinct series instead of once per market —
// KXMLBGAME alone is 74 markets behind one series.
// BOUNDED, because this is one HTTP call per distinct series and
// politics has 2,298 of them against economics' 793. Promise.all over
// that many is an unbounded burst at an API that rate-limits datacenter
// IPs — the same mistake /api/refresh already fixed once, where a
// widened poll list took 16 straight 429s.
const SERIES_META_CONCURRENCY = 8;
const seriesMetaStats = { series: 0, fromStore: 0, fetched: 0 };

// Every read that hit its row cap this request. A truncated read is a
// wrong answer wearing a short one's clothes; this is so no call site
// can hide one by not asking.
const truncatedReads = [];

// Where a fetch run actually spends its 300s. Guessing at that is how
// the politics timeout survived a day: every counter in the response
// looked healthy and none of them measured time.
function makeTimer() {
  const t = {};
  let last = Date.now();
  return {
    mark(name) { t[name] = (t[name] || 0) + (Date.now() - last); last = Date.now(); },
    get() { return t; },
  };
}

// What we already know, so a run does not re-ask Kalshi 2,298 times.
//
// `series_slug` and `fee_multiplier` are per-SERIES facts that we store
// on every market row, and they change roughly never — a series title
// is renamed about as often as the series is created. Politics carries
// 2,298 distinct series against economics' 793, so a cold run there is
// 2,298 HTTP calls to /series/<ticker> at an endpoint that rate-limits
// datacenter IPs, and that is where the 280s fetch timeout went.
//
// One paged select of three narrow columns replaces nearly all of them.
// It is keyed on a NON-NULL slug: a series we asked about and got
// nothing for is retried next run rather than cached as absent, so a
// series that was missing its slug heals instead of staying broken.
// Both values are taken from the SAME stored row, or a series could end
// up with one run's slug and another's fee multiplier.
async function storedSeriesMeta(sport) {
  const rows = await fetchAllRows(() => {
    let q = supabase.from("markets")
      .select("id, series_slug, fee_multiplier")
      .eq("platform", "kalshi")
      .not("series_slug", "is", null);
    if (sport && sport !== "all") q = q.eq("sport_tag", sport);
    return q;
  });
  const out = new Map();
  for (const r of rows || []) {
    const t = seriesTickerOf(r.id);
    if (t && !out.has(t)) out.set(t, { feeMultiplier: r.fee_multiplier ?? null, slug: r.series_slug });
  }
  return out;
}

async function attachKalshiSeriesMeta(rows, sport = "all") {
  const series = [...new Set(rows.map(r => String(r.id).split("-")[0]).filter(Boolean))];

  // A failure here must cost speed, not correctness: fall through to
  // asking Kalshi for everything, which is what this did before.
  let known = new Map();
  try { known = await storedSeriesMeta(sport); } catch { known = new Map(); }

  const metas = new Map();
  const toFetch = [];
  for (const t of series) {
    const k = known.get(t);
    if (k) metas.set(t, k);
    else toFetch.push(t);
  }

  // BOUNDED, because this is one HTTP call per distinct series against
  // an API that rate-limits datacenter IPs. Promise.all over 2,298 of
  // them is an unbounded burst — the same mistake /api/refresh already
  // fixed once.
  for (let i = 0; i < toFetch.length; i += SERIES_META_CONCURRENCY) {
    const chunk = toFetch.slice(i, i + SERIES_META_CONCURRENCY);
    for (const [t, m] of await Promise.all(chunk.map(async t => [t, await seriesMeta(t)]))) {
      metas.set(t, m);
    }
  }

  // ACCUMULATE, do not overwrite. Politics fetches TWO Kalshi
  // categories (Politics and Elections) and so calls this twice, and
  // assigning here meant the reported split was whichever category ran
  // last while `status` counted both — which is how a run reported 368
  // fetched beside 386 successes, a total larger than its own input.
  // Same class as the Set that collapsed 79 frozen series into one
  // null: a diagnostic that cannot represent N is worse than none.
  seriesMetaStats.series += series.length;
  seriesMetaStats.fromStore += series.length - toFetch.length;
  seriesMetaStats.fetched += toFetch.length;
  seriesMetaStats.status = { ...seriesMetaStatus };

  for (const r of rows) {
    const m = metas.get(String(r.id).split("-")[0]) || {};
    r.fee_multiplier = m.feeMultiplier ?? null;
    r.series_slug    = m.slug ?? null;
  }
  return rows;
}

// ── Fetch Kalshi markets ───────────────────────────────────────
const KALSHI_SERIES = [
  { ticker: "KXWCGAME",    sport: "soccer"   },
  { ticker: "KXNFLGAME",   sport: "nfl"      },
  // 250 open games in September against MLB's 106. Keyed by NAME, not
  // code — see NAME_KEYED_LEAGUES in lib/sportsKeys.js.
  { ticker: "KXNCAAFGAME", sport: "ncaaf"    },
  { ticker: "KXNBAGAME",   sport: "nba"      },
  { ticker: "KXNHLGAME",   sport: "nhl"      },
  { ticker: "KXMLBGAME",   sport: "mlb"      },
  { ticker: "KXBTC",       sport: "crypto"   },
  { ticker: "KXETH",       sport: "crypto"   },
  { ticker: "KXFED",       sport: "econ"     },
  { ticker: "KXCPI",       sport: "econ"     },
  { ticker: "KXRECESSION", sport: "econ"     },
  { ticker: "KXGDP",       sport: "econ"     },
  { ticker: "KXPRES",      sport: "politics" },
];

// ── Kalshi fetch by CATEGORY (politics/crypto) ─────────────────
//
// The hardcoded KALSHI_SERIES list works for sports and econ, where a
// handful of series covers the whole category. It does not generalize:
// Kalshi lists 2,248 politics series, of which our list had exactly one
// (KXPRES) — and that one is currently empty, so politics looked like a
// matching problem when it was really a fetching problem.
//
// Two API traps found the hard way:
//   - /markets?category=X ignores the filter and returns KXMVE parlay
//     junk, same as the undocumented default behaviour.
//   - /events?category=X ALSO ignores it — Crypto and Politics return
//     byte-identical results. Only /series?category=X actually filters.
//
// So: get the category's series tickers from /series, then paginate all
// open /events and keep the ones whose series_ticker is in that set.
// One pass covers any category and replaces per-series fan-out.
// What the last category sweep did, so a truncated one is visible.
//
// Kalshi has NO server-side category filter on /events. `?category=`
// is silently ignored — Economics, Crypto and a deliberately-invalid
// value return byte-identical pages — the same trap as polymarket.us's
// `seriesSlug` and polymarket.com's `tag=`. `?series_ticker=` IS real
// (an invalid one returns []), but Elections alone is 1,662 series, so
// per-series calls are far worse than paging. The sweep therefore
// stays client-side: page the exchange, keep what belongs to the
// category.
//
// Module-scoped is fine: a serverless invocation handles one request.
export const kalshiSweep = [];

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ONE pagination of the exchange per invocation, shared by every
// category in it.
//
// Each category used to page all 12,356 open events for itself, and
// `Promise.all` ran them CONCURRENTLY — econ fired an Economics sweep
// and a Financials sweep at the same rate-limited endpoint to fetch the
// same pages twice. Sharing one sequential pass halves the requests for
// econ and politics and removes the self-inflicted concurrency.
let openEventsOnce = null;

async function fetchAllOpenEvents(maxPages = 150) {
  const events = [];
  let cursor = null;
  let pages = 0;

  while (pages < maxPages) {
    const url = new URL("https://api.elections.kalshi.com/trade-api/v2/events");
    url.searchParams.set("status", "open");
    url.searchParams.set("limit", "200");
    url.searchParams.set("with_nested_markets", "true");
    if (cursor) url.searchParams.set("cursor", cursor);

    // A rejected page must never read as an exhausted cursor. The old
    // loop did `if (!r.ok) break` and then reported
    // `truncated: pages >= maxPages`, which is FALSE when the break came
    // from an error — so a sweep that died on page 3 was indistinguishable
    // from one that saw the whole exchange. Econ shipped 600 of 12,356
    // events that way and reported a clean run, which is how six KXGDP
    // markets kept a null resolution through a run that upserted 1,729.
    let page = null;
    let failure = null;
    for (let attempt = 0; attempt < 4 && !page; attempt++) {
      if (attempt) await sleep(500 * 2 ** attempt);
      try {
        const r = await fetch(url);
        if (r.ok) { page = await r.json(); break; }
        failure = `HTTP ${r.status}: ${(await r.text()).slice(0, 160)}`;
      } catch (e) {
        failure = e?.cause?.code || e?.message || String(e);
      }
    }

    if (!page) {
      return {
        events, pages, complete: false,
        failure: `page ${pages + 1} failed after 4 attempts — ${failure}`,
      };
    }

    pages++;
    for (const ev of page.events || []) events.push(ev);

    cursor = page.cursor;
    // An exhausted cursor is the ONLY clean end. Everything else is a
    // sweep that did not see the whole exchange, and says so.
    if (!cursor) return { events, pages, complete: true, failure: null };
  }

  return {
    events, pages, complete: false,
    failure: `page cap ${maxPages} reached with a cursor still open`,
  };
}

function openEvents() {
  if (!openEventsOnce) openEventsOnce = fetchAllOpenEvents();
  return openEventsOnce;
}

async function fetchKalshiByCategory(kalshiCategory, sportTag) {
  const sres = await fetch(
    `https://api.elections.kalshi.com/trade-api/v2/series?category=${encodeURIComponent(kalshiCategory)}`
  );
  if (!sres.ok) {
    kalshiSweep.push({
      category: kalshiCategory, pages: 0, complete: false,
      failure: `series list: HTTP ${sres.status}`,
      seriesInCategory: 0, eventsSeen: 0, marketsKept: 0, truncated: true,
    });
    return { markets: [], pages: 0, seriesInCategory: 0 };
  }
  const sdata = await sres.json();
  const tickers = new Set(
    (sdata.series || []).map(x => x.ticker).filter(Boolean)
  );
  if (!tickers.size) {
    kalshiSweep.push({
      category: kalshiCategory, pages: 0, complete: false,
      failure: "series list was empty",
      seriesInCategory: 0, eventsSeen: 0, marketsKept: 0, truncated: true,
    });
    return { markets: [], pages: 0, seriesInCategory: 0 };
  }

  const sweep = await openEvents();

  const out = [];
  for (const ev of sweep.events) {
    if (!tickers.has(ev.series_ticker)) continue;
    for (const m of ev.markets || []) {
      if (!m.ticker || m.ticker.startsWith("KXMVE") || !m.title) continue;
      out.push({
        id:             m.ticker,
        platform:       "kalshi",
        title:          kalshiGameTitle(m) ||
                        (m.yes_sub_title ? `${m.title} — ${m.yes_sub_title}` : m.title),
        yes_price:      m.yes_ask_dollars ? parseFloat(m.yes_ask_dollars) : null,
        no_price:       m.yes_ask_dollars ? 1 - parseFloat(m.yes_ask_dollars) : null,
        // TOTAL volume, not 24h. The other order understated every
        // Kalshi market by roughly sixty times: across KXFED's 98
        // markets, volume_24h_fp sums to 72k against volume_fp's
        // 4.29M. A market with 10,260 contracts traded and 6 of them
        // today rendered as "6".
        volume:         parseFloat(m.volume_fp || m.volume_24h_fp || 0),
        // The real books. yes_price above is the ask, which is what
        // v1 has always stored as though it were a mid.
        bid:            num(m.yes_bid_dollars),
        ask:            num(m.yes_ask_dollars),
        // Kalshi's NO side is its own book, not 1 - yes.
        no_bid:         num(m.no_bid_dollars),
        no_ask:         num(m.no_ask_dollars),
        bid_size:       num(m.yes_bid_size_fp),
        ask_size:       num(m.yes_ask_size_fp),
        close_time:     m.close_time || null,
        sport_tag:      sportTag,
        event_ticker:   m.event_ticker || ev.event_ticker || m.ticker,
        side_label:     m.yes_sub_title || null,
        slug:           null,
        outcomes:       null,
        outcome_prices: null,
        // What the market actually settles on. The title is not the
        // contract: "above $99,999.99" and "reach $100,000" are one
        // market reading as two, and "reach X by Dec 31" and "above X
        // AT Dec 31" are two reading as one.
        resolution:     m.rules_primary || null,
        updated_at:     Math.floor(Date.now() / 1000),
      });
    }
  }

  await attachKalshiSeriesMeta(out, sportTag);
  kalshiSweep.push({
    category: kalshiCategory,
    pages: sweep.pages,
    // The alarm, and it now has one meaning. `complete` is true only on
    // an exhausted cursor; a failed page and a hit page cap are both
    // false and both carry the reason.
    complete: sweep.complete,
    truncated: !sweep.complete,
    failure: sweep.failure,
    seriesInCategory: tickers.size,
    eventsSeen: sweep.events.length,
    marketsKept: out.length,
  });
  return { markets: out, pages: sweep.pages, seriesInCategory: tickers.size };
}

// Categories fetched by enumeration rather than a fixed series list.
// Categories enumerated from Kalshi's own series list rather than a
// hand-written ticker list.
//
// econ was four hardcoded series — KXFED, KXCPI, KXRECESSION, KXGDP —
// against Kalshi's 767-series Economics category. That is 0.5% of the
// catalogue, and it is the real reason econ had one pair: not "the
// venues do not overlap" (which is what I concluded and said), but that
// we were barely looking. Polymarket US alone lists Fed decisions,
// GDP growth, unemployment and payrolls, all of which Kalshi carries.
// A category here can map to SEVERAL Kalshi categories.
//
// Politics was "Politics" alone, and Kalshi files its races under a
// separate "Elections" category — 1,616 series including 218 Senate and
// 132 Governor ones. Polymarket US politics is overwhelmingly election
// winners (1,040 of its open events), so the one shape most likely to
// overlap was the one shape we never fetched:
//
//   Kalshi   SENATEMI  "Will Republicans win the Senate race in
//                       Michigan? — Mike Rogers"
//   Poly US  "Michigan Senate Election Winner — Mike Rogers (R)"
//
// This is the fourth time a "these venues do not overlap" conclusion in
// this project turned out to rest on a truncated fetch, after the .us
// listing sweep, the four-hardcoded-series econ fetch and the
// titleShort collapse. Check what the fetch asked for before believing
// what it did not return.
const KALSHI_CATEGORIES = {
  politics: ["Politics", "Elections"],
  crypto: ["Crypto"],
  econ: ["Economics", "Financials"],
};

// 12 pages of 200 is 2,400 markets behind one series — far past any
// game series, and bounded so a cursor that never terminates cannot
// spend the whole invocation on one league.
const KALSHI_DISCOVERY_MAX_PAGES = 12;
const kalshiPages = {};

async function fetchKalshiMarkets(sportFilter = "all") {
  // politics/crypto come from category enumeration, not the fixed
  // series list — see fetchKalshiByCategory for why.
  if (KALSHI_CATEGORIES[sportFilter]) {
    kalshiSweep.length = 0;
    openEventsOnce = null;
    const cats = KALSHI_CATEGORIES[sportFilter];
    // Sequential, not Promise.all. The two categories now share one
    // pagination of the exchange, but each still makes its own
    // series-list and per-series metadata calls, and firing those
    // concurrently is load this endpoint does not need.
    const results = [];
    for (const c of cats) results.push(await fetchKalshiByCategory(c, sportFilter));
    // Dedupe: a series listed under two categories would otherwise be
    // fetched twice and upserted twice.
    const byId = new Map();
    for (const r of results) for (const m of r.markets) byId.set(m.id, m);
    return [...byId.values()];
  }

  const series = sportFilter === "all"
    ? KALSHI_SERIES
    : KALSHI_SERIES.filter(s => s.sport === sportFilter);

  const results = await Promise.all(
    series.map(async ({ ticker, sport }) => {
      // A SERIES IS NOT ONE PAGE, and asking for one silently truncates
      // the league. This was `limit=100` with no cursor: KXNCAAFGAME
      // lists 500 open markets, so 400 never reached the matcher and
      // the join produced 32 pairs where the identifiers support 219.
      // MLB was quietly losing 6 of its 106 by the same rule.
      //
      // Capped, and the cap is REPORTED — see kalshiPages — because
      // "we read what there was" and "we stopped early" are the two
      // answers this bug turned on. Same lesson as the refresh job's
      // KXHOUSERACE truncation.
      const markets = [];
      let cursor = null;
      for (let page = 0; page < KALSHI_DISCOVERY_MAX_PAGES; page++) {
        let url = `https://api.elections.kalshi.com/trade-api/v2/markets` +
          `?status=open&limit=200&series_ticker=${ticker}`;
        if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
        const r = await fetch(url);
        if (!r.ok) break;
        const d = await r.json();
        const got = d.markets || [];
        markets.push(...got);
        cursor = d.cursor;
        if (!cursor || got.length === 0) break;
      }
      kalshiPages[ticker] = markets.length;
      return markets
        .filter(m => m.ticker && !m.ticker.startsWith("KXMVE") && m.title)
        .map(m => ({
          id:             m.ticker,
          platform:       "kalshi",
          title:          kalshiGameTitle(m) ||
                          (m.yes_sub_title ? `${m.title} — ${m.yes_sub_title}` : m.title),
          yes_price:      m.yes_ask_dollars ? parseFloat(m.yes_ask_dollars) : null,
          no_price:       m.yes_ask_dollars ? 1 - parseFloat(m.yes_ask_dollars) : null,
          // TOTAL volume, not 24h. The other order understated every
          // Kalshi market by roughly sixty times: across KXFED's 98
          // markets, volume_24h_fp sums to 72k against volume_fp's
          // 4.29M. A market with 10,260 contracts traded and 6 of them
          // today rendered as "6".
          volume:         parseFloat(m.volume_fp || m.volume_24h_fp || 0),
          // The real books. yes_price above is the ask, which is what
          // v1 has always stored as though it were a mid.
          bid:            num(m.yes_bid_dollars),
          ask:            num(m.yes_ask_dollars),
          // Kalshi's NO side is its own book, not 1 - yes.
          no_bid:         num(m.no_bid_dollars),
          no_ask:         num(m.no_ask_dollars),
          bid_size:       num(m.yes_bid_size_fp),
          ask_size:       num(m.yes_ask_size_fp),
          close_time:     m.close_time || null,
          sport_tag:      sport,
          event_ticker:   m.event_ticker || m.ticker,
          side_label:     m.yes_sub_title || null,
          slug:           null,
          outcomes:       null,
          outcome_prices: null,
          resolution:     m.rules_primary || null,
          updated_at:     Math.floor(Date.now() / 1000),
        }));
    })
  );
  return attachKalshiSeriesMeta(results.flat(), sportFilter);
}

// Both Polymarket exchanges. Reads that filter platform = 'polymarket'
// silently exclude polymarket_us, which is how 30 successfully fetched
// US game markets produced zero US pairs.
// Titles embedded per invocation. Sized so a run stays well inside
// Vercel's 300s ceiling with the fetch and match stages alongside it.
const EMBED_BATCH_LIMIT = 1200;

const POLY_PLATFORMS = ["polymarket", POLY_US_PLATFORM];

// ── Fetch Polymarket US game markets ───────────────────────────
//
// Games are not returned by any Polymarket US list endpoint — 1,200
// events paged from /v1/events contain zero of them — so they have to be
// requested by slug. The slug is `aec-<league>-<away>-<home>-<date>`,
// using the same team codes AND the same order as polymarket.com, so
// the .com rows we already fetched supply the order and no second alias
// table is needed.
//
// Two requests per game (metadata for the outcome order, /bbo for the
// book and depth), which is why this is scoped to the games Kalshi
// actually lists rather than sweeping a schedule.
export async function fetchPolymarketUsGames(kalshiRows, polyRows, sportTag) {
  // THIS PATH WAS ENTIRELY CODE-KEYED, so a name-keyed league produced
  // no US legs at all — not because .us lacks the games, but because
  // nothing here could name one. CFB is 219 pairs and every one of them
  // was polymarket.com only for this reason.
  const nameKeyed = NAME_KEYED_LEAGUES.has(sportTag);

  const orderByKey = new Map();
  for (const pm of polyRows || []) {
    // The .us slug reuses the .com team codes in the .com order, so the
    // codes come from the slug even when the KEY comes from names.
    const codes = comSlugCodes(pm.slug);
    const pk = nameKeyed ? polyNameKey(pm) : polyGameKey(pm.slug);
    if (!pk || !codes) continue;
    let names = null;
    if (nameKeyed) { try { names = [].concat(typeof pm.outcomes === "string" ? JSON.parse(pm.outcomes) : pm.outcomes); } catch { /* codes still work */ } }
    orderByKey.set(pk.key, { codes, names });
  }

  const wanted = new Map();
  const todayIso = new Date().toISOString().slice(0, 10);
  const namesByEvent = nameKeyed ? kalshiNamesByEvent(kalshiRows) : null;
  for (const km of kalshiRows || []) {
    const kk = nameKeyed ? kalshiNameKey(km, namesByEvent) : kalshiGameKey(km.id);
    if (!kk || kk.date < todayIso) continue;
    // .us dates a game in Eastern time, as Kalshi does; .com uses UTC, so a
    // prime-time NFL or college game sits a day later there. Only the slug
    // ORDER comes from .com, and the .us name is still built with Kalshi's
    // date. Without this no prime-time game was ever asked for.
    const com = orderByKey.get(kk.key)
      || (WEEKLY_LEAGUES.has(sportTag) ? orderByKey.get(nextDayGameKey(kk.key)) : null);
    if (!com) continue; // no .com listing, so no known slug order
    wanted.set(kk.key, { ...com, date: kk.date });
  }

  const out = [];
  const diagnostics = { requested: wanted.size, listed: 0, relisted: 0, notListed: 0 };

  // Sequential rather than parallel: this is a courtesy poll of a
  // venue's public gateway, not a race.
  for (const { codes, names, date } of wanted.values()) {
    const row = await fetchUsGameMarket(usLeagueFor(sportTag), codes, date, { nameKeyed, comNames: names });
    if (row) {
      out.push({ ...row, sport_tag: sportTag });
      diagnostics.listed++;
      if (listingVersion(row.slug) > 1) diagnostics.relisted++;
    }
    else diagnostics.notListed++;
  }

  return { markets: out, diagnostics };
}

// ── Fetch Polymarket markets ───────────────────────────────────
const POLY_TAGS = [
  { tag: "100350", sport: "soccer" },
  { tag: "745",    sport: "nba"    },
  { tag: "899",    sport: "nhl"    },
  { tag: "100381", sport: "mlb"    },
  { tag: "450",    sport: "nfl"    },
  // 100351 is the LIVE cfb tag. 636 ("college football") is a 2025
  // archive — 53 events, all closed but a futures market — and reading
  // it is how this league was wrongly written off as unlisted.
  { tag: "100351", sport: "ncaaf"  },
  { tag: "129",    sport: "econ"   }, // federal reserve
  { tag: "131",    sport: "econ"   }, // interest rates (rate-level questions, vs "federal reserve"'s hike-count ones)
  { tag: "101249", sport: "econ"   }, // Macro Inflation (CPI)
  { tag: "100201", sport: "econ"   }, // recession
  { tag: "370",    sport: "econ"   }, // GDP
  { tag: "21",     sport: "crypto"   }, // Crypto
  { tag: "1312",   sport: "crypto"   }, // Crypto Prices
  { tag: "2",      sport: "politics" }, // Politics
];

// Sports that use structured team matching (not embeddings). Also used
// below to scope a sports-only event filter: an event with more than a
// few markets is almost always a tournament-winner futures listing, not
// an individual game, which is a fair assumption for sports but not for
// everything else - a Fed decision, for instance, can legitimately have
// more than 4 rate-bucket outcomes. Non-sports tags skip that filter and
// let embedding similarity do the filtering instead.
const SPORTS_TAGS = new Set(["mlb", "nba", "nhl", "soccer", "nfl", "ncaaf"]);

async function fetchPolymarkets(sportFilter = "all") {
  const tags = sportFilter === "all"
    ? POLY_TAGS
    : POLY_TAGS.filter(t => t.sport === sportFilter);

  const results = await Promise.all(
    tags.map(async ({ tag, sport }) => {
      const events = [];
      let offset = 0;
      while (offset < 600) {
        const r = await fetch(
          `https://gamma-api.polymarket.com/events?active=true&closed=false&tag_id=${tag}&limit=50&offset=${offset}`
        );
        if (!r.ok) break;
        const data = await r.json();
        if (!Array.isArray(data) || !data.length) break;
        events.push(...data);
        if (data.length < 50) break;
        offset += 50;
      }

      return events
        .filter(e => {
          if (Array.isArray(e.teams)) return e.teams.length === 2;
          if (SPORTS_TAGS.has(sport)) return (e.markets || []).length <= 4;
          return true;
        })
        .flatMap(e => {
          const mktList = e.markets || [];
          const moneyline = mktList.filter(m => m.sportsMarketType === "moneyline");
          const toUse = moneyline.length > 0 ? moneyline : mktList;
          return toUse.map(m => {
            let yes_price = null;
            let no_price = null;
            try {
              const prices = JSON.parse(m.outcomePrices || "[]");
              yes_price = prices[0] != null ? parseFloat(prices[0]) : null;
              no_price  = prices[1] != null ? parseFloat(prices[1]) : null;
            } catch { /* ignore */ }
            return {
              id:             m.id,
              platform:       "polymarket",
              title:          m.question || e.title || "",
              yes_price,
              no_price,
              volume:         parseFloat(m.volumeNum || m.volume || 0),
              // Polymarket quotes one book per market, on outcome 0.
              // The other outcome is its exact complement in a binary
              // CLOB, so it is derived at read time rather than stored
              // twice — see lib/fees.js complementBook.
              bid:            num(m.bestBid),
              ask:            num(m.bestAsk),
              // {rate, exponent, takerOnly, rebateRate}. Null when the
              // market predates fees or has them disabled, which the
              // fee model reads as genuinely zero.
              fee_schedule:   m.feesEnabled && m.feeSchedule ? m.feeSchedule : null,
              close_time:     null,
              sport_tag:      sport,
              slug:           e.slug || m.slug || null,
              event_ticker:   null,
              side_label:     m.groupItemTitle || null,
              outcomes:       m.outcomes || null,
              outcome_prices: m.outcomePrices || null,
              // Gamma's name for the same thing Kalshi calls
              // rules_primary. Stored in one venue-neutral column so
              // the card can put them side by side.
              resolution:     m.description || null,
              updated_at:     Math.floor(Date.now() / 1000),
            };
          });
        });
    })
  );
  return results.flat();
}

// Delete every pair whose Kalshi side is in `kalshiIds`, in chunks.
//
// PostgREST puts .in() values in the query string, so one call with the
// 1,774 Kalshi ids politics now has builds a ~40KB URL and the request
// dies before it reaches the table. supabase-js returns that as an
// unchecked error object, and the call sites ignored it, so clearing
// looked like it worked: a re-match at a corrected threshold wrote its
// new pairs and left every stale wrong one in place. That is why the
// live site kept showing "Trump buy Greenland" against "Trump visit
// Greenland by December 31" long after the run that should have
// removed it.
//
// Chunked so the URL stays short, and errors are returned rather than
// swallowed.
async function clearPairsForKalshiIds(kalshiIds) {
  const errors = [];
  let cleared = 0;
  for (let i = 0; i < kalshiIds.length; i += 200) {
    const chunk = kalshiIds.slice(i, i + 200);
    const { error, count } = await supabase
      .from("pairs")
      .delete({ count: "exact" })
      .in("kalshi_id", chunk);
    if (error) errors.push(`clearPairs: ${error.message || JSON.stringify(error)}`);
    else cleared += count || 0;
  }
  return { cleared, errors };
}

// ── Main handler ───────────────────────────────────────────────
// The discovery job itself, separated from the route.
//
// WHY IT MOVED. discover-markets.yml curled /api/embed twice per
// category plus /api/prune, and politics alone spends 86-109s of that.
// Measured 2026-09-07 that was the second largest consumer of the Hobby
// plan's 4 Fluid Active CPU-hours a month, after the price refresh —
// and like that job, nothing about reading two venues, calling Voyage
// and writing Supabase needs a serverless function.
//
// The route is KEPT so the endpoints stay hittable by hand (see the
// "Hitting the routes by hand" section in CLAUDE.md), and both callers
// run this same function, so the scheduled job and a manual poke cannot
// drift. Same shape as lib/refreshPrices.js.
//
// Returns { status, body } rather than writing a response, so the route
// maps it to HTTP and the runner reads the body directly.
export async function runEmbed(params = {}) {
  const q = params;
  const __r = (status, body) => ({ status, body });

  // Module scope survives a warm serverless container, so counters that
  // accumulate within a request would double across two. Reset at the
  // door rather than at each call site, which is what let them be
  // overwritten instead of summed in the first place.
  seriesMetaStats.series = 0;
  seriesMetaStats.fromStore = 0;
  seriesMetaStats.fetched = 0;
  for (const k of Object.keys(seriesMetaStatus)) seriesMetaStatus[k] = 0;
  truncatedReads.length = 0;

  const force     = q.force     === "1";
  const matchOnly = q.matchonly === "1";
  // Fetch, store and embed, then stop before matching.
  //
  // A politics discovery run cannot fit fetch + embed + match inside
  // Vercel's 300s ceiling: matching that category alone takes over two
  // minutes, and the run returned no body at all. Splitting the two
  // halves across invocations is what makes the category rebuildable -
  // `?fetchonly=1` then `?matchonly=1`, which is exactly what
  // discover-markets.yml now does.
  const fetchOnly = q.fetchonly === "1";
  // Inspect a threshold/gate change without touching the pairs table.
  // Iterating on thresholds against the live table once wrote 71 wrong
  // crypto pairs to production before they could be reviewed; matchonly
  // deletes and rewrites by default, so "just looking" needs its own flag.
  const dryRun   = q.dry       === "1";
  const sport     = q.sport || "all";
  // Per-category similarity floor.
  //
  // 0.78 suits econ, where extractNumericClaim() carries most of the
  // precision and similarity only has to generate candidates. Politics
  // and crypto have NO numeric claim in most titles, so that gate is
  // inert and embedding score is the only thing deciding — and embeddings
  // do not distinguish "buy Greenland" from "visit Greenland", "nuclear
  // deal" from "declare war", or "receive a pardon" from "charged".
  //
  // Politics sat at 0.94 for exactly that reason, and the comment below
  // called it "a blunt instrument standing in for a missing gate". The
  // gate now exists: politicalActs() and properNames() in
  // lib/v2/claims.js reject same-person-different-act ("Newsom ARRESTED"
  // vs "Newsom ANNOUNCES a run", 0.882) and different-person-same-act
  // ("pardon Matt Borges" vs "pardon Antoine Massey", 0.871), and
  // "next"/"first" now count as superlatives so an exclusive race no
  // longer pairs with an independent claim.
  //
  // So the floor comes down to 0.86, where 95 candidates become 68 after
  // the gates and 65 of those read correct by hand - against 14 pairs at
  // 0.94. The three survivors that are wrong are arity and direction
  // problems ("Kim Jong-Un visits the US" vs "Trump visits North Korea")
  // that no regex here can see.
  //
  // The old note, kept because it is still the right principle: a floor
  // buys precision by discarding real matches that happen to be worded
  // differently. The real fix is a claim gate that understands
  // predicates and deadlines — see docs/architecture-v2.md.
  // Per-category similarity floors. Politics titles are near-verbatim
  // across venues when they match at all, so 0.94 is where the noise
  // stops. Crypto sits lower because Kalshi phrases every strike as
  // "<COIN> trimmed mean be above $X" against Polymarket's "Will <Coin>
  // reach $X" — real matches land around 0.91-0.93, and the dollar-strike
  // and deadline gates, not the score, are what reject the near-misses.
  // Below 0.90 the "positive return in 2026" family starts pairing with
  // unrelated strike markets, which no current gate catches.
  // Crypto drops to 0.88 now that strikePresenceCompatible exists. The
  // floor sat at 0.90 to keep out Kalshi's "positive return in 2026"
  // family, which carries no threshold and so passed every gate — that
  // family is now rejected on claim asymmetry rather than on score.
  // 0.88 is what the real matches need: the genuine Kalshi/Polymarket US
  // overlap, "above $199,999.99" against "above $200,000 in 2026",
  // scores 0.890 and was missing the cut by a hundredth.
  // Econ's 0.78 was set when the category was four hardcoded Kalshi
  // series and one pair. Against the full 2,208-market catalogue every
  // verified-correct pair scores 0.835 or better, and three audit
  // rounds found nothing but wrong pairs below 0.83 - each one a claim
  // shape no gate yet read (a bare index level, a regime label, a
  // number-first bucket). The floor is defence in depth behind the
  // gates, not a substitute: the worst pairs found here scored 0.924
  // and 0.869, well above any floor worth setting. Revisit if a
  // verified match ever turns up under it.
  const CATEGORY_THRESHOLDS = { politics: 0.86, crypto: 0.88, econ: 0.81 };
  const THRESHOLD = parseFloat(
    q.threshold || CATEGORY_THRESHOLDS[sport] || "0.78"
  );

  // ?explain=<kalshiId> — why did this market not pair?
  //
  // Search is the review queue, and "9 markets, 0 matched" does not say
  // which of the three things happened: the score was under the floor,
  // a gate rejected it, or a better-scoring Kalshi row took the
  // counterparty. This reads ONE Kalshi row against its category's
  // Polymarket rows and reports score and gate verdict per candidate.
  //
  // Writes nothing, and reads one row on the Kalshi side, so it answers
  // in seconds where a full politics matchonly does not fit in Vercel's
  // 300s ceiling at all.
  const explainId = q.explain;
  if (explainId) {
    const { data: kRows, error: kErr } = await supabase
      .from("markets").select("id, title, sport_tag, embedding_v")
      .eq("id", explainId).limit(1);
    if (kErr) return __r(500, { error: `kalshi read failed: ${kErr.message}` });
    const km = (kRows || [])[0];
    if (!km) return __r(404, { error: `no market with id ${explainId}` });
    if (!km.embedding_v) {
      return __r(200, {
        explain: explainId, kalshi: km.title, sportTag: km.sport_tag,
        // Not a matcher failure: an unembedded row was never a candidate.
        // The series gate in lib/embedGate.js is the usual reason.
        error: "this market has no embedding_v, so it was never a match candidate",
      });
    }
    const polyErrors = [];
    const polyRows = await fetchAllRows(() => supabase
      .from("markets").select("id, title, sport_tag, embedding_v")
      .eq("sport_tag", km.sport_tag)
      .in("platform", POLY_PLATFORMS).not("embedding_v", "is", null),
      { errors: polyErrors });
    const limit = Math.min(parseInt(q.top, 10) || 10, 50);
    return __r(200, {
      ...explainKalshiRow(km, polyRows, THRESHOLD, limit),
      readErrors: polyErrors,
    });
  }

  try {
    if (matchOnly) {
      // MATCH-ONLY MODE: re-run matching on already-stored markets
      const sportFilter = sport === "all" ? null : sport;

      const buildKalshi = () => {
        let q = supabase
          .from("markets")
          .select("id, title, sport_tag, embedding_v, side_label, close_time")
          .eq("platform", "kalshi");
        if (sportFilter) q = q.eq("sport_tag", sportFilter);
        return q;
      };
      // Real errors, not a hardcoded null. `readErrors` was declared as
      // `const kalshiReadError = null` and could therefore never report
      // anything, which is what let a silently-failing read look like an
      // empty category.
      const readErrors = [];
      const kalshiDb = await fetchAllRows(buildKalshi, { errors: readErrors });

      // Scope by sport_tag like the Kalshi query above - an unscoped
      // select silently caps at Supabase's default 1000-row limit, which
      // can truncate before reaching the requested category's rows at
      // all as the table grows across more sports/categories.
      const buildPoly = () => {
        let q = supabase
          .from("markets")
          .select("id, platform, title, sport_tag, embedding_v, side_label, outcomes, outcome_prices, slug")
          .in("platform", POLY_PLATFORMS);
        if (sportFilter) q = q.eq("sport_tag", sportFilter);
        return q;
      };
      const polyDb = await fetchAllRows(buildPoly, { errors: readErrors });

      let clearResult = { cleared: 0, errors: [] };
      let newPairs = [];
      let matchDiagnostics = null;

      if (sportFilter && SPORTS_TAGS.has(sportFilter)) {
        // Use structured team-name matching for sports
        const sportResult = matchSportsMarkets(kalshiDb || [], polyDb || [], sportFilter);
        newPairs = sportResult.newPairs;
        matchDiagnostics = sportResult.matchDiagnostics;
      } else {
        // pgvector first: the database compares the vectors and returns
        // only ids and scores, so the ~20KB-a-row embeddings never cross
        // the wire. Falls back to the JS matcher when migration 0007 has
        // not been run.
        // p_top_k is a RECALL knob, not a performance one: only each
        // Kalshi row's k nearest Polymarket rows are ever candidates, so
        // if the gate rejects all k, a valid k+1 is never seen. At k=10
        // crypto found 21 pairs against the JavaScript matcher's 23.
        // Exposed so it can be swept against the JS result rather than
        // guessed at.
        const topK = Math.min(Math.max(parseInt(q.topk || "10", 10) || 10, 1), 100);

        // OFF BY DEFAULT — opt in with ?matcher=sql.
        //
        // match_candidates is CORRECT: at k=40 it reproduces the JS
        // matcher's 23 crypto pairs exactly, same pairs and not merely
        // the same count. It is also far slower, and the reason is this
        // file's own paging: .range() on an RPC does not paginate a
        // cached result, it RE-EXECUTES the function for every page. So
        // crypto costs four full k-NN sweeps and takes 88s where the
        // JavaScript matcher takes seconds; politics at k=40 would be 72
        // sweeps and blows past even a 120s statement_timeout, leaving
        // every run to wait out the timeout before falling back.
        //
        // Enabling it would trade a fast correct path for a slow one, so
        // it stays off until the shape changes: push the score floor into
        // the RPC so a category's candidates fit in a single page, and
        // confirm with EXPLAIN that the HNSW indexes are actually being
        // used — 323 index probes should be milliseconds, not 22s, which
        // suggests they are not.
        //
        // The storage win from 0007 is independent and already banked:
        // vector(1024) is ~4KB against ~20KB of JSON.
        const useSql = q.matcher === "sql";
        const db = (sportFilter && useSql) ? await candidatesFromDb(sportFilter, topK) : null;

        if (db && db.rows) {
          const byId = new Map();
          for (const m of [...(kalshiDb || []), ...(polyDb || [])]) byId.set(String(m.id), m);
          const result = matchFromDbCandidates(db.rows, byId, THRESHOLD);
          newPairs = result.newPairs;
          matchDiagnostics = { ...result.matchDiagnostics, dbCandidates: db.rows.length, topK };
        } else {
          const result = matchNonSportsMarkets(kalshiDb, polyDb, THRESHOLD);
          newPairs = result.newPairs;
          matchDiagnostics = {
            ...result.matchDiagnostics,
            ...(db && db.error ? { rpcError: db.error } : {}),
          };
        }
      }

      // Clear immediately before the write, never before the match.
      // Matching politics takes over two minutes; clearing first left
      // the live tab with no pairs for that whole window, and
      // permanently if the run died in it.
      if (dryRun) {
        // skip: dry runs must leave the pairs table exactly as they found it
      } else if (sportFilter) {
        const kalshiIds = (kalshiDb || []).map(m => m.id);
        if (kalshiIds.length > 0) {
          clearResult = await clearPairsForKalshiIds(kalshiIds);
        }
      } else if (force) {
        const { error } = await supabase.from("pairs").delete().neq("id", 0);
        if (error) clearResult.errors.push(`clearPairs(all): ${error.message}`);
      }

      const pairsUpsert = (newPairs.length > 0 && !dryRun)
        ? await upsertRows("pairs", newPairs, "kalshi_id,polymarket_id")
        : { count: 0, errors: [] };

      const { count } = await supabase
        .from("pairs")
        .select("*", { count: "exact", head: true });

      return __r(200, {
        mode:        dryRun ? "match-only (dry)" : "match-only",
        dryRun,
        sport,
        newPairs:    newPairs.length,
        totalPairs:  count || 0,
        kalshiCount: (kalshiDb || []).length,
        polyCount:   (polyDb || []).length,
        pairsUpserted: pairsUpsert.count,
        pairsCleared: clearResult.cleared,
        pairsErrors: [...clearResult.errors, ...pairsUpsert.errors].slice(0, 5),
        readErrors,
        ...(matchDiagnostics ? { matchDiagnostics } : {}),
      });
    }

    // NORMAL MODE: fetch markets, store in Supabase, then match
    const timer = makeTimer();
    const [kalshiRaw, polyRaw] = await Promise.all([
      fetchKalshiMarkets(sport),
      fetchPolymarkets(sport),
    ]);
    timer.mark("venueFetch");

    // ── A sport with no Kalshi side is not ingested ────────────────
    //
    // Soccer stored 9,646 Polymarket rows on every run and produced
    // ZERO pairs, because `KXWCGAME` — the only soccer series wired up
    // — has no open markets and the leagues that do (KXMLSGAME,
    // KXEPLGAME, KXLALIGAGAME, KXSERIEAGAME) are three-way and
    // unmatched by the two-team join. A fifth of the catalogue was
    // paying storage against a side that does not exist.
    //
    // The rule is general rather than a soccer special case, so NHL
    // out of season costs nothing either and BOTH resume on their own
    // the day Kalshi lists a game: sports are matched by an exact join
    // on the game identifier, so a Polymarket row with no Kalshi
    // counterpart is not a candidate for anything. That is what makes
    // this safe HERE and wrong for the non-sports categories, where the
    // unpaired rows ARE the pool the embedding matcher draws from.
    //
    // Skipping is not deleting: the rows already stored keep their
    // titles and stay searchable, they simply stop having `updated_at`
    // refreshed — so /api/prune reclaims them on the "not seen in 14
    // days" rule that already exists, rather than this route deleting
    // anything.
    const kalshiSportTags = new Set(kalshiRaw.map(r => r.sport_tag));
    const droppedNoKalshiSide = {};
    const polyKept = polyRaw.filter(r => {
      if (!SPORTS_TAGS.has(r.sport_tag) || kalshiSportTags.has(r.sport_tag)) return true;
      droppedNoKalshiSide[r.sport_tag] = (droppedNoKalshiSide[r.sport_tag] || 0) + 1;
      return false;
    });

    // Polymarket US is a separate exchange with its own books, and a US
    // account can only trade that one — so its games are fetched
    // alongside .com's rather than instead of them, and each game pairs
    // against whichever venues list it.
    let usGames = { markets: [], diagnostics: null };
    if (SPORTS_TAGS.has(sport)) {
      usGames = await fetchPolymarketUsGames(kalshiRaw, polyKept, sport);
    } else if (sport !== "all") {
      // Non-sports US markets DO come back from the list endpoints, so
      // these arrive in bulk rather than one slug at a time. They are
      // where a tradeable edge would actually show up for a US account:
      // every non-sports pair the site has surfaced so far sits on
      // polymarket.com, which a US trader cannot touch.
      const us = await fetchPolymarketUs();
      // The event slug is what makes a .us web link work, and it lives
      // only on the events listing. A failure here costs links, not
      // markets, so it must never take the fetch down with it.
      let eventSlugs = new Map();
      try { eventSlugs = await fetchUsEventSlugs(); } catch { /* links degrade to the market slug */ }
      const rows = us.markets
        .map(m => toMarketRow(m, eventSlugs.get(String(m.slug)) || null))
        .filter(r => r && r.sport_tag === sport);
      // A truncated .us fetch is a WRONG answer, not a short one: every
      // market past the cut reads as "this venue does not list it",
      // which is the mistake that once had this file concluding the two
      // venues do not overlap outside sports. Route it into
      // truncatedReads so the run FAILS rather than reporting a smaller
      // catalogue as a complete one.
      if (us.truncated) truncatedReads.push(us.truncated);
      usGames = {
        markets: rows,
        diagnostics: {
          fetched: us.markets.length,
          forCategory: rows.length,
          pagesRead: us.pagesRead ?? null,
          duplicatesDropped: us.duplicatesDropped ?? null,
          truncated: us.truncated || null,
          errors: us.errors.slice(0, 3),
        },
      };
    }

    const allMarkets = [...kalshiRaw, ...polyKept, ...usGames.markets];

    // Find markets not yet in Supabase
    // Paged. As a plain select this capped at 1000 ids, so every market
    // beyond the first thousand looked new on every run — re-embedding
    // the entire catalogue each time (thousands of needless Voyage
    // calls) and growing the table without bound.
    // "Already embedded", not "already stored". Keying off mere
    // existence meant a row stored by one run and embedded by none
    // stayed unembedded forever: the next run saw the id, skipped it,
    // and the matcher — which reads only rows with an embedding — never
    // saw it. That is exactly what happened to the 257 Polymarket US
    // politics and econ markets, which were ingested and then invisible.
    //
    // Selecting on embedding IS NOT NULL makes the set mean what the
    // filter below assumes, and re-embeds anything that lost or never
    // got one. Sports rows are excluded regardless, so they do not churn.
    //
    // NOT SCOPED BY sport_tag, AND THAT WAS TRIED AND IS WRONG.
    //
    // An embedding belongs to an (id, title). A row's CATEGORY has
    // nothing to do with whether its vector is valid, and scoping this
    // read by it made a market invisible here whenever the category it
    // is stored under differs from the one being fetched. Kalshi files
    // its crypto series under Financials, which the econ run sweeps —
    // so rows stored as `crypto` came back as never-embedded under
    // `econ`, every run, forever. Measured: econ asked for 76
    // embeddings of which 73 already had vectors.
    //
    // That scoping was a fix for the wrong thing. The original bug was
    // that this read TRUNCATED SILENTLY at fetchAllRows' row cap, so
    // every market past it looked never-embedded and was bought again —
    // politics burning 1,200 Voyage calls a run while `embedRemaining`
    // wandered 4233 -> 3692 -> 4384 instead of falling. The cure for a
    // silent truncation is to stop truncating and to say so when it
    // happens, not to read less and hope.
    //
    // So: read every embedded row, keyset-paged so no row can fall
    // between two pages, with a cap set above the whole catalogue and a
    // loud report if it is ever reached.
    const existingErrors = [];
    const existing = await fetchAllRows(
      () => supabase.from("markets").select("id, title").not("embedding_v", "is", null),
      // The non-sports catalogue is ~81,000 rows and growing; this is
      // headroom, not a guess at the size, and hitting it now fails the
      // run rather than quietly re-embedding the tail.
      { errors: existingErrors, maxRows: 250000 },
    );
    const embeddedTitles = new Map((existing || []).map(r => [r.id, r.title]));
    // An embedding belongs to a TITLE, so a row whose title changed has
    // a stale one. Keying only on id meant a corrected title kept the
    // vector built from the wrong text: when polymarket.us titles gained
    // their side labels, every affected row would have gone on matching
    // as the strikeless parent it used to be, and the fix would have
    // looked like it had not worked.
    //
    // The comparison is what makes that self-correcting rather than
    // something to remember to pass ?force=1 for -- which on politics
    // means re-embedding ~11k rows to fix a few thousand.
    const needsEmbedding = m =>
      !embeddedTitles.has(m.id) || embeddedTitles.get(m.id) !== m.title;

    // ── One chance per Kalshi series ────────────────────────────────
    //
    // Kalshi's econ catalogue is 14,760 markets against Polymarket's
    // 342, so at most 342 Kalshi rows can EVER be paired and the rest
    // are vectors bought to be compared against nothing. At a flat 4KB
    // of pgvector each — float arrays are high-entropy, so TOAST
    // compresses them to nothing — that is the tier filling up with
    // markets that cannot match.
    //
    // The rule is evidence, not taxonomy: a series is embedded in full
    // the first time it is seen, and after that only if it has actually
    // produced a pair. A series that had its chance and matched nothing
    // stops consuming quota as it lists new strikes and periods.
    //
    // TAXONOMY WAS TRIED FIRST AND IS WRONG. Excluding Kalshi's
    // Financials category looks obvious — it is 10,772 markets of S&P
    // and Treasury and Nasdaq and FX ladders — but KXIPOOPENAI and
    // KXIPOANTHROPIC live there too and are 4 of the 21 econ pairs the
    // site currently shows. The waste is also a LONG TAIL: ~1,050
    // series of roughly ten markets each, one per listed company, which
    // no hand-written list can track. Guessing the shape of what
    // matches is what this rule avoids having to do.
    //
    // Skipping is not deleting: an already-embedded row keeps its
    // vector, and the market is still fetched, stored and searchable.
    // Search reads titles, so nothing disappears from the catalogue —
    // the series simply stops being a MATCH candidate.
    //
    // ?reprobe=1 ignores the gate for one run. That is the way back in
    // when Polymarket adds coverage for something Kalshi already lists:
    // the series gets a fresh full chance and, if it pairs, is proven
    // from then on.
    const gateOff = q.reprobe === "1" || force;

    // Every stored pair, read once for two consumers: the series gate
    // below and the resolution scoping further down. Paged, for the
    // same reason every other read here is: the 1000-row server-side
    // cap. `id` is selected only so the keyset pager has something to
    // seek on.
    const pairsReadErrors = [];
    const pairRows = await fetchAllRows(() => supabase
      .from("pairs").select("id, kalshi_id, polymarket_id"), { errors: pairsReadErrors });

    let seriesGate = { proven: new Set(), tried: new Set() };
    if (!gateOff) {
      // Series that have produced a pair.
      seriesGate = buildSeriesGate({
        pairKalshiIds: (pairRows || []).map(r => r.kalshi_id),
        // Costs no extra query — the embedded set was already read above.
        embeddedIds: [...embeddedTitles.keys()],
      });
    }

    // Resolution text only where get_pairs can show it — see
    // scopeResolution in lib/discoverWrites.js for the daily churn this
    // stops. Done BEFORE the embed selection so the embedding write,
    // which carries the whole row, cannot put the text back either.
    const pairedIds = new Set();
    for (const p of pairRows || []) {
      pairedIds.add(String(p.kalshi_id));
      pairedIds.add(String(p.polymarket_id));
    }
    const resolutionScope = scopeResolution(allMarkets, {
      pairedIds, sportsTags: SPORTS_TAGS, pairsReadFailed: pairsReadErrors.length > 0,
    });
    const rowsToStore = resolutionScope.rows;

    const embedGateSkips = new Map();
    const seriesAllowed = m => {
      if (gateOff) return true;
      if (allowEmbed(m.id, seriesGate)) return true;
      const t = String(m.id).split("-")[0];
      embedGateSkips.set(t, (embedGateSkips.get(t) || 0) + 1);
      return false;
    };

    const eligibleBeforeGate = force
      ? rowsToStore.filter(m => !SPORTS_TAGS.has(m.sport_tag))
      : rowsToStore.filter(m => needsEmbedding(m) && !SPORTS_TAGS.has(m.sport_tag));
    const eligible = eligibleBeforeGate.filter(seriesAllowed);

    // Cap the work per invocation. Vercel kills a function at 300s, and
    // reading polymarket.us side labels changed the title of roughly
    // 5,000 politics markets at once - every one of them needing a new
    // vector. The whole run died, which meant the category could not be
    // rebuilt at all rather than being rebuilt slowly.
    //
    // Embedded rows drop out of `needsEmbedding` next time, so repeated
    // calls converge and `embedRemaining` says how many are left.
    // Matching still runs on whatever IS embedded: a row without a
    // vector is simply not a candidate yet, which is a smaller and much
    // more visible failure than a 300s timeout.
    const embedLimit = Math.max(1, parseInt(q.embedLimit, 10) || EMBED_BATCH_LIMIT);
    const toEmbed = eligible.slice(0, embedLimit);
    const embedRemaining = eligible.length - toEmbed.length;

    // What the series gate held back, and why it can be trusted.
    //
    // A gate that cannot be seen is how silent data loss happens in this
    // codebase — every counter here exists because something was wrong
    // and invisible. `skippedSeries` names the biggest offenders rather
    // than only counting them, so a series that should be matching is
    // recognisable by name instead of hiding inside a total.
    const embedGate = gateOff ? { enabled: false } : {
      enabled: true,
      skipped: eligibleBeforeGate.length - eligible.length,
      seriesProven: seriesGate.proven.size,
      seriesTried: seriesGate.tried.size,
      skippedSeries: [...embedGateSkips.entries()]
        .sort((a, b) => b[1] - a[1]).slice(0, 20)
        .map(([ticker, n]) => `${ticker}:${n}`),
    };

    // Upsert all markets. Deliberately not touching `embedding` here -
    // omitting the key from the payload leaves it untouched for rows
    // that already have one, instead of wiping every existing embedding
    // on every non-force run. The follow-up embedding upsert below sets
    // it for whichever rows are actually being (re-)embedded this run.
    timer.mark("shape");

    // ── CONFIRM BEFORE SPENDING ─────────────────────────────────────
    //
    // Voyage is the only thing this project pays per row for, and the
    // decision to spend rode entirely on one big unscoped read. When
    // that read silently truncated at its row cap, every market past
    // the cap looked never-embedded and was bought AGAIN, every run,
    // for as long as the catalogue was over 60,000 rows. Politics spent
    // 1,200 embeddings a run on rows it already had and reported
    // `embedded: 1200` as if that were work.
    //
    // So re-ask, about exactly the rows we are about to pay for and
    // nothing else. That is one chunked select of two narrow columns
    // against at most `embedLimit` ids — cheap next to the call it
    // guards — and it is scoped by ID, so it cannot be truncated by a
    // cap the way the read it is checking was.
    //
    // This is deliberately a SECOND opinion rather than a replacement:
    // needsEmbedding still does the work, and a disagreement between
    // the two is the alarm. In steady state `alreadyEmbedded` is 0.
    //
    // IT RUNS BEFORE THE MARKETS UPSERT, and storeThenEmbed owns that
    // order. It used to run after, and the upsert writes `title` — so
    // every row whose title had changed read as "already embedded"
    // against the title just written, kept the vector of its OLD title
    // for good, and failed the run daily. lib/discoverWrites.js has
    // the measured detail.
    const embedStage = await storeThenEmbed({
      rows: rowsToStore,
      toEmbed,
      force,
      readStoredEmbedded: ids => supabase
        .from("markets").select("id, title")
        .not("embedding_v", "is", null).in("id", ids),
      writeMarkets: rows => upsertRows("markets", rows, "id"),
      embedAndWrite: async confirmed => {
        const embeddings = await embedTitles(confirmed.map(m => m.title));
        // Keep the full row (already in memory from the fetch step
        // above, and just written by the upsert above that) rather than
        // sending only {id, embedding, updated_at} - an upsert still
        // validates NOT NULL columns like `platform` on the attempted
        // insert row even when the row already exists and conflict
        // resolution will just update it, so a partial payload fails
        // every time.
        // `embedding_v` only. The JSON `embedding` column it used to be
        // written alongside was a second copy of the same numbers at
        // ~7KB compressed against the vector's 4KB — 266MB of an 800MB
        // database — and nothing reads it any more.
        //
        // pgvector accepts the bracketed form JSON.stringify produces,
        // so the encoding is unchanged; only the destination is.
        const records = confirmed.map((m, i) => ({
          ...m,
          embedding_v: JSON.stringify(embeddings[i]),
          updated_at: Math.floor(Date.now() / 1000),
        }));
        return upsertRows("markets", records, "id");
      },
      mark: name => timer.mark(name),
    });
    const marketsUpsert = embedStage.marketsWrite;
    const embeddingUpsert = embedStage.embedWrite || { count: 0, errors: [] };
    const embedded = embedStage.embedWrite ? embedStage.check.confirmed.length : 0;
    const alreadyEmbedded = embedStage.check.alreadyEmbedded;
    const confirmErrors = embedStage.check.errors;

    // Run matching
    const clearErrors = [];
    let newPairs = [];
    let matchDiagnostics = null;
    const isSport = sport !== "all" && SPORTS_TAGS.has(sport);

    if (fetchOnly) {
      // Stop here. The markets and their embeddings are stored, which is
      // the half that needs the venues; matching reads only Supabase and
      // runs in its own invocation.
      return __r(200, {
        mode: "fetch-only",
        sport,
        embedded,
        embedRemaining,
        embedGate,
        kalshiSweep: [...kalshiSweep],
        // WHERE THE 300s WENT. The politics fetch timed out for a day
        // with every other counter reporting health, because none of
        // them measured time.
        timingsMs: { ...timer.get() },
        seriesMeta: { ...seriesMetaStats },
        // A truncated embedded-titles read makes every row past the cap
        // look unembedded, which is a bill in Voyage calls, not a
        // cosmetic gap. Never let it be empty-by-construction.
        ...(existingErrors.length ? { embeddedReadErrors: existingErrors.slice(0, 3) } : {}),
        // WHAT THIS RUN PAID FOR, and what it declined to pay twice.
        // `alreadyEmbedded` is 0 in steady state; any other number
        // means needsEmbedding is working off a read that is lying,
        // which is what a truncated cap did for months.
        embedSpend: {
          asked: toEmbed.length,
          embedded,
          alreadyEmbedded,
          ...(alreadyEmbedded ? { alreadyEmbeddedIds: embedStage.check.alreadyEmbeddedIds } : {}),
          ...(confirmErrors.length ? { confirmErrors: confirmErrors.slice(0, 3) } : {}),
        },
        // Where the rules text went: kept on paired and sports rows,
        // written as null on the rest. `fallback` means the pairs read
        // failed and every row kept its text, which is safe and slow.
        resolutionScope: {
          kept: resolutionScope.kept,
          nulled: resolutionScope.nulled,
          fallback: resolutionScope.fallback,
          ...(pairsReadErrors.length ? { pairsReadErrors: pairsReadErrors.slice(0, 3) } : {}),
        },
        // Any read this request truncated at its row cap, from every
        // call site, whether or not that site asked to be told.
        ...(truncatedReads.length ? { truncatedReads: truncatedReads.slice(0, 5) } : {}),
        totalKalshi: kalshiRaw.length,
        // Per series, so a truncated league is visible as a number
        // rather than as a quietly small pair count downstream.
        kalshiPerSeries: { ...kalshiPages },
        totalPoly: polyKept.length,
        // Both numbers, named. A counter that quietly shrinks teaches
        // you to distrust it; one that says what it dropped and why is
        // how a league coming back into season stays visible.
        polyFetched: polyRaw.length,
        polyDroppedNoKalshiSide: droppedNoKalshiSide,
        totalPolyUs: usGames.markets.length,
        writes: {
          marketsUpserted: marketsUpsert.count,
          marketsErrors: marketsUpsert.errors,
          embeddingUpserted: embeddingUpsert.count,
          embeddingErrors: embeddingUpsert.errors,
          // Rows the venues handed us twice. Econ's Polymarket side is
          // five overlapping tags, so this is expected and non-zero
          // there; it is reported because the alternative is a batch
          // that silently loses fifty rows to a 21000.
          duplicateIdsDropped: (marketsUpsert.duplicateIdsDropped || 0) +
                               (embeddingUpsert.duplicateIdsDropped || 0),
          // How many rows went UNWRITTEN, sized rather than implied.
          // A market that failed to write is indistinguishable
          // downstream from one the venues delisted, and /api/prune
          // deletes on exactly that "not seen in 14 days" rule — so
          // this is an error, not a note.
          rowsFailed: (marketsUpsert.rowsFailed || 0) + (embeddingUpsert.rowsFailed || 0),
          // Batches that had to be split to get through. Non-zero is
          // the fix working; a number that climbs run over run says
          // batchSize is now too big for the table's size.
          splitRetries: (marketsUpsert.splitRetries || 0) + (embeddingUpsert.splitRetries || 0),
        },
        ...(usGames.diagnostics ? { polyUsDiagnostics: usGames.diagnostics } : {}),
        next: `/api/embed?matchonly=1&sport=${encodeURIComponent(sport)}`,
      });
    }

    if (isSport) {
      // Structured team matching for sports
      // Paged, like the non-sports branch. Without this the select
      // stopped at Supabase's server-side 1000-row cap, and `markets`
      // holds every fixture ever stored — so sports matched whichever
      // thousand rows came back first, which was old finished games,
      // and every pair it wrote was then dropped by markets.js's
      // expired-date filter. The site showed an empty Sports tab while
      // the discovery job reported 66 new pairs.
      const kalshiDb = await fetchAllRows(() => supabase
        .from("markets").select("id, title, sport_tag, side_label, close_time")
        .eq("platform", "kalshi").eq("sport_tag", sport));
      const polyDb = await fetchAllRows(() => supabase
        .from("markets").select("id, platform, title, sport_tag, side_label, outcomes, outcome_prices, slug")
        .in("platform", POLY_PLATFORMS).eq("sport_tag", sport));

      // MATCH FIRST, then clear. See the note in the non-sports branch:
      // clearing before the expensive stage is what empties a live tab.
      const sportResult = matchSportsMarkets(kalshiDb || [], polyDb || [], sport);
      newPairs = sportResult.newPairs;
      matchDiagnostics = sportResult.matchDiagnostics;

      const kalshiIds = (kalshiDb || []).map(m => m.id);
      if (kalshiIds.length > 0) {
        clearErrors.push(...(await clearPairsForKalshiIds(kalshiIds)).errors);
      }
    } else {
      // Embedding matching for non-sports
      // Explicit limits: the implicit 1000-row cap silently truncated
      // matching once politics/crypto pushed these tables past 12k rows,
      // which showed up as a category matching in matchonly mode but
      // producing zero pairs in normal mode.
      // Scoped to the requested category. Unscoped, a run for one
      // category matched every category: `sport=econ` returned 325
      // "econ pairs" that were the aliens, Somaliland and Venezuela
      // politics pairs. matchNonSportsMarkets only requires
      // k.sport_tag === p.sport_tag, not that either equals the
      // category asked for, so every embedded row in the table was in
      // play. The pairs written were individually correct, which is why
      // this hid — but newPairs meant nothing per category, the run did
      // many times the work requested, and pair clearing (which IS
      // scoped) no longer matched what the run wrote.
      const scoped = q => (sport === "all" ? q : q.eq("sport_tag", sport));
      const kalshiDb = await fetchAllRows(() => scoped(supabase
        .from("markets").select("id, title, sport_tag, embedding_v")
        .eq("platform", "kalshi").not("embedding_v", "is", null)));
      const polyDb = await fetchAllRows(() => scoped(supabase
        .from("markets").select("id, title, sport_tag, embedding_v")
        .in("platform", POLY_PLATFORMS).not("embedding_v", "is", null)));

      // MATCH FIRST, then clear.
      //
      // Clearing first left the category with NO pairs for the whole
      // duration of matching, which for politics is over two minutes -
      // and if the run dies in that window, permanently. That is not
      // hypothetical: a politics run killed mid-match left the live
      // Politics tab showing nothing at all, and Vercel's 300s ceiling
      // would have done the same thing on the next daily run.
      //
      // The clear itself is still necessary - upsert only overwrites a
      // row when both kalshi_id AND polymarket_id match, so a Kalshi
      // market that now matches a DIFFERENT Polymarket market just adds
      // a second row and the stale wrong one survives. But it belongs
      // immediately before the write, not before the work: a failure
      // during matching now leaves the previous pairs standing, which
      // is the outcome a reader wants when the alternative is an empty
      // tab.
      const result = matchNonSportsMarkets(kalshiDb, polyDb, THRESHOLD);
      newPairs = result.newPairs;
      matchDiagnostics = result.matchDiagnostics;

      const kalshiIdsForSport = (kalshiDb || [])
        .filter(m => sport === "all" || m.sport_tag === sport)
        .map(m => m.id);
      if (kalshiIdsForSport.length > 0) {
        clearErrors.push(...(await clearPairsForKalshiIds(kalshiIdsForSport)).errors);
      }
    }

    const pairsUpsert = newPairs.length > 0
      ? await upsertRows("pairs", newPairs, "kalshi_id,polymarket_id")
      : { count: 0, errors: [] };

    const { count } = await supabase
      .from("pairs").select("*", { count: "exact", head: true });

    return __r(200, {
      embedded,
      embedRemaining,
      embedGate,
      newPairs:    newPairs.length,
      totalKalshi: kalshiRaw.length,
      totalPoly:   polyKept.length,
      polyFetched: polyRaw.length,
      polyDroppedNoKalshiSide: droppedNoKalshiSide,
      totalPolyUs: usGames.markets.length,
      ...(usGames.diagnostics ? { polyUsDiagnostics: usGames.diagnostics } : {}),
      totalPairs:  count || 0,
      writes: {
        marketsUpserted: marketsUpsert.count,
        marketsErrors: marketsUpsert.errors.slice(0, 5),
        embeddingUpserted: embeddingUpsert.count,
        embeddingErrors: embeddingUpsert.errors.slice(0, 5),
        pairsUpserted: pairsUpsert.count,
        pairsErrors: [...clearErrors, ...pairsUpsert.errors].slice(0, 5),
        rowsFailed: (marketsUpsert.rowsFailed || 0) + (embeddingUpsert.rowsFailed || 0) +
                    (pairsUpsert.rowsFailed || 0),
        splitRetries: (marketsUpsert.splitRetries || 0) + (embeddingUpsert.splitRetries || 0) +
                      (pairsUpsert.splitRetries || 0),
      },
      ...(matchDiagnostics ? { matchDiagnostics } : {}),
    });
  } catch (err) {
    return __r(500, { error: err.message });
  }
}