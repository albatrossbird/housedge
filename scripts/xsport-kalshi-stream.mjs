// The Kalshi half of the live two-book sports recorder
// (docs/research/sports-xarb-plan.md, "Live books"): every book change and
// trade on the Kalshi game markets that are also listed on Polymarket US,
// before and during the game, on one socket and Kalshi's clock (ts_ms).
// The .us half is scripts/pmus15-stream.mjs with PMUS_SPORTS=1, written to
// xsport-us/ beside this file's xsport-kalshi/.
//
// Lines, hourly gzipped NDJSON under xsport-kalshi/ in the PRIVATE
// stream-archive bucket:
//   k:"sel"   the selection: [{ kalshi, slug, usId, tag, date }], so the
//             analysis needs no database read to pair the two archives
//   k:"full"  the whole book on every snapshot (subscribe, gap repair,
//             reconnect), YES-price ladder: L = [bids, asks]
//   k:"d"     every change: side (b = YES bid, a = YES ask), price, size
//             delta, Kalshi's ts_ms (x), seq
//   k:"tr"    every trade
//   k:"gap" / "conn" / "health" / "err"
//
// Re-selects every XSPORT_SELECT_MS (10 minutes); a changed selection
// reconnects with the new list, so every market gets a fresh snapshot.
// A failed selection read keeps the previous list. Yields to the live
// recorders (Nice=10 in the unit) and stops itself (exit 3, not restarted)
// if it falls behind its socket or the box runs short of memory.
//
// Read-only Kalshi key through LoadCredential, as m15-stream. Sends no
// order and names no order endpoint. Recorded Kalshi data is private:
// never make the bucket public, never commit an archive file.

