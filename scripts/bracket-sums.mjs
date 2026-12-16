// Bracket sums on Kalshi's daily temperature ladders (docs/research/bracket-sums-plan.md).
//   node scripts/bracket-sums.mjs --plumbing   data checks only, no sum computed
//   node scripts/bracket-sums.mjs --score
// Public reads only: Kalshi markets and 1-minute candlesticks. Cached under
// .bsum-cache/ (gitignored): recorded Kalshi data is never committed.
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { kalshiTakerFee } from "../lib/fees.js";

const has = f => process.argv.includes(`--${f}`);
const SCORE = has("score");
const KB = "https://api.elections.kalshi.com/trade-api/v2";
const CACHE = ".bsum-cache", MIN = 60, SETS = 10;
const FROM = "2026-11-14", TO = "2026-12-13", SPLIT = "2026-11-29";
const GAS = ["KXAAAGASD", "KXAAAGASW"];
for (const d of ["markets", "candles", "series"]) mkdirSync(join(CACHE, d), { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cached = f => existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : undefined;
const save = (f, v) => { writeFileSync(f + ".tmp", JSON.stringify(v)); renameSync(f + ".tmp", f); return v; };
const req = { n: 0, refused: 0 };
let nextAt = 0;
async function getJson(url) {
  for (let i = 0; i < 8; i++) {
    const w = Math.max(0, nextAt - Date.now()); nextAt = Math.max(Date.now(), nextAt) + 220; await sleep(w);
    req.n++;
    let r;
    try { r = await fetch(url); } catch { await sleep(1000 * 2 ** i); continue; }
    if (r.status === 429 || r.status >= 500) { req.refused++; const ra = Number(r.headers.get("retry-after")); await sleep(Number.isFinite(ra) && ra > 0 ? ra * 1000 : 1500 * 2 ** i); continue; }
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`GET ${url.slice(0, 160)} -> ${r.status}`);
    return r.json();
  }
  throw new Error(`GET ${url.slice(0, 160)}: still refused after 8 tries`);
}
const dol = (o, k) => { const d = Number(o?.[`${k}_dollars`]); return Number.isFinite(d) ? d : null; };
const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
// KXHIGHNY-26NOV14 -> 2026-11-14
const tickerDate = ev => { const m = /-(\d{2})([A-Z]{3})(\d{2})$/.exec(ev); const mo = m ? MON.indexOf(m[2]) : -1; return mo < 0 ? null : `20${m[1]}-${String(mo + 1).padStart(2, "0")}-${m[3]}`; };
const ts = d => Math.floor(Date.parse(d) / 1000);

async function seriesList() {
  const f = join(CACHE, "series", "weather.json");
  const all = cached(f) ?? save(f, ((await getJson(`${KB}/series?category=${encodeURIComponent("Climate and Weather")}`))?.series || []).map(s => ({ t: s.ticker, title: s.title })));
  return all;
}
async function seriesMeta(t) {
  const f = join(CACHE, "series", `${t}.json`), c = cached(f);
  if (c) return c;
  const s = (await getJson(`${KB}/series/${t}`))?.series;
  const evs = {};
  for (let cur = "", p = 0; p < 20; p++) {
    const r = await getJson(`${KB}/events?series_ticker=${t}&limit=200${cur ? `&cursor=${cur}` : ""}`);
    for (const e of r?.events || []) evs[e.event_ticker] = !!e.mutually_exclusive;
    cur = r?.cursor; if (!cur || !(r?.events || []).length) break;
  }
  return save(f, { mult: Number(s?.fee_multiplier ?? 1) || 1, feeType: s?.fee_type ?? null, exclusive: evs });
}
// every market of the series closing in the window (a day of slack each side)
async function markets(t) {
  const f = join(CACHE, "markets", `${t}.json`), c = cached(f);
  if (c) return c;
  const out = [];
  for (let cur = "", p = 0; p < 30; p++) {
    const r = await getJson(`${KB}/markets?series_ticker=${t}&min_close_ts=${ts(`${FROM}T00:00:00Z`)}&max_close_ts=${ts(`${TO}T00:00:00Z`) + 3 * 86400}&limit=1000${cur ? `&cursor=${cur}` : ""}`);
    for (const m of r?.markets || []) out.push({ t: m.ticker, ev: m.event_ticker, st: m.strike_type, lo: m.floor_strike ?? null, hi: m.cap_strike ?? null, open: ts(m.open_time), close: ts(m.close_time), result: m.result || null });
    cur = r?.cursor; if (!cur || !(r?.markets || []).length) break;
  }
  return save(f, out);
}
// 1-minute candles, stored only where the quote changed: [end s, yes bid, yes ask]; n = candles Kalshi sent
async function candles(series, m) {
  const f = join(CACHE, "candles", `${m.t}.json`), c = cached(f);
  if (c) return c;
  const s = Math.max(m.open, m.close - 4500 * MIN);
  const d = await getJson(`${KB}/series/${series}/markets/${m.t}/candlesticks?start_ts=${s}&end_ts=${m.close}&period_interval=1`);
  const q = []; let n = 0;
  for (const k of d?.candlesticks || []) {
    n++;
    const b = dol(k.yes_bid, "close"), a = dol(k.yes_ask, "close"), last = q.at(-1);
    if (!last || last[1] !== b || last[2] !== a) q.push([k.end_period_ts, b, a]);
  }
  return save(f, { n, span: Math.round((m.close - s) / MIN), q });
}

console.log(`KALSHI DAILY TEMPERATURE LADDERS, BRACKET SUMS: ${SCORE ? "SCORE" : "PLUMBING"}; event dates ${FROM}..${TO}`);
const wx = await seriesList();
const HIGH = wx.filter(s => s.t.startsWith("KXHIGH")).map(s => s.t).sort();
const LOW = wx.filter(s => s.t.startsWith("KXLOW")).map(s => s.t).sort();
console.log(`  weather series ${wx.length}: KXHIGH* ${HIGH.length}, KXLOW* ${LOW.length}`);

// events of a family, with the plan's structural rule
async function family(seriesTickers, { ladder = false } = {}) {
  const evs = [], drop = { notExclusive: 0, legs: 0, yes: 0 };
  for (const s of seriesTickers) {
    const meta = await seriesMeta(s), ms = await markets(s), by = {};
    for (const m of ms) (by[m.ev] ??= []).push(m);
    for (const [ev, legs] of Object.entries(by)) {
      const date = ladder ? new Date(legs[0].close * 1000).toISOString().slice(0, 10) : tickerDate(ev);
      if (!date || date < FROM || date > TO) continue;
      if (ladder) {
        const up = legs.filter(m => m.st === "greater" && m.lo != null).sort((a, b) => a.lo - b.lo);
        if (up.length < 2) { drop.legs++; continue; }
        evs.push({ s, ev, date, mult: meta.mult, legs: up });
        continue;
      }
      if (!meta.exclusive[ev]) { drop.notExclusive++; continue; }
      if (legs.length !== 6) { drop.legs++; continue; }
      if (legs.filter(m => m.result === "yes").length !== 1) { drop.yes++; continue; }
      evs.push({ s, ev, date, mult: meta.mult, legs });
    }
  }
  return { evs, drop };
}
async function load(fam) { for (const e of fam.evs) { e.c = []; for (const m of e.legs) e.c.push(await candles(e.s, m)); } }

const fHigh = await family(HIGH);
await load(fHigh);
const perDay = {}; for (const e of fHigh.evs) perDay[e.date] = (perDay[e.date] || 0) + 1;
const goodDays = Object.values(perDay).filter(n => n >= 10).length;
const share = fHigh.evs.flatMap(e => e.c.map(c => c.span ? c.n / c.span : 0)).sort((a, b) => a - b);
console.log(`  daily highs: ${fHigh.evs.length} events on ${Object.keys(perDay).length} days (${goodDays} days with 10+); dropped: not exclusive ${fHigh.drop.notExclusive}, not six legs ${fHigh.drop.legs}, not one YES ${fHigh.drop.yes}`);
console.log(`  fee multipliers: ${[...new Set(fHigh.evs.map(e => e.mult))].join(", ")}; minutes with a candle, per leg: median ${(100 * (share[Math.floor(share.length / 2)] || 0)).toFixed(0)}%, 10th pct ${(100 * (share[Math.floor(share.length / 10)] || 0)).toFixed(0)}%`);

// carry-forward check on OPEN markets (outside the window): live quote against the candles
async function carryCheck() {
  const f = join(CACHE, "series", "carry-check.json"), c = cached(f);
  if (c) return c;
  const live = [];
  for (const s of HIGH) {
    if (live.length >= 60) break;
    const r = await getJson(`${KB}/markets?series_ticker=${s}&status=open&limit=100`);
    for (const m of (r?.markets || []).slice(0, 6)) live.push({ s, t: m.ticker, at: Math.floor(Date.now() / 1000), bid: dol(m, "yes_bid"), ask: dol(m, "yes_ask"), open: ts(m.open_time) });
  }
  const sample = live.slice(0, 60);
  await sleep(100000);   // let the minute each quote was read in finish
  let ok = 0, noCandle = 0; const bad = [];
  for (const m of sample) {
    const d = await getJson(`${KB}/series/${m.s}/markets/${m.t}/candlesticks?start_ts=${Math.max(m.open, m.at - 3000 * MIN)}&end_ts=${m.at + 300}&period_interval=1`);
    const ks = (d?.candlesticks || []).map(k => [k.end_period_ts, dol(k.yes_bid, "close"), dol(k.yes_ask, "close")]);
    const floor = m.at - (m.at % MIN), ceil = floor + MIN;
    const atOrBefore = t => ks.filter(k => k[0] <= t).at(-1);
    const cands = [atOrBefore(floor), atOrBefore(ceil)].filter(Boolean);
    if (!cands.length) { noCandle++; continue; }
    const eq = (a, b) => Math.abs((a ?? 0) - (b ?? 0)) < 1e-9;
    if (cands.some(k => eq(k[1], m.bid) && eq(k[2], m.ask))) ok++; else bad.push(`${m.t} live ${m.bid}/${m.ask} candle ${cands.at(-1)[1]}/${cands.at(-1)[2]}`);
  }
  return save(f, { asked: sample.length, ok, noCandle, bad: bad.slice(0, 8) });
}
const cc = await carryCheck();
const ccShare = cc.asked - cc.noCandle > 0 ? cc.ok / (cc.asked - cc.noCandle) : 0;
console.log(`  carry-forward check: ${cc.ok} of ${cc.asked - cc.noCandle} open markets match their last candle (${(100 * ccShare).toFixed(0)}%); no candle yet ${cc.noCandle}`);
for (const b of cc.bad) console.log(`    mismatch: ${b}`);
const ok = goodDays >= 20 && ccShare >= 0.9;
console.log(ok ? "PLUMBING: clears" : "PLUMBING FAILS (needs 20 days with 10+ events and a 90% carry-forward match): stop");
console.log(`requests ${req.n} (${req.refused} refused)`);
if (!SCORE || !ok) process.exit(ok ? 0 : 1);

// ---- the rule ----
const fee = (p, mult) => kalshiTakerFee(p, SETS, mult) / SETS;
// per minute: locked profit a set on each side, from carried-forward quotes
function gaps(e, ladder) {
  const start = Math.max(...e.c.map(c => c.q[0]?.[0] ?? Infinity)), end = Math.min(...e.legs.map(m => m.close));
  if (!Number.isFinite(start) || start >= end) return null;
  const ptr = e.c.map(() => 0), over = [], under = [];
  for (let t = start; t <= end; t += MIN) {
    const q = e.c.map((c, i) => { while (ptr[i] + 1 < c.q.length && c.q[ptr[i] + 1][0] <= t) ptr[i]++; return c.q[ptr[i]]; });
    if (ladder) {
      // a higher strike's bid over a lower strike's ask
      let best = -Infinity;
      for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) {
        const a = q[i][2], b = q[j][1];
        if (!(a > 0 && a < 1 && b > 0 && b < 1)) continue;
        best = Math.max(best, b - a - fee(a, e.mult) - fee(1 - b, e.mult));
      }
      over.push(best); under.push(-Infinity);
      continue;
    }
    let sb = 0, fb = 0, sa = 0, fa = 0, allAsk = true;
    for (const [, b, a] of q) {
      if (b > 0 && b < 1) { sb += b; fb += fee(1 - b, e.mult); }
      if (a > 0 && a < 1) { sa += a; fa += fee(a, e.mult); } else allAsk = false;
    }
    over.push(sb - 1 - fb); under.push(allAsk ? 1 - sa - fa : -Infinity);
  }
  return { start, end, over, under };
}
// one entry per run of consecutive open minutes, taken `delay` minutes in
function episodes(arr, th, delay) {
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    if (!(arr[i] >= th - 1e-9)) continue;
    let j = i; while (j + 1 < arr.length && arr[j + 1] >= th - 1e-9) j++;
    out.push({ i, len: j - i + 1, entry: j - i >= delay ? arr[i + delay] : null });
    i = j;
  }
  return out;
}
function run(fam, { th = 0.01, delay = 1, side = "both", late = null, ladder = false } = {}) {
  const T = [];
  for (const e of fam.evs) {
    const g = e.g ??= gaps(e, ladder); if (!g) continue;
    for (const s of side === "both" ? ["over", "under"] : [side]) for (const ep of episodes(g[s], th, delay)) {
      const at = g.start + (ep.i + delay) * MIN, isLate = g.end - at <= 6 * 3600;
      if (late != null && isLate !== late) continue;
      T.push({ date: e.date, ev: e.ev, side: s, len: ep.len, usd: ep.entry == null ? null : ep.entry * SETS });
    }
  }
  return T;
}
const DAYS = (Date.parse(TO) - Date.parse(FROM)) / 86400000 + 1, H1 = (Date.parse(SPLIT) - Date.parse(FROM)) / 86400000, H2 = DAYS - H1;
const sum = T => T.reduce((a, x) => a + (x.usd ?? 0), 0);
const usd = x => `$${x.toFixed(2)}`;
function line(label, T, days = DAYS) {
  const E = T.filter(x => x.usd != null);
  return `  ${label.padEnd(34)} gaps ${String(T.length).padStart(6)}  still there ${String(E.length).padStart(6)}  on ${String(new Set(E.map(x => x.date)).size).padStart(2)} days  locked ${usd(sum(E)).padStart(9)}  a day ${usd(sum(E) / days).padStart(7)}  a gap ${E.length ? (100 * sum(E) / E.length / SETS).toFixed(2) + "c" : "-"}`;
}
const P = run(fHigh), PE = P.filter(x => x.usd != null);
const p1 = P.filter(x => x.date < SPLIT), p2 = P.filter(x => x.date >= SPLIT);
const pass = sum(P) / DAYS >= 10 && sum(p1) / H1 >= 5 && sum(p2) / H2 >= 5 && PE.length >= 100;
console.log(`\nPRIMARY: daily highs, gap of 1c+ a set after fees, entered one minute later, ${SETS} sets`);
console.log(line("rule", P)); console.log(line(`first half (to ${SPLIT}, excl.)`, p1, H1)); console.log(line("second half", p2, H2));
console.log(pass ? "PASS on the bar: a CANDIDATE, recorded depth next" : "FAIL on the bar ($10 a day, $5 a day in each half, 100 episodes)");

