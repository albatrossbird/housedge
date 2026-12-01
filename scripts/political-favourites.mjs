// Political favourites on Kalshi (docs/research/political-favourites-plan.md).
//   node scripts/political-favourites.mjs --plumbing   data checks only, no price compared with any result
//   node scripts/political-favourites.mjs --score
// Public reads only: Kalshi series, settled markets and daily candlesticks.
// Cached under .polfav-cache/ (gitignored), never committed.
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { kalshiTakerFee } from "../lib/fees.js";

const has = f => process.argv.includes(`--${f}`);
const SCORE = has("score");
if (!SCORE && !has("plumbing")) { console.error("pass --plumbing or --score"); process.exit(2); }
const KB = "https://api.elections.kalshi.com/trade-api/v2", CACHE = ".polfav-cache", DAY = 86400000, YEAR = 365 * DAY, SIZE = 10;
const FROM = Date.parse("2025-12-01T00:00:00Z"), TO = Date.parse("2026-11-28T00:00:00Z"), HALF = Date.parse("2026-06-01T00:00:00Z"), MIN_VOL = 5000;
for (const d of ["series", "candles"]) mkdirSync(join(CACHE, d), { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cached = f => existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : undefined;
const save = (f, v) => { writeFileSync(f + ".tmp", JSON.stringify(v)); renameSync(f + ".tmp", f); return v; };
let req = 0, refused = 0, nextAt = 0;
async function kget(path) {
  for (let i = 0; i < 8; i++) {
    const w = Math.max(0, nextAt - Date.now()); nextAt = Math.max(Date.now(), nextAt) + 200; await sleep(w); req++;
    let r;
    try { r = await fetch(KB + path); } catch { await sleep(1000 * 2 ** i); continue; }
    if (r.status === 429 || r.status >= 500) { refused++; const ra = Number(r.headers.get("retry-after")); await sleep(Number.isFinite(ra) && ra > 0 ? ra * 1000 : 1500 * 2 ** i); continue; }
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`GET ${path.slice(0, 100)} -> ${r.status}`);
    return r.json();
  }
  throw new Error(`GET ${path.slice(0, 100)}: still refused after 8 tries`);
}
const num = (o, k) => Number(o?.[`${k}_dollars`] ?? o?.[k]);

// ---- the universe ----
async function seriesList() {
  const f = join(CACHE, "series.json"), c = cached(f);
  if (c) return c;
  const out = [];
  for (const cat of ["Politics", "Elections"]) {
    const d = await kget(`/series?category=${cat}`);
    for (const s of d?.series || []) out.push({ ticker: s.ticker, cat, mult: Number.isFinite(Number(s.fee_multiplier)) ? Number(s.fee_multiplier) : 1 });
  }
  const seen = new Set();
  return save(f, out.filter(s => !seen.has(s.ticker) && seen.add(s.ticker)));
}
async function settled(s) {
  const f = join(CACHE, "series", `${s.ticker}.json`), c = cached(f);
  if (c) return c;
  const out = new Map(), keep = (m, hist) => {
    const close = Date.parse(m.close_time), vol = Number(m.volume_fp ?? m.volume);
    if (close >= FROM && close < TO && (m.result === "yes" || m.result === "no") && vol >= MIN_VOL)
      out.set(m.ticker, { t: m.ticker, ev: m.event_ticker, s: s.ticker, cat: s.cat, mult: s.mult, open: Date.parse(m.open_time), close, result: m.result, vol, hist });
  };
  for (const [base, hist] of [[`/markets?series_ticker=${s.ticker}&status=settled&min_close_ts=${Math.floor(FROM / 1000)}`, false], [`/historical/markets?series_ticker=${s.ticker}`, true]]) {
    let cursor = "";
    do {
      const d = await kget(`${base}&limit=1000${cursor ? `&cursor=${cursor}` : ""}`);
      for (const m of d?.markets || []) keep(m, hist);
      cursor = (d?.markets || []).length ? d?.cursor || "" : "";
    } while (cursor);
  }
  return save(f, [...out.values()]);
}
async function candles(m) {
  const f = join(CACHE, "candles", `${m.t}.json`), c = cached(f);
  if (c) return c;
  const s = Math.floor(Math.max(m.open, FROM - 400 * DAY) / 1000), e = Math.ceil(m.close / 1000);
  const path = m.hist ? `/historical/markets/${m.t}/candlesticks` : `/series/${m.s}/markets/${m.t}/candlesticks`;
  const d = await kget(`${path}?start_ts=${s}&end_ts=${e}&period_interval=1440`);
  return save(f, (d?.candlesticks || []).map(k => [k.end_period_ts * 1000, num(k.yes_bid, "close"), num(k.yes_ask, "close")]));
}

// Monday in New York: the candle that covers it ends at 00:00 ET Tuesday
const etDay = t => new Date(t - 1000).toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short" });
function entry(m, ks, { lo = 0.60, hi = 0.90, maxSpread = 0.05 } = {}) {
  for (const [end, bid, ask] of ks) {
    if (end > m.close || etDay(end) !== "Mon") continue;
    if (!(bid > 0 && ask > 0 && ask < 1 && ask >= bid)) continue;
    if (maxSpread !== null && ask - bid > maxSpread + 1e-9) continue;
    const noAsk = 1 - bid;
    const side = ask >= lo - 1e-9 && ask <= hi + 1e-9 ? "yes" : (noAsk >= lo - 1e-9 && noAsk <= hi + 1e-9 ? "no" : null);
    if (!side) continue;
    const price = side === "yes" ? ask : noAsk;
    return { side, price, at: end };
  }
  return null;
}

console.log(`POLITICAL FAVOURITES ON KALSHI: ${SCORE ? "SCORE" : "PLUMBING"}; markets closing 2025-12-01..2026-11-27, ${MIN_VOL}+ contracts`);
const S = await seriesList();
const M = [];
for (const s of S) M.push(...await settled(s));
const events = new Set(M.map(m => m.ev));
console.log(`  series ${S.length} (${S.filter(s => s.cat === "Politics").length} Politics, ${S.filter(s => s.cat === "Elections").length} Elections); settled markets in range with ${MIN_VOL}+ contracts: ${M.length} in ${events.size} events (${M.filter(m => m.hist).length} from the historical tier)`);
const K = new Map(); let empty = 0, withEntry = 0;
for (const m of M) { const ks = await candles(m); K.set(m.t, ks); if (!ks.length) empty++; else if (entry(m, ks)) withEntry++; }
console.log(`  markets with no daily candles ${empty}; with a primary entry ${withEntry} in ${new Set(M.filter(m => K.get(m.t).length && entry(m, K.get(m.t))).map(m => m.ev)).size} events`);
const ok = withEntry >= 200;
console.log(ok ? "PLUMBING: clears" : "PLUMBING FAILS (needs 200 entries)");
if (!SCORE) { console.log(`requests: Kalshi ${req} (${refused} refused)`); process.exit(0); }
if (!ok) process.exit(1);

// ---- the rule ----
function trades(opts = {}, filter = () => true) {
  const out = [];
  for (const m of M) {
    if (!filter(m)) continue;
    const e = entry(m, K.get(m.t) || [], opts); if (!e) continue;
    const won = e.side === m.result, fee = kalshiTakerFee(e.price, SIZE, m.mult);
    out.push({ ev: m.ev, half: m.close < HALF ? 1 : 2, price: e.price, won, pnl: ((won ? 1 : 0) - e.price) * SIZE - fee, cost: e.price * SIZE + fee, days: (m.close - e.at) / DAY, cat: m.cat });
  }
  return out;
}
function stats(T) {
  const by = new Map(); for (const x of T) by.set(x.ev, (by.get(x.ev) || 0) + x.pnl);
  const v = [...by.values()], n = v.length, mean = n ? v.reduce((a, b) => a + b, 0) / n : 0;
  const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  const pnl = T.reduce((a, x) => a + x.pnl, 0), ctrs = T.length * SIZE;
  const capDays = T.reduce((a, x) => a + x.cost * Math.max(x.days, 1), 0);
  return { n: T.length, ev: n, perCtr: ctrs ? pnl / ctrs : 0, t: sd > 0 ? mean / (sd / Math.sqrt(n)) : 0, won: T.filter(x => x.won).length / (T.length || 1), paid: T.reduce((a, x) => a + x.price, 0) / (T.length || 1), roc: capDays ? pnl / capDays * 365 : 0, days: T.length ? T.map(x => x.days).sort((a, b) => a - b)[Math.floor(T.length / 2)] : 0 };
}
const c = x => `${x >= 0 ? "+" : ""}${(100 * x).toFixed(2)}c`;
const row = (label, T) => { const s = stats(T); return `  ${label.padEnd(34)} ${String(s.n).padStart(5)} ${String(s.ev).padStart(5)}  ${(100 * s.won).toFixed(1).padStart(5)}%  ${s.paid.toFixed(3)}  ${c(s.perCtr).padStart(8)}  t ${s.t.toFixed(2).padStart(6)}  ${(100 * s.roc).toFixed(1).padStart(6)}%/yr  ${s.days.toFixed(0).padStart(4)}d`; };
const HEAD = `  ${"".padEnd(34)} trades events  won    paid   per ctr        t   on capital  median hold`;
const P = trades();
console.log(`\nTHE PRIMARY: first Monday a side's ask is 60-90c with a spread of 5c or less, buy that side, hold; 10 contracts; t by event`);
console.log(HEAD); console.log(row("rule", P)); console.log(row("  closes before 2026-06-01", P.filter(x => x.half === 1))); console.log(row("  closes from 2026-06-01", P.filter(x => x.half === 2)));
const st = stats(P), s1 = stats(P.filter(x => x.half === 1)), s2 = stats(P.filter(x => x.half === 2));
const pass = st.n >= 200 && st.ev >= 60 && st.perCtr > 0 && st.t >= 2 && s1.perCtr > 0 && s2.perCtr > 0;
console.log(`VERDICT: ${pass ? "PASS" : "FAIL"}  (${c(st.perCtr)} t ${st.t.toFixed(2)}; halves ${c(s1.perCtr)} / ${c(s2.perCtr)}; ${st.n} trades in ${st.ev} events; ${(100 * st.roc).toFixed(1)}% a year on capital)`);

console.log("\nREFERENCE ONLY (never a second chance)");
console.log(HEAD);
console.log(row("band 50-60c", trades({ lo: 0.50, hi: 0.60 })));
console.log(row("band 90-97c", trades({ lo: 0.90, hi: 0.97 })));
console.log(row("Politics series only", trades({}, m => m.cat === "Politics")));
console.log(row("Elections series only", trades({}, m => m.cat === "Elections")));
console.log(row("no spread limit", trades({ maxSpread: null })));
for (const [lo, hi] of [[0, 30], [30, 90], [90, 180], [180, 1e9]]) console.log(row(`  held ${lo}-${hi < 1e9 ? hi : "+"} days`, P.filter(x => x.days >= lo && x.days < hi)));
console.log("\n  calibration, primary entries:");
for (let b = 0.60; b < 0.90; b += 0.05) { const T = P.filter(x => x.price >= b - 1e-9 && x.price < b + 0.05 - 1e-9); if (T.length) console.log(`    paid ${b.toFixed(2)}-${(b + 0.05).toFixed(2)}: ${String(T.length).padStart(5)} trades, paid ${(T.reduce((a, x) => a + x.price, 0) / T.length).toFixed(3)}, won ${(T.filter(x => x.won).length / T.length).toFixed(3)}`); }
console.log(`\nrequests: Kalshi ${req} (${refused} refused). Upper bound: a day's closing quote is not depth.`);