import { mkdirSync, readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { KALSHI_WS, WS_PATH, keyPath, loadKalshiKey, kalshiAuthHeaders } from "../lib/kalshiAuth.js";
import { BookSet } from "../lib/kalshiBook.js";
import { assertCredential } from "../lib/supabaseCredential.js";
import { recorderSource } from "../lib/recorderSource.js";
import { createArchive } from "../lib/streamArchive.js";
import { kalshiWebSocket } from "../lib/plainWebSocket.js";
import { selectXsportPairs, supabaseRest } from "../lib/xsport.js";

const env = process.env;
const SUPABASE_URL = env.SUPABASE_URL, KEY = env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = env.STREAM_BUCKET || "stream-archive";
const DIR = env.XSPORT_DIR || env.STATE_DIRECTORY || "/var/lib/marketslap-xsport";
const SELECT_MS = Number(env.XSPORT_SELECT_MS || 600000);
const CAP = Number(env.XSPORT_CAP || 200);
const RUN_MINUTES = Number(env.XSPORT_RUN_MINUTES || 60);
const ROTATE_MS = Number(env.XSPORT_ROTATE_MS || 3600000);
const SILENCE_MS = Number(env.XSPORT_SILENCE_MS || 600000);   // a quiet pregame book is normal
const HEALTH_MS = Number(env.XSPORT_HEALTH_MS || 60000);
const UPLOAD_MS = Number(env.XSPORT_UPLOAD_MS || 60000);
const LAG_STOP_MS = Number(env.XSPORT_LAG_STOP_MS || 1000), LAG_STOP_RUNS = Number(env.XSPORT_LAG_STOP_RUNS || 5);
const MEM_STOP_MB = Number(env.XSPORT_MEM_STOP_MB || 100), MEM_STOP_RUNS = Number(env.XSPORT_MEM_STOP_RUNS || 3);
const SOURCE = recorderSource(env, "XSPORT_SOURCE");
const SELECT_ONLY = process.argv.includes("--select-only");
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fatal = (...l) => { for (const x of l) console.error(`::error::${x}`); process.exit(1); };

if (!SUPABASE_URL || !KEY) fatal("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required (the archive bucket is private)");
const rest = supabaseRest(SUPABASE_URL, KEY);

// --select-only: print what would be held and exit. Runs anywhere the
// Supabase variables are set (no Kalshi key, no socket, nothing written).
if (SELECT_ONLY) {
  const pairs = await selectXsportPairs(rest);
  const games = new Set(pairs.map(p => p.slug));
  const byTag = {};
  for (const p of pairs) byTag[p.tag] = (byTag[p.tag] || 0) + 1;
  log(`${pairs.length} Kalshi tickers on ${games.size} .us games: ${JSON.stringify(byTag)}`);
  for (const p of pairs.slice(0, 20)) log(`  ${p.kalshi}  ${p.slug}`);
  process.exit(0);
}

const kalshiKeyId = env.KALSHI_KEY_ID;
let kalshiKey;
try { kalshiKey = loadKalshiKey(keyPath(env)); } catch (e) { fatal(e.message); }
if (!kalshiKeyId) fatal("KALSHI_KEY_ID is not set in /etc/marketslap/env");
const KalshiWS = kalshiWebSocket(env);
if (typeof KalshiWS !== "function") fatal("no WebSocket client available");
await assertCredential(SUPABASE_URL, KEY, { table: "m15_quotes", unavailableIsFatal: false, log });
mkdirSync(DIR, { recursive: true });

const stats = { frames: 0, deltas: 0, fulls: 0, trades: 0, gaps: 0, reconnects: 0, errors: 0, selects: 0, selectFails: 0 };
const archive = createArchive({
  dir: DIR, bucket: BUCKET, supabaseUrl: SUPABASE_URL, key: KEY, prefix: "xsport-kalshi", source: SOURCE, rotateMs: ROTATE_MS, log,
  meta: now => ({ k: "meta", t: now, source: SOURCE, venue: "kalshi", yesLeg: true, v: 1 }),
});
const write = o => archive.write(o);
{
  const bad = await archive.probe();
  if (bad) fatal(...bad);
}
archive.recoverLeftovers();
log(`source: ${SOURCE}, archive ${DIR} -> ${BUCKET}/xsport-kalshi, re-select every ${SELECT_MS / 60000}m, cap ${CAP}`);

// ── Health and the load stop (as scripts/ladder-stream.mjs) ────────────
const memAvailableMB = () => {
  try { const m = /MemAvailable:\s+(\d+) kB/.exec(readFileSync("/proc/meminfo", "utf8")); return m ? Math.round(Number(m[1]) / 1024) : null; } catch { return null; }
};
const health = { lags: [], frames: 0, elu: performance.eventLoopUtilization(), slow: 0, lowMem: 0, last: null };
let loadStop = null;
function writeHealth(now) {
  const L = health.lags.sort((a, b) => a - b), q = p => L.length ? L[Math.min(L.length - 1, Math.floor(p * L.length))] : null;
  const e = performance.eventLoopUtilization(health.elu); health.elu = performance.eventLoopUtilization();
  const h = { k: "health", t: now, frames: health.frames, lagP50: q(0.5), lagP99: q(0.99), elu: Math.round(e.utilization * 1000) / 1000, memMB: memAvailableMB(), rssMB: Math.round(process.memoryUsage().rss / 1048576), held: tickers.length };
  write(h);
  health.slow = h.lagP99 != null && h.lagP99 > LAG_STOP_MS ? health.slow + 1 : 0;
  health.lowMem = h.memMB != null && h.memMB < MEM_STOP_MB ? health.lowMem + 1 : 0;
  if (health.slow >= LAG_STOP_RUNS) loadStop = `receive lag p99 ${h.lagP99}ms over ${LAG_STOP_MS}ms for ${health.slow} checks`;
  if (health.lowMem >= MEM_STOP_RUNS) loadStop = `${h.memMB}MB available, under ${MEM_STOP_MB}MB for ${health.lowMem} checks`;
  health.last = h; health.lags = []; health.frames = 0;
}

// ── Selection ──────────────────────────────────────────────────────────
let tickers = [], selKey = "";
async function reselect() {
  let pairs;
  try { pairs = await selectXsportPairs(rest); stats.selects++; }
  catch (e) { stats.selectFails++; log(`::warning::selection read failed, keeping ${tickers.length} tickers: ${e.message}`); return false; }
  let ts = [...new Set(pairs.map(p => p.kalshi))].sort();
  if (ts.length > CAP) { log(`::warning::${ts.length} tickers selected, holding the first ${CAP} (XSPORT_CAP)`); ts = ts.slice(0, CAP); }
  const key = ts.join(",");
  if (key === selKey) return false;
  write({ k: "sel", t: Date.now(), n: ts.length, pairs: pairs.filter(p => ts.includes(p.kalshi)) });
  log(`selection: ${ts.length} Kalshi tickers on ${new Set(pairs.map(p => p.slug)).size} .us games`);
  tickers = ts; selKey = key;
  return true;
}

// ── The socket ─────────────────────────────────────────────────────────
let ws = null, book = new BookSet({ yesLeg: true }), nextId = 1, lastFrameAt = Date.now();
function send(cmd, params) { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ id: nextId++, cmd, params })); }
function writeFull(t, now, why) {
  const L = book.levels(t, 1000);
  if (L) { write({ k: "full", t: now, m: t, why, L: [L.bids, L.asks], x: book.touch(t)?.tsMs ?? null }); stats.fulls++; }
}
function repair(gap, now) {
  stats.gaps++;
  write({ k: "gap", t: now, sid: gap.sid, expected: gap.expected, got: gap.got, m: gap.tickers });
  if (gap.tickers.length) send("update_subscription", { sids: [gap.sid], market_tickers: gap.tickers, action: "get_snapshot" });
}
function onFrame(f, now) {
  stats.frames++; lastFrameAt = now; health.frames++;
  const ts = f.msg?.ts_ms;
  if (Number.isFinite(ts) && (f.type === "orderbook_delta" || f.type === "trade")) health.lags.push(now - ts);
  switch (f.type) {
    case "orderbook_snapshot":
    case "orderbook_delta": {
      const r = book.apply(f);
      if (r.gap) repair(r.gap, now);
      const t = f.msg?.market_ticker;
      if (f.type === "orderbook_delta") {
        stats.deltas++;
        write({ k: "d", t: now, m: t, sd: f.msg.side === "yes" ? "b" : "a", p: Number(f.msg.price_dollars), q: Number(f.msg.delta_fp), x: f.msg.ts_ms ?? null, seq: f.seq });
      } else writeFull(t, now, "snapshot");
      return;
    }
    case "trade":
      stats.trades++;
      write({ k: "tr", t: now, m: f.msg.market_ticker, yp: Number(f.msg.yes_price_dollars), n: Number(f.msg.count_fp), side: f.msg.taker_side, x: f.msg.ts_ms ?? null, id: f.msg.trade_id });
      return;
    case "subscribed":
      write({ k: "conn", t: now, ev: "subscribed", ch: f.msg?.channel, sid: f.msg?.sid });
      return;
    case "error":
      stats.errors++;
      write({ k: "err", t: now, id: f.id ?? null, code: f.msg?.code, msg: f.msg?.msg });
      log(`::warning::socket error ${f.msg?.code} ${f.msg?.msg}${f.msg?.code === 26 ? " — per-subscription market limit: lower XSPORT_CAP" : ""}`);
      return;
    case "ok": {
      const r = book.apply(f);   // an ok consumes a sequence number: lib/kalshiBook.js
      if (r.gap) repair(r.gap, now);
      return;
    }
    default: return;
  }
}
let opened = false;
function connect(list) {
  opened = false;
  return new Promise(resolve => {
    book = new BookSet({ yesLeg: true });
    const s = new KalshiWS(KALSHI_WS, { headers: kalshiAuthHeaders(kalshiKeyId, kalshiKey, "GET", WS_PATH) });
    ws = s;
    s.addEventListener("open", () => {
      opened = true; lastFrameAt = Date.now();
      write({ k: "conn", t: Date.now(), ev: "open", ext: s.extensions || "", n: list.length });
      send("subscribe", { channels: ["orderbook_delta"], market_tickers: list, use_yes_price: true });
      send("subscribe", { channels: ["trade"], market_tickers: list });
    });
    s.addEventListener("message", ev => { let f; try { f = JSON.parse(ev.data); } catch { return; } onFrame(f, Date.now()); });
    s.addEventListener("error", ev => write({ k: "conn", t: Date.now(), ev: "error", msg: ev?.message || null }));
    s.addEventListener("close", ev => {
      write({ k: "conn", t: Date.now(), ev: "close", code: ev?.code ?? null, reason: ev?.reason || null });
      if (ws === s) ws = null;
      resolve(ev);
    });
  });
}