console.log(`\nReference only (never a second chance)`);
for (const d of [0, 2, 5]) console.log(line(`delay ${d} min`, run(fHigh, { delay: d })));
for (const th of [0, 0.03]) console.log(line(`threshold ${100 * th}c`, run(fHigh, { th })));
console.log(line("over side only", run(fHigh, { side: "over" })));
console.log(line("under side only", run(fHigh, { side: "under" })));
console.log(line("last 6 hours", run(fHigh, { late: true })));
console.log(line("earlier", run(fHigh, { late: false })));
const lens = run(fHigh, { delay: 0 }).map(x => x.len).sort((a, b) => a - b);
const under = n => lens.length ? (100 * lens.filter(x => x <= n).length / lens.length).toFixed(0) + "%" : "-";
console.log(`  how long a 1c+ gap lasts: ${lens.length} gaps, median ${lens[Math.floor(lens.length / 2)] ?? "-"} min; 1 minute or less ${under(1)}, 5 or less ${under(5)}, 30 or less ${under(30)}`);

const fLow = await family(LOW); await load(fLow);
console.log(`  daily lows: ${fLow.evs.length} events (dropped ${JSON.stringify(fLow.drop)})`);
console.log(line("daily lows, same rule", run(fLow)));
const fGas = await family(GAS, { ladder: true }); await load(fGas);
console.log(`  gas ladders: ${fGas.evs.length} events, ${fGas.evs.reduce((a, e) => a + e.legs.length, 0)} "above" strikes (dropped ${fGas.drop.legs} events without two)`);
console.log(fGas.evs.length ? line("gas ladders, higher bid > lower ask", run(fGas, { side: "over", ladder: true })) : "  gas ladders: not plain \"above\" ladders in the window, skipped");
console.log(`requests ${req.n} (${req.refused} refused)`);
