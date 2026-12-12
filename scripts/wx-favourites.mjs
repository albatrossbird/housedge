// Selling weather favourites late (docs/research/wx-favourites-plan.md).
//   node scripts/wx-favourites.mjs --plumbing   coverage and entry counts only, no price compared with any result
//   node scripts/wx-favourites.mjs --score
// Public reads only: Kalshi series, settled markets and hourly candlesticks.
// Cached under .wxfav-cache/ (gitignored), never committed.
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { CLI_TO_STATION, cliFromRules, targetDateOf } from "../lib/weather.js";
import { STATION_TZ } from "../lib/wxBasis.js";
import { kalshiTakerFee } from "../lib/fees.js";

const has = f => process.argv.includes(`--${f}`);
const SCORE = has("score");
if (!SCORE && !has("plumbing")) { console.error("pass --plumbing or --score"); process.exit(2); }
const KB = "https://api.elections.kalshi.com/trade-api/v2", CACHE = ".wxfav-cache", SIZE = 10, HOUR = 3600000;
const FROM_DATE = "2025-06-01", TO_DATE = "2026-11-30", HALF_DATE = "2026-03-01", SOURCE_DATE = "2026-08-01";
const SINCE = Date.parse(`${FROM_DATE}T00:00:00Z`), UNTIL = Date.parse(`${TO_DATE}T00:00:00Z`) + 2 * 86400000;
// local STANDARD time offset, hours east of UTC (the climate day ignores daylight saving)
const STD = { "America/New_York": -5, "America/Chicago": -6, "America/Denver": -7, "America/Phoenix": -7, "America/Los_Angeles": -8 };
const HOURS = [7, 10, 13]; // decision hours, local standard time; 10 is the primary
for (const d of ["kalshi", "candles"]) mkdirSync(join(CACHE, d), { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const cached = f => existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : undefined;
const save = (f, v) => { writeFileSync(f + ".tmp", JSON.stringify(v)); renameSync(f + ".tmp", f); return v; };
let req = 0, refused = 0, nextAt = 0;
async function kget(path) {
  for (let i = 0; i < 8; i++) {
    const w = Math.max(0, nextAt - Date.now()); nextAt = Math.max(Date.now(), nextAt) + 220; await sleep(w); req++;
    let r;
    try { r = await fetch(KB + path); } catch { await sleep(1500 * 2 ** i); continue; }
    if (r.status === 429 || r.status >= 500) { refused++; const ra = Number(r.headers.get("retry-after")); await sleep(Number.isFinite(ra) && ra > 0 ? ra * 1000 : 1500 * 2 ** i); continue; }
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`GET ${path.slice(0, 100)} -> ${r.status}`);
    return r.json();
  }
  throw new Error(`GET ${path.slice(0, 100)}: still refused after 8 tries`);
}
const num = (o, k) => { const v = Number(o?.[`${k}_dollars`] ?? o?.[k]); return Number.isFinite(v) ? v : null; };

// ---- the universe ----
const cutoff = await kget("/historical/cutoff");
const marketCut = Date.parse(cutoff.market_settled_ts);
async function seriesList() {
  const f = join(CACHE, "kalshi", "series.json"), c = cached(f);
  if (c) return c;
  const d = await kget(`/series?category=${encodeURIComponent("Climate and Weather")}`);
  return save(f, (d?.series || []).filter(s => /^KXHIGH/.test(s.ticker))
    .map(s => ({ ticker: s.ticker, mult: Number.isFinite(Number(s.fee_multiplier)) ? Number(s.fee_multiplier) : 1 }))
    .sort((a, b) => a.ticker.localeCompare(b.ticker)));
}
async function settled(series) {
  const f = join(CACHE, "kalshi", `${series}.json`), c = cached(f);
  if (c) return c;
  const out = new Map();
  const keep = (m, hist) => {
    const close = Date.parse(m.close_time), date = targetDateOf(m.ticker);
    if (date && date >= FROM_DATE && date <= TO_DATE && (m.result === "yes" || m.result === "no"))
      out.set(m.ticker, { t: m.ticker, ev: m.event_ticker, date, result: m.result, cli: cliFromRules(m.rules_primary), hist });
    return close;
  };
  let cursor = "";
  do {
    const d = await kget(`/markets?series_ticker=${series}&status=settled&min_close_ts=${Math.floor(Math.max(SINCE, marketCut - 86400000) / 1000)}&max_close_ts=${Math.floor(UNTIL / 1000)}&limit=1000${cursor ? `&cursor=${cursor}` : ""}`);
    (d?.markets || []).forEach(m => keep(m, false)); cursor = (d?.markets || []).length ? d?.cursor || "" : "";
  } while (cursor);
  let oldest = Infinity; cursor = "";
  do {
    const d = await kget(`/historical/markets?series_ticker=${series}&limit=1000${cursor ? `&cursor=${cursor}` : ""}`);
    for (const m of d?.markets || []) oldest = Math.min(oldest, keep(m, true));
    cursor = (d?.markets || []).length ? d?.cursor || "" : "";
  } while (cursor && oldest >= SINCE);
  return save(f, [...out.values()]);
}
const dayStart = (date, tz) => Date.parse(`${date}T00:00:00Z`) - STD[tz] * HOUR;
// hourly candles over the decision hours: [end ms, yes bid close, yes ask close]
async function candles(m) {
  const f = join(CACHE, "candles", `${m.t}.json`), c = cached(f);
  if (c) return c;
  const s0 = dayStart(m.date, m.tz), s = Math.floor((s0 + (HOURS[0] - 1) * HOUR) / 1000), e = Math.floor((s0 + HOURS.at(-1) * HOUR) / 1000);
  const path = m.hist ? `/historical/markets/${m.t}/candlesticks` : `/series/${m.series}/markets/${m.t}/candlesticks`;
  const d = await kget(`${path}?start_ts=${s}&end_ts=${e}&period_interval=60`);
  return save(f, (d?.candlesticks || []).map(k => [k.end_period_ts * 1000, num(k.yes_bid, "close"), num(k.yes_ask, "close")]));
}

// the quote at a decision hour: the candle that ENDS exactly then
function quote(m, ks, hour) {
  const at = dayStart(m.date, m.tz) + hour * HOUR, k = ks.find(x => x[0] === at);
  if (!k) return null;
  const [, bid, ask] = k;
  if (!(bid > 0 && ask > 0 && ask < 1 && ask >= bid)) return null;
  return { bid, ask, mid: (bid + ask) / 2 };
}
// one entry per event: the highest-mid market in the band, buy NO at 1 - bid
function entry(evMarkets, { hour = 10, lo = 0.75, hi = 0.95, maxSpread = 0.05 } = {}) {
  let best = null;
  for (const m of evMarkets) {
    const q = quote(m, K.get(m.t) || [], hour);
    if (!q || (maxSpread !== null && q.ask - q.bid > maxSpread + 1e-9)) continue;
    if (q.mid < lo - 1e-9 || q.mid > hi + 1e-9) continue;
    if (!best || q.mid > best.q.mid) best = { m, q };
  }
  return best && { m: best.m, mid: best.q.mid, price: 1 - best.q.bid };
}

console.log(`WEATHER FAVOURITES LATE: ${SCORE ? "SCORE" : "PLUMBING (no price compared with any result)"}; target dates ${FROM_DATE}..${TO_DATE}`);
const S = await seriesList(), M = [], skipped = {};
for (const s of S) {
  const ms = await settled(s.ticker);
  const clis = [...new Set(ms.map(m => m.cli).filter(Boolean))];
  for (const m of ms) {
    const icao = CLI_TO_STATION[m.cli || (clis.length === 1 ? clis[0] : null)], tz = STATION_TZ[icao];
    if (!icao || !tz || !STD[tz]) { skipped[s.ticker] = (skipped[s.ticker] || 0) + 1; continue; }
    M.push({ ...m, series: s.ticker, mult: s.mult, tz });
  }
  console.error(`  ${s.ticker}: ${ms.length} settled in range, ${req} requests`);
}
const EV = new Map(); for (const m of M) (EV.get(m.ev) || EV.set(m.ev, []).get(m.ev)).push(m);
console.log(`  series ${new Set(M.map(m => m.series)).size}; skipped (no US station): ${JSON.stringify(skipped)}`);
console.log(`  settled markets ${M.length} in ${EV.size} events (${M.filter(m => m.hist).length} from the historical tier)`);
const K = new Map(); let n = 0;
for (const m of M) { K.set(m.t, await candles(m)); if (++n % 2000 === 0) console.error(`  candles ${n}/${M.length}, ${req} requests (${refused} refused)`); }
const evQuoted = [...EV.values()].filter(ms => ms.some(m => quote(m, K.get(m.t), 10))).length;
const entries = [...EV.values()].map(ms => entry(ms)).filter(Boolean);
const dates = new Set(entries.map(e => e.m.date));
console.log(`  events with a usable quote at 10:00 LST: ${evQuoted} of ${EV.size} (${(100 * evQuoted / EV.size).toFixed(1)}%)`);
console.log(`  primary entries: ${entries.length} on ${dates.size} dates`);
const ok = evQuoted >= 0.8 * EV.size && entries.length >= 200;
console.log(ok ? "PLUMBING: clears" : "PLUMBING FAILS (needs 80% quoted and 200 entries): untestable, not a fail");
console.log(`requests: Kalshi ${req} (${refused} refused)`);
if (!SCORE || !ok) process.exit(ok ? 0 : 1);

// ---- scoring ----
function trades(opts = {}, filter = () => true) {
  const out = [];
  for (const ms of EV.values()) {
    const e = entry(ms.filter(filter), opts); if (!e) continue;
    const won = e.m.result === "no", fee = kalshiTakerFee(e.price, SIZE, e.m.mult);
    out.push({ date: e.m.date, series: e.m.series, mid: e.mid, price: e.price, won, pnl: ((won ? 1 : 0) - e.price) * SIZE - fee });
  }
  return out;
}
// mean per contract and t, trades clustered by target date
function stats(ts) {
  if (!ts.length) return { n: 0 };
  const by = new Map(); for (const x of ts) by.set(x.date, (by.get(x.date) || 0) + x.pnl);
  const tot = ts.reduce((a, x) => a + x.pnl, 0), ctr = ts.length * SIZE, mean = tot / ctr;
  const g = [...by.entries()].map(([d, p]) => [p, ts.filter(x => x.date === d).length * SIZE]);
  const G = g.length, se = G > 1 ? Math.sqrt(G / (G - 1) * g.reduce((a, [p, c]) => a + (p - mean * c) ** 2, 0)) / ctr : NaN;
  return { n: ts.length, dates: G, won: ts.filter(x => x.won).length / ts.length, paid: ts.reduce((a, x) => a + x.price, 0) / ts.length, mean, t: mean / se };
}
const fmt = (label, s) => s.n ? `${label.padEnd(34)} ${String(s.n).padStart(5)} ${String(s.dates).padStart(5)}  ${(100 * s.won).toFixed(1).padStart(5)}%  ${(100 * s.paid).toFixed(1).padStart(5)}c  ${(100 * s.mean >= 0 ? "+" : "") + (100 * s.mean).toFixed(2)}c  t ${s.t.toFixed(2)}` : `${label.padEnd(34)}     0`;
console.log(`\n${"cell".padEnd(34)} trades dates  NO won  NO paid  per contract`);
const P = trades(), sP = stats(P), h1 = stats(P.filter(x => x.date < HALF_DATE)), h2 = stats(P.filter(x => x.date >= HALF_DATE));
console.log(fmt("PRIMARY (10:00 LST, 75-95c, <=5c)", sP));
console.log(fmt("  half 1 (before 2026-03-01)", h1));
console.log(fmt("  half 2 (from 2026-03-01)", h2));
const pass = sP.n >= 200 && sP.dates >= 60 && sP.mean > 0 && sP.t >= 2 && h1.mean > 0 && h2.mean > 0;
console.log(`\nVERDICT: ${pass ? "PASS" : "FAIL"} (bar: t >= 2 by date, both halves > 0, 200 trades on 60 dates)`);
console.log("\nReference only (never a second chance)");
console.log(fmt("07:00 LST", stats(trades({ hour: 7 }))));
console.log(fmt("13:00 LST", stats(trades({ hour: 13 }))));
console.log(fmt("band 65-75c", stats(trades({ lo: 0.65, hi: 0.75 }))));
console.log(fmt("band 95-98c", stats(trades({ lo: 0.95, hi: 0.98 }))));
console.log(fmt("no spread limit", stats(trades({ maxSpread: null }))));
console.log(fmt("before 2026-08-01", stats(P.filter(x => x.date < SOURCE_DATE))));
console.log(fmt("from 2026-08-01", stats(P.filter(x => x.date >= SOURCE_DATE))));
const season = d => ({ "12": "DJF", "01": "DJF", "02": "DJF", "03": "MAM", "04": "MAM", "05": "MAM", "06": "JJA", "07": "JJA", "08": "JJA" }[d.slice(5, 7)] || "SON");
for (const s of ["DJF", "MAM", "JJA", "SON"]) console.log(fmt(`season ${s}`, stats(P.filter(x => season(x.date) === s))));
for (const s of [...new Set(P.map(x => x.series))].sort()) console.log(fmt(s, stats(P.filter(x => x.series === s))));
console.log("\nCalibration at 10:00 LST, every quoted market (YES mid bucket: markets, YES won)");
const cal = new Map();
for (const m of M) { const q = quote(m, K.get(m.t) || [], 10); if (!q) continue; const b = Math.min(19, Math.floor(q.mid * 20)); const c = cal.get(b) || [0, 0]; c[0]++; if (m.result === "yes") c[1]++; cal.set(b, c); }
for (const [b, [nm, y]] of [...cal.entries()].sort((a, b) => a[0] - b[0])) console.log(`  ${(b * 5).toString().padStart(2)}-${b * 5 + 5}c  ${String(nm).padStart(6)}  ${(100 * y / nm).toFixed(1)}%`);
console.log(`requests: Kalshi ${req} (${refused} refused)`);