// ── Run ────────────────────────────────────────────────────────────────
const started = Date.now();
archive.open(started);
let stopping = false;
const stop = async (why, code = 0) => {
  if (stopping) return; stopping = true;
  log(`stopping: ${why}`);
  write({ k: "conn", t: Date.now(), ev: "stop", why });
  try { ws?.close(); } catch {}
  await archive.close();
  await archive.uploadAll().catch(() => {});
  printStats();
  process.exit(code);
};
process.on("SIGTERM", () => stop("SIGTERM"));
process.on("SIGINT", () => stop("SIGINT"));
function printStats() {
  log(`held=${tickers.length} frames=${stats.frames} deltas=${stats.deltas} fulls=${stats.fulls} trades=${stats.trades} gaps=${stats.gaps} reconnects=${stats.reconnects} errors=${stats.errors} selects=${stats.selects} selectFails=${stats.selectFails} lines=${archive.stats.lines} uploads=${archive.stats.uploads} uploadFails=${archive.stats.uploadFails} backlog=${archive.backlog()} memMB=${memAvailableMB()} lagP99=${health.last?.lagP99 ?? "-"}ms`);
}

let lastSelect = 0, selecting = false;
setInterval(async () => {
  const now = Date.now();
  archive.rotateIfDue(now);
  if (now - lastSelect >= SELECT_MS && !selecting) {
    lastSelect = now; selecting = true;
    try { if (await reselect()) { try { ws?.close(); } catch {} } }   // the run loop reconnects with the new list
    finally { selecting = false; }
  }
  if (ws && ws.readyState === 1 && now - lastFrameAt > SILENCE_MS) {
    // Kalshi sends nothing on a quiet book, so silence alone is not death:
    // a reconnect costs a snapshot of each market, which is cheap.
    write({ k: "conn", t: now, ev: "silent" }); ws.close();
  }
  if ((now - started) / 60000 >= RUN_MINUTES && !stopping) stop("cycle");
  if (loadStop && !stopping) { console.error(`::error::LOAD STOP: ${loadStop}. Not restarting.`); stop(`load stop: ${loadStop}`, 3); }
}, 1000);
setInterval(() => archive.flush(), 5000);
setInterval(() => archive.uploadAll().catch(e => log(`::warning::upload: ${e.message}`)), UPLOAD_MS);
setInterval(printStats, Number(env.XSPORT_STATS_MS || 300000));
setInterval(() => writeHealth(Date.now()), HEALTH_MS);
archive.uploadAll().catch(() => {});

await reselect(); lastSelect = Date.now();
let refusedInARow = 0, backoff = 1000;
while (!stopping) {
  if (!tickers.length) { await sleep(5000); continue; }   // no paired games now: wait for the next selection
  await connect(tickers);
  if (stopping) break;
  refusedInARow = opened ? 0 : refusedInARow + 1;
  if (refusedInARow >= Number(env.XSPORT_MAX_REFUSED || 5)) {
    await archive.close();
    fatal(`the socket refused ${refusedInARow} handshakes in a row — check the Kalshi key (scripts/kalshi-ws-probe.mjs) and the clock`);
  }
  if (opened) backoff = 1000;
  else { stats.reconnects++; await sleep(backoff); backoff = Math.min(backoff * 2, 15000); }
}
