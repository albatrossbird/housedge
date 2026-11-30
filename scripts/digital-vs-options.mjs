// Kalshi's 5pm bitcoin markets against Deribit's options (docs/research/digital-vs-options-plan.md).
//   node scripts/digital-vs-options.mjs --plumbing   data checks only, no price compared with any result
//   node scripts/digital-vs-options.mjs --score [--primary-only]
// Public reads only: Kalshi markets and trades, Deribit option trade history,
// Coinbase one-minute candles. Cached under .digital-cache/ (gitignored).
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { parseTrade } from "../lib/m15Tape.js";
import { kalshiTakerFee } from "../lib/fees.js";
import { dayStats } from "../lib/m15Index.js";

const has = f => process.argv.includes(`--${f}`);
const SCORE = has("score"), PRIMARY_ONLY = has("primary-only");
if (!SCORE && !has("plumbing")) { console.error("pass --plumbing or --score"); process.exit(2); }
const KB = "https://api.elections.kalshi.com/trade-api/v2", DB = "https://history.deribit.com/api/v2/public", CB = "https://api.exchange.coinbase.com";
const CACHE = ".digital-cache", MIN = 60000, HOUR = 3600000, DAY = 86400000, YEAR = 365 * DAY, SIZE = 10;
const FROM = "2026-06-01", TO = "2026-11-28", HALF = Date.parse("2026-09-01T00:00:00Z");
for (const d of ["kalshi", "trades", "deribit", "coinbase"]) mkdirSync(join(CACHE, d), { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cached = f => existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : undefined;
const save = (f, v) => { writeFileSync(f + ".tmp", JSON.stringify(v)); renameSync(f + ".tmp", f); return v; };
const req = { k: 0, kRef: 0, d: 0, c: 0 };
let nextAt = 0;
async function getJson(url, kind) {
  for (let i = 0; i < 8; i++) {
    if (kind === "k") { const w = Math.max(0, nextAt - Date.now()); nextAt = Math.max(Date.now(), nextAt) + 200; await sleep(w); }
    else await sleep(kind === "c" ? 150 : 120);
    req[kind]++;
    let r;
    try { r = await fetch(url); } catch { await sleep(1000 * 2 ** i); continue; }
    if (r.status === 429 || r.status >= 500) { if (kind === "k") req.kRef++; const ra = Number(r.headers.get("retry-after")); await sleep(Number.isFinite(ra) && ra > 0 ? ra * 1000 : 1500 * 2 ** i); continue; }
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`GET ${url.slice(0, 120)} -> ${r.status}`);
    return r.json();
  }
  throw new Error(`GET ${url.slice(0, 120)}: still refused after 8 tries`);
}

// ---- days and Kalshi's 5pm ET events ----
const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const days = []; for (let t = Date.parse(`${FROM}T00:00:00Z`); t <= Date.parse(`${TO}T00:00:00Z`); t += DAY) days.push(new Date(t).toISOString().slice(0, 10));
const eventOf = d => `KXBTCD-${d.slice(2, 4)}${MON[Number(d.slice(5, 7)) - 1]}${d.slice(8, 10)}17`;
const cutoff = await getJson(`${KB}/historical/cutoff`, "k");
const marketCut = Date.parse(cutoff.market_settled_ts), tradeCut = Date.parse(cutoff.trades_created_ts);
async function event(d) {
  const f = join(CACHE, "kalshi", `${eventOf(d)}.json`), c = cached(f);
  if (c) return c;
  let ms = [];
  for (const base of ["/markets", "/historical/markets"]) {
    const r = await getJson(`${KB}${base}?event_ticker=${eventOf(d)}&limit=1000`, "k");
    ms = (r?.markets || []).filter(m => m.strike_type === "greater" && (m.result === "yes" || m.result === "no"));
    if (ms.length) break;
  }
  return save(f, ms.map(m => ({ ticker: m.ticker, K: Number(m.floor_strike), close: Date.parse(m.close_time), result: m.result })).filter(m => m.K > 0));
}

// ---- Deribit: option trades of one expiry in [a, b) ----
const expiryAfter = t => { const d = new Date(t); let e = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 8); if (e <= t) e += DAY; return e; };
const expName = e => { const d = new Date(e); return `${d.getUTCDate()}${MON[d.getUTCMonth()]}${String(d.getUTCFullYear()).slice(2)}`; };
async function deribit(a, b) {
  const f = join(CACHE, "deribit", `${a}-${b}.json`), c = cached(f);
  if (c) return c;
  const out = []; let t0 = a;
  for (;;) {
    const r = (await getJson(`${DB}/get_last_trades_by_currency_and_time?currency=BTC&kind=option&start_timestamp=${t0}&end_timestamp=${b - 1}&count=1000&sorting=asc`, "d")).result;
    for (const x of r.trades) out.push([x.timestamp, x.instrument_name, x.iv, x.index_price]);
    if (!r.has_more || !r.trades.length) break;
    t0 = r.trades[r.trades.length - 1].timestamp + 1;
  }
  return save(f, out);
}
// strike -> median IV for one expiry; F = last index price
function smile(trades, exp) {
  const by = new Map(); let F = null;
  for (const [, name, iv, ix] of trades) {
    const [, e, k] = name.split("-"); if (e !== expName(exp) || !(iv > 0)) continue;
    (by.get(Number(k)) || by.set(Number(k), []).get(Number(k))).push(iv / 100); F = ix;
  }
  const pts = [...by].map(([K, v]) => { v.sort((x, y) => x - y); return [K, v[Math.floor(v.length / 2)]]; }).sort((x, y) => x[0] - y[0]);
  return { pts, F, n: [...by.values()].reduce((a, v) => a + v.length, 0) };
}
function volAt(pts, K) {
  for (let i = 1; i < pts.length; i++) if (K >= pts[i - 1][0] && K <= pts[i][0]) {
    const [k0, s0] = pts[i - 1], [k1, s1] = pts[i], sl = (s1 - s0) / (k1 - k0);
    return { s: s0 + sl * (K - k0), sl };
  }
  return null;
}
const N = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), y = 1 - Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI) * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x >= 0 ? y : 1 - y; };
const phi = x => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
function fair(F, K, T, v, smileOn = true) {
  const sT = v.s * Math.sqrt(T), d2 = (Math.log(F / K) - sT * sT / 2) / sT;
  return Math.min(1, Math.max(0, N(d2) - (smileOn ? K * phi(d2) * Math.sqrt(T) * v.sl : 0)));
}

