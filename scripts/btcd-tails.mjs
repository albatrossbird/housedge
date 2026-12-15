// Kalshi 5pm bitcoin: buy the 80c+ side 6 hours out (docs/research/btcd-tails-plan.md).
//   node scripts/btcd-tails.mjs --plumbing   data checks only, no price compared with any result
//   node scripts/btcd-tails.mjs --score
// Public reads only: Kalshi settled markets and hourly candlesticks, Coinbase
// hourly candles. Cached under .btcd-cache/ (gitignored): recorded Kalshi data
// is never committed.
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { kalshiTakerFee } from "../lib/fees.js";
import { dayStats } from "../lib/m15Index.js";

const has = f => process.argv.includes(`--${f}`);
const SCORE = has("score");
const KB = "https://api.elections.kalshi.com/trade-api/v2", CB = "https://api.exchange.coinbase.com";
const CACHE = ".btcd-cache", HOUR = 3600000, DAY = 86400000, SIZE = 10;
const FROM = "2025-01-01", PRIMARY_TO = "2026-05-31", SEEN_FROM = "2026-06-01", SEEN_TO = "2026-11-28";
const TO = new Date(Date.now() - 2 * DAY).toISOString().slice(0, 10);
const BAND_FETCH = 0.10, HOURS_BEFORE = [4, 6, 8];
for (const d of ["events", "candles", "coinbase"]) mkdirSync(join(CACHE, d), { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cached = f => existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : undefined;
const save = (f, v) => { writeFileSync(f + ".tmp", JSON.stringify(v)); renameSync(f + ".tmp", f); return v; };
const req = { k: 0, kRef: 0, c: 0 };
let nextAt = 0;

async function getJson(url, kind) {
  for (let i = 0; i < 8; i++) {
    if (kind === "k") { const w = Math.max(0, nextAt - Date.now()); nextAt = Math.max(Date.now(), nextAt) + 220; await sleep(w); }
    else await sleep(200);
    req[kind]++;
    let r;
    try { r = await fetch(url); } catch { await sleep(1000 * 2 ** i); continue; }
    if (r.status === 429 || r.status >= 500) { if (kind === "k") req.kRef++; const ra = Number(r.headers.get("retry-after")); await sleep(Number.isFinite(ra) && ra > 0 ? ra * 1000 : 1500 * 2 ** i); continue; }
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`GET ${url.slice(0, 140)} -> ${r.status}`);
    return r.json();
  }
  throw new Error(`GET ${url.slice(0, 140)}: still refused after 8 tries`);
}
// dollars, from either the *_dollars field or an older cents field
const num = (o, k) => {
  const d = Number(o?.[`${k}_dollars`]);
  if (Number.isFinite(d)) return d;
  const c = Number(o?.[k]);
  return Number.isFinite(c) ? (c > 1 ? c / 100 : c) : null;
};

const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const days = []; for (let t = Date.parse(`${FROM}T00:00:00Z`); t <= Date.parse(`${TO}T00:00:00Z`); t += DAY) days.push(new Date(t).toISOString().slice(0, 10));
const eventOf = d => `KXBTCD-${d.slice(2, 4)}${MON[Number(d.slice(5, 7)) - 1]}${d.slice(8, 10)}17`;
const cutoff = await getJson(`${KB}/historical/cutoff`, "k");
const marketCut = Date.parse(cutoff.market_settled_ts);

async function event(d) {
  const f = join(CACHE, "events", `${eventOf(d)}.json`), c = cached(f);
  if (c) return c;
  let ms = [], hist = false;
  for (const base of ["/markets", "/historical/markets"]) {
    const r = await getJson(`${KB}${base}?event_ticker=${eventOf(d)}&limit=1000`, "k");
    ms = (r?.markets || []).filter(m => m.strike_type === "greater" && (m.result === "yes" || m.result === "no"));
    if (ms.length) { hist = base.startsWith("/historical"); break; }
  }
  return save(f, ms.map(m => ({ t: m.ticker, K: Number(m.floor_strike), close: Date.parse(m.close_time), result: m.result, hist })).filter(m => m.K > 0));
}

// Coinbase hourly opens, keyed by the hour's start (ms)
const spot = {};
async function loadSpot() {
  const a = Date.parse(`${FROM}T00:00:00Z`) - DAY, b = Date.parse(`${TO}T00:00:00Z`) + 2 * DAY;
  for (let t = a; t < b; t += 300 * HOUR) {
    const f = join(CACHE, "coinbase", `${t}.json`);
    const rows = cached(f) ?? save(f, await getJson(`${CB}/products/BTC-USD/candles?granularity=3600&start=${new Date(t).toISOString()}&end=${new Date(Math.min(t + 300 * HOUR, b)).toISOString()}`, "c") || []);
    for (const [ts, , , open] of rows) spot[ts * 1000] = open;
  }
}

// hourly candles over the decision window: [end ms, yes bid close, yes ask close]
async function candles(m) {
  const f = join(CACHE, "candles", `${m.t}.json`), c = cached(f);
  if (c) return c;
  const s = Math.floor((m.close - 9 * HOUR) / 1000), e = Math.floor((m.close - 3 * HOUR) / 1000);
  const path = m.hist ? `/historical/markets/${m.t}/candlesticks` : `/series/KXBTCD/markets/${m.t}/candlesticks`;
  const d = await getJson(`${KB}${path}?start_ts=${s}&end_ts=${e}&period_interval=60`, "k");
  return save(f, (d?.candlesticks || []).map(k => [k.end_period_ts * 1000, num(k.yes_bid, "close"), num(k.yes_ask, "close")]));
}

console.log(`KALSHI 5PM BITCOIN, BUY THE 80c+ SIDE: ${SCORE ? "SCORE" : "PLUMBING"}; events closing ${FROM}..${TO}`);
await loadSpot();
const D = [];
for (const d of days) {
  const ms = await event(d);
  if (!ms.length) { D.push({ d, missing: "kalshi" }); continue; }
  const close = ms[0].close, S6 = spot[close - 6 * HOUR];
  if (!S6) { D.push({ d, missing: "spot" }); continue; }
  const near = ms.filter(m => Math.abs(m.K / S6 - 1) <= BAND_FETCH);
  const rows = [];
  for (const m of near) {
    const ks = await candles(m);
    for (const h of HOURS_BEFORE) {
      // Kalshi omits an hour with no activity, so the quote is the last candle
      // ending at or before the decision, at most 2 hours earlier.
      const at = close - h * HOUR, S = spot[at];
      const k = ks.filter(x => x[0] <= at && x[0] >= at - 2 * HOUR).at(-1);
      if (!k || !S) continue;
      const [, bid, ask] = k;
      rows.push({ d, h, K: m.K, dist: Math.abs(m.K / S - 1), bid, ask, yesAsk: ask > 0 && ask < 1 ? ask : null, noAsk: bid > 0 && bid < 1 ? 1 - bid : null, result: m.result });
    }
  }
  D.push({ d, close, strikes: ms.length, near: near.length, rows });
}
const have = D.filter(x => x.rows), inP = x => x.d >= FROM && x.d <= PRIMARY_TO;
const med = xs => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const prim = have.filter(inP);
const quoted6 = x => x.rows.filter(r => r.h === 6 && r.dist <= 0.05 && (r.yesAsk || r.noAsk)).length;
console.log(`  days ${days.length}: with an event ${have.length} (primary period ${prim.length}); no event ${D.filter(x => x.missing === "kalshi").length}; no spot ${D.filter(x => x.missing === "spot").length}`);
console.log(`  first event ${have[0]?.d}; per primary day: strikes median ${med(prim.map(x => x.strikes))}, within 10% ${med(prim.map(x => x.near))}, quoted within 5% at 6h ${med(prim.map(quoted6))}`);
const ok = prim.filter(x => quoted6(x) > 0).length >= 150;
console.log(ok ? "PLUMBING: clears" : "PLUMBING FAILS (needs 150 usable primary days): too short, stop");
console.log(`requests: Kalshi ${req.k} (${req.kRef} refused), Coinbase ${req.c}`);
if (!SCORE || !ok) process.exit(ok ? 0 : 1);

// ---- the rule ----
const fee = p => kalshiTakerFee(p, SIZE, 1) / SIZE;
// fav: the side bought must be the favourite on a two-sided quote (mid over 50c).
// Added after the first score: a one-sided book (bid 0, ask 99c) passed the
// committed "ask over 80c" test on the LONGSHOT side (see the plan's result).
function trade(r, { lo = 0.80, band = 0.05, fav = false } = {}) {
  if (r.dist > band) return null;
  if (fav && !(r.bid > 0 && r.ask < 1 && r.bid < r.ask)) return null;
  let side = null, price = null;
  if (r.yesAsk != null && r.yesAsk > lo + 1e-9 && r.yesAsk <= 0.99 + 1e-9) { side = "yes"; price = r.yesAsk; }
  else if (r.noAsk != null && r.noAsk > lo + 1e-9 && r.noAsk <= 0.99 + 1e-9) { side = "no"; price = r.noAsk; }
  if (!side) return null;
  if (fav && (side === "yes" ? (r.bid + r.ask) / 2 <= 0.5 : (r.bid + r.ask) / 2 >= 0.5)) return null;
  return { day: r.d, ctrs: SIZE, price, won: side === r.result, pnl: ((side === r.result ? 1 : 0) - price - fee(price)) * SIZE };
}
const cents = x => `${x >= 0 ? "+" : ""}${(100 * x).toFixed(2)}c`;
const sel = (from, to, h, o = {}) => have.filter(x => x.d >= from && x.d <= to).flatMap(x => x.rows.filter(r => r.h === h).map(r => trade(r, o)).filter(Boolean));
function line(label, T) {
  if (!T.length) return `  ${label.padEnd(40)} no trades`;
  const s = dayStats(T), won = T.filter(x => x.won).length / T.length, paid = T.reduce((a, x) => a + x.price, 0) / T.length;
  return `  ${label.padEnd(40)} ${String(T.length).padStart(6)} ${String(s.days).padStart(5)}d  ${cents(s.perCtr).padStart(8)}  t ${(s.t ?? 0).toFixed(2).padStart(6)}  won ${(100 * won).toFixed(1)}% at ${(100 * paid).toFixed(1)}c`;
}
const P = sel(FROM, PRIMARY_TO, 6, {});
const pd = [...new Set(P.map(x => x.day))].sort(), mid = pd[Math.floor(pd.length / 2)];
const P1 = P.filter(x => x.day < mid), P2 = P.filter(x => x.day >= mid);
const st = dayStats(P), s1 = dayStats(P1), s2 = dayStats(P2);
const pass = P.length >= 200 && st.days >= 60 && st.perCtr > 0 && (st.t ?? 0) >= 2 && s1.perCtr > 0 && s2.perCtr > 0;
console.log(`\nPRIMARY: 6h before, ask over 80c, within 5% of spot, ${FROM}..${PRIMARY_TO} (halves split ${mid})`);
console.log(`  ${"".padEnd(40)} trades  days  per ctr         t`);
console.log(line("rule", P)); console.log(line("first half", P1)); console.log(line("second half", P2));
console.log(pass ? "PASS on the bar: a CANDIDATE, forward record first" : "FAIL on the bar");
// the committed rule with the favourite fix, same cell otherwise; run after the first score
const F = sel(FROM, PRIMARY_TO, 6, { fav: true }), F1 = F.filter(x => x.day < mid), F2 = F.filter(x => x.day >= mid);
const sf = dayStats(F), passF = F.length >= 200 && sf.days >= 60 && sf.perCtr > 0 && (sf.t ?? 0) >= 2 && dayStats(F1).perCtr > 0 && dayStats(F2).perCtr > 0;
console.log(`\nCORRECTED (favourite on a two-sided quote; same cell, run after the first score)`);
console.log(line("rule", F)); console.log(line("first half", F1)); console.log(line("second half", F2));
console.log(passF ? "corrected: clears the bar" : "corrected: FAILS the bar");
console.log(`\nReference only (never a second chance)`);
console.log(line("decision 4h before", sel(FROM, PRIMARY_TO, 4, {})));
console.log(line("decision 8h before", sel(FROM, PRIMARY_TO, 8, {})));
console.log(line("threshold 70c", sel(FROM, PRIMARY_TO, 6, { lo: 0.70 })));
console.log(line("threshold 90c", sel(FROM, PRIMARY_TO, 6, { lo: 0.90 })));
console.log(line("within 2.5%", sel(FROM, PRIMARY_TO, 6, { band: 0.025 })));
console.log(line("within 10%", sel(FROM, PRIMARY_TO, 6, { band: 0.10 })));
console.log(line(`period already read ${SEEN_FROM}..${SEEN_TO}`, sel(SEEN_FROM, SEEN_TO, 6, {})));
console.log(line(`after it, 2026-11-29..${TO}`, sel("2026-11-29", TO, 6, {})));
// calibration on the primary cell's band: price paid against how often it won
const bands = [[0.80, 0.85], [0.85, 0.90], [0.90, 0.95], [0.95, 0.995]];
console.log(`\nPrimary trades by price paid`);
for (const [a, b] of bands) { const T = P.filter(x => x.price > a && x.price <= b); console.log(line(`${(100 * a).toFixed(0)}-${(100 * b).toFixed(0)}c`, T)); }