// ---- Coinbase one-minute closes, keyed by the minute's end ----
async function coinbase(a, b) {
  const f = join(CACHE, "coinbase", `${a}-${b}.json`), c = cached(f);
  if (c) return c;
  const out = {};
  for (let t = a; t < b; t += 300 * MIN) {
    const d = await getJson(`${CB}/products/BTC-USD/candles?granularity=60&start=${new Date(t).toISOString()}&end=${new Date(Math.min(t + 300 * MIN, b)).toISOString()}`, "c");
    for (const [ts, , , , close] of d || []) out[ts * 1000 + MIN] = close;
  }
  return save(f, out);
}
const spotBefore = (px, t) => { const m = Math.floor(t / MIN) * MIN; return px[m] ?? px[m - MIN] ?? null; };

// ---- Kalshi trades on one market in [a, b) ----
async function trades(m, a, b) {
  const f = join(CACHE, "trades", `${m.ticker}-${a}.json`), c = cached(f);
  if (c) return c;
  const base = m.close <= tradeCut ? "/historical/trades" : "/markets/trades";
  const out = []; let cursor = "";
  do {
    const d = await getJson(`${KB}${base}?ticker=${m.ticker}&min_ts=${Math.floor(a / 1000)}&max_ts=${Math.ceil(b / 1000)}&limit=1000${cursor ? `&cursor=${cursor}` : ""}`, "k");
    for (const raw of d?.trades || []) { const x = parseTrade(raw); if (x && x.t >= a && x.t < b) out.push([x.t, x.side, x.price]); }
    cursor = (d?.trades || []).length ? d?.cursor || "" : "";
  } while (cursor);
  return save(f, out.sort((x, y) => x[0] - y[0]));
}

// ---- one day at one decision time: what the options say, and the first print per strike ----
async function dayData(d, hoursBefore) {
  const ms = await event(d);
  if (!ms.length) return { d, missing: "kalshi" };
  const close = ms[0].close, tau = close - hoursBefore * HOUR, exp = expiryAfter(close);
  const sm = smile(await deribit(tau - HOUR, tau), exp);
  if (sm.pts.length < 3 || !sm.F) return { d, missing: "deribit", nTrades: sm.n };
  const px = await coinbase(tau - 10 * MIN, tau + 20 * MIN);
  const rows = [];
  for (const m of ms) {
    if (!volAt(sm.pts, m.K)) continue;
    const tr = await trades(m, tau, tau + 10 * MIN);
    if (!tr.length) continue;
    const [t, side, price] = tr[0], F = spotBefore(px, t);
    if (!F) continue;
    rows.push({ d, K: m.K, t, side, price, F, T: (close - t) / YEAR, v: volAt(sm.pts, m.K), won: side === m.result, result: m.result });
  }
  return { d, close, tau, strikes: ms.length, priced: ms.filter(m => volAt(sm.pts, m.K)).length, nOpt: sm.n, nK: sm.pts.length, rows };
}

console.log(`KALSHI 5PM BITCOIN vs DERIBIT OPTIONS: ${SCORE ? "SCORE" : "PLUMBING"}; events closing ${FROM}..${TO}`);
const D4 = [];
for (const d of days) D4.push(await dayData(d, 4));
const have = D4.filter(x => x.rows), noK = D4.filter(x => x.missing === "kalshi"), noD = D4.filter(x => x.missing === "deribit");
const med = xs => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
console.log(`  days ${days.length}: usable ${have.length}; no Kalshi event ${noK.length}${noK.length ? ` (${noK.slice(0, 5).map(x => x.d).join(", ")}${noK.length > 5 ? ", ..." : ""})` : ""}; too few Deribit strikes ${noD.length}`);
console.log(`  per usable day: Kalshi strikes median ${med(have.map(x => x.strikes))}, inside Deribit's traded range ${med(have.map(x => x.priced))}, with a print in the 10 minutes ${med(have.map(x => x.rows.length))}`);
console.log(`  Deribit trades in the expiry in the hour before: median ${med(have.map(x => x.nOpt))} on ${med(have.map(x => x.nK))} strikes`);
const ok = have.length >= 90 && med(have.map(x => x.rows.length)) >= 3;
console.log(ok ? "PLUMBING: clears" : "PLUMBING FAILS (needs 90 usable days and a median of 3+ priced prints a day)");
if (!SCORE) { console.log(`requests: Kalshi ${req.k} (${req.kRef} refused), Deribit ${req.d}, Coinbase ${req.c}`); process.exit(0); }
if (!ok) process.exit(1);

// ---- the rule ----
const fee = p => kalshiTakerFee(p, SIZE, 1) / SIZE;
function trade(r, { margin = 0.03, smileOn = true, nearOnly = false } = {}) {
  if (r.price < 0.05 - 1e-9 || r.price > 0.95 + 1e-9) return null;
  if (nearOnly && Math.abs(Math.log(r.F / r.K)) > r.v.s * Math.sqrt(r.T)) return null;
  const P = fair(r.F, r.K, r.T, r.v, smileOn), mine = r.side === "yes" ? P : 1 - P;
  if (mine - r.price - fee(r.price) < margin) return null;
  return { day: r.d, half: Date.parse(r.d) < HALF ? 1 : 2, ctrs: SIZE, pnl: ((r.won ? 1 : 0) - r.price - fee(r.price)) * SIZE };
}
const cents = x => `${x >= 0 ? "+" : ""}${(100 * x).toFixed(2)}c`;
const row = (label, T) => {
  if (!T.length) return `  ${label.padEnd(36)} no trades`;
  const s = dayStats(T);
  return `  ${label.padEnd(36)} ${String(T.length).padStart(6)}  ${String(s.days ?? new Set(T.map(x => x.day)).size).padStart(4)} days  ${cents(s.perCtr ?? 0).padStart(8)}  t ${(s.t ?? 0).toFixed(2).padStart(6)}`;
};
const HEAD = `  ${"".padEnd(36)} trades   days   per ctr        t`;
const rulesOn = (D, o) => D.flatMap(x => (x.rows || []).map(r => trade(r, o)).filter(Boolean));
const P = rulesOn(D4, {}), P1 = P.filter(x => x.half === 1), P2 = P.filter(x => x.half === 2);
console.log(`\nTHE PRIMARY: 4h before the 5pm close, Deribit's next 08:00 expiry, first print per strike in 10 minutes, 5-95c, edge >= 3c after the fee, 10 contracts`);
console.log(HEAD); console.log(row("rule", P)); console.log(row("  first half (to 2026-08-31)", P1)); console.log(row("  second half (from 2026-09-01)", P2));
const st = dayStats(P), s1 = dayStats(P1), s2 = dayStats(P2), nd = new Set(P.map(x => x.day)).size;
const pc = s => s.perCtr ?? 0, tv = s => s.t ?? 0;
const pass = P.length >= 200 && nd >= 40 && pc(st) > 0 && tv(st) >= 2 && pc(s1) > 0 && pc(s2) > 0;
console.log(`VERDICT: ${pass ? "PASS" : "FAIL"}  (${cents(pc(st))} t ${tv(st).toFixed(2)}; halves ${cents(pc(s1))} / ${cents(pc(s2))}; ${P.length} trades on ${nd} days)`);
if (PRIMARY_ONLY) process.exit(0);

console.log("\nREFERENCE ONLY (never a second chance)");
console.log(HEAD);
for (const margin of [0, 0.05, 0.10]) console.log(row(`margin ${Math.round(margin * 100)}c`, rulesOn(D4, { margin })));
console.log(row("no smile correction", rulesOn(D4, { smileOn: false })));
console.log(row("near the money only", rulesOn(D4, { nearOnly: true })));
for (const h of [1, 8]) { const D = []; for (const d of days) D.push(await dayData(d, h)); console.log(row(`decision ${h}h before the close`, rulesOn(D, {}))); }
// calibration over every priced print, YES terms
const cal = D4.flatMap(x => (x.rows || []).map(r => ({ p: fair(r.F, r.K, r.T, r.v), k: r.side === "yes" ? r.price : 1 - r.price, y: r.result === "yes" ? 1 : 0 })));
const brier = f => cal.reduce((a, c) => a + (f(c) - c.y) ** 2, 0) / cal.length;
console.log(`\n  calibration on ${cal.length} prints (YES terms): Brier Deribit ${brier(c => c.p).toFixed(4)}, Kalshi print ${brier(c => c.k).toFixed(4)} (lower is better)`);
for (const [lo, hi] of [[0, .2], [.2, .4], [.4, .6], [.6, .8], [.8, 1.01]]) {
  const b = cal.filter(c => c.p >= lo && c.p < hi); if (!b.length) continue;
  const m = f => (b.reduce((a, c) => a + f(c), 0) / b.length).toFixed(3);
  console.log(`    Deribit P ${lo.toFixed(1)}-${Math.min(hi, 1).toFixed(1)}: ${String(b.length).padStart(5)} prints, Deribit ${m(c => c.p)}, Kalshi ${m(c => c.k)}, happened ${m(c => c.y)}`);
}
console.log(`\nrequests: Kalshi ${req.k} (${req.kRef} refused), Deribit ${req.d}, Coinbase ${req.c}. Upper bound: a print is one trade; Coinbase stands in for BRTI.`);
