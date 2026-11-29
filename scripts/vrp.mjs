// The bitcoin variance premium (docs/research/vrp-plan.md).
//   node scripts/vrp.mjs --plumbing   data checks only
//   node scripts/vrp.mjs --score      the bar and the reference rows
// Deribit's public DVOL and Coinbase daily closes, cached under .algo-cache/ (gitignored).
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";

const has = f => process.argv.includes(`--${f}`);
const SCORE = has("score");
if (!SCORE && !has("plumbing")) { console.error("pass --plumbing or --score"); process.exit(2); }
const CACHE = ".algo-cache", DAY = 86400000, N = 30, LAST = "2026-11-28";
mkdirSync(CACHE, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function getJson(url) {
  for (let i = 0; i < 6; i++) {
    await sleep(200);
    let r;
    try { r = await fetch(url); } catch { await sleep(1000 * 2 ** i); continue; }
    if (r.status === 429 || r.status >= 500) { await sleep(1500 * 2 ** i); continue; }
    if (!r.ok) throw new Error(`GET ${url.slice(0, 120)} -> ${r.status}`);
    return r.json();
  }
  throw new Error(`GET ${url.slice(0, 120)}: failed after 6 tries`);
}
const cached = async (name, fn) => {
  const f = join(CACHE, `${name}-${LAST}.json`);
  if (existsSync(f)) return JSON.parse(readFileSync(f, "utf8"));
  const v = await fn(); writeFileSync(f + ".tmp", JSON.stringify(v)); renameSync(f + ".tmp", f); return v;
};
// DVOL open at 00:00 UTC of each day, keyed by that day
const dvol = cur => cached(`dvol-${cur}`, async () => {
  const out = {}, end = Date.parse(`${LAST}T00:00:00Z`) + DAY;
  for (let t = Date.parse("2021-01-01T00:00:00Z"); t < end; t += 500 * DAY) {
    const d = await getJson(`https://www.deribit.com/api/v2/public/get_volatility_index_data?currency=${cur}&start_timestamp=${t}&end_timestamp=${Math.min(t + 500 * DAY, end) - 1}&resolution=1D`);
    for (const [ts, open] of d.result.data || []) if (ts % DAY === 0) out[new Date(ts).toISOString().slice(0, 10)] = open;
  }
  return out;
});
// Coinbase close of UTC day D = the price at 00:00 UTC of D+1, keyed by D+1
const px = prod => cached(`${prod}-at-midnight`, async () => {
  const out = {}, end = Date.parse(`${LAST}T00:00:00Z`) + DAY;
  for (let t = Date.parse("2021-01-01T00:00:00Z"); t < end; t += 300 * DAY) {
    const d = await getJson(`https://api.exchange.coinbase.com/products/${prod}/candles?granularity=86400&start=${new Date(t).toISOString()}&end=${new Date(Math.min(t + 300 * DAY, end)).toISOString()}`);
    for (const [ts, , , , close] of d || []) out[new Date(ts * 1000 + DAY).toISOString().slice(0, 10)] = close;
  }
  return out;
});
const addDay = (d, k) => new Date(Date.parse(`${d}T00:00:00Z`) + k * DAY).toISOString().slice(0, 10);

function blocks(iv, p, step) {
  const days = Object.keys(iv).sort(), out = [];
  for (let i = 0; i < days.length; i += step) {
    const D = days[i]; let s = 0, ok = true;
    for (let k = 0; k < N; k++) { const a = p[addDay(D, k)], b = p[addDay(D, k + 1)]; if (!(a > 0 && b > 0)) { ok = false; break; } s += Math.log(b / a) ** 2; }
    if (!ok || !(iv[D] > 0)) continue;
    const IV = iv[D] / 100, RV = Math.sqrt(365 / N * s);
    out.push({ day: D, IV, RV, pay: (IV * IV - RV * RV) / (2 * IV) });
  }
  return out;
}
const stat = xs => {
  const n = xs.length, m = xs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1));
  return { n, m, t: m / (sd / Math.sqrt(n)), min: Math.min(...xs) };
};
const pts = x => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(2)}`;
const row = (label, B) => {
  if (B.length < 2) return `  ${label.padEnd(34)} ${B.length} blocks`;
  const s = stat(B.map(b => b.pay)), g = stat(B.map(b => b.IV - b.RV));
  return `  ${label.padEnd(34)} ${String(s.n).padStart(5)}  ${pts(s.m).padStart(7)}  t ${s.t.toFixed(2).padStart(6)}  ${(100 * B.filter(b => b.pay > 0).length / B.length).toFixed(0).padStart(4)}%  worst ${pts(s.min).padStart(7)} (${(-s.min / s.m).toFixed(1)} avg)  IV-RV ${pts(g.m)}`;
};
const HEAD = `  ${"".padEnd(34)} blocks   payoff (vol pts)    won   worst block              IV minus RV`;

console.log(`BITCOIN VARIANCE PREMIUM: ${SCORE ? "SCORE" : "PLUMBING"}; Deribit DVOL at 00:00 UTC against the next ${N} Coinbase daily returns, to ${LAST}`);
const data = {};
let ok = true;
for (const [cur, prod] of [["BTC", "BTC-USD"], ["ETH", "ETH-USD"]]) {
  const iv = await dvol(cur), p = await px(prod), d = Object.keys(iv).sort();
  const span = Math.round((Date.parse(d[d.length - 1]) - Date.parse(d[0])) / DAY) + 1;
  const pMiss = d.filter(x => !(p[x] > 0)).length;
  const okC = d.length / span > 0.99 && pMiss / d.length < 0.005;
  if (cur === "BTC" && !okC) ok = false;
  console.log(`  ${cur}: DVOL ${d.length} days ${d[0]}..${d[d.length - 1]} of ${span}; DVOL range ${Math.min(...Object.values(iv)).toFixed(0)}-${Math.max(...Object.values(iv)).toFixed(0)}; Coinbase price missing on ${pMiss} of those days${okC ? "" : "  <- FAILS"}`);
  data[cur] = { iv, p };
}
console.log(ok ? "PLUMBING: clears" : "PLUMBING FAILS");
if (!SCORE || !ok) process.exit(ok ? 0 : 1);

const P = blocks(data.BTC.iv, data.BTC.p, N), h = Math.floor(P.length / 2);
console.log(`\nTHE PRIMARY: sell 30-day BTC variance at DVOL, non-overlapping blocks from ${P[0].day}`);
console.log(HEAD);
console.log(row("BTC, all blocks", P)); console.log(row(`  first half (to ${P[h - 1].day})`, P.slice(0, h))); console.log(row(`  second half (from ${P[h].day})`, P.slice(h)));
const s = stat(P.map(b => b.pay)), s1 = stat(P.slice(0, h).map(b => b.pay)), s2 = stat(P.slice(h).map(b => b.pay));
const pass = s.m > 0 && s.t >= 2 && s1.m > 0 && s2.m > 0, erase = -s.min / s.m;
console.log(`VERDICT: ${pass ? "PASS" : "FAIL"}  (${pts(s.m)} vol pts a block, t ${s.t.toFixed(2)}; halves ${pts(s1.m)} / ${pts(s2.m)}; worst block ${P.find(b => b.pay === s.min).day} erases ${erase.toFixed(1)} average blocks${pass && erase > 24 ? ": over 24, recorded as not worth selling" : ""})`);
console.log("\nREFERENCE ONLY (never a second chance)");
console.log(HEAD);
console.log(row("ETH, non-overlapping", blocks(data.ETH.iv, data.ETH.p, N)));
console.log(row("BTC, every start day (overlapping)", blocks(data.BTC.iv, data.BTC.p, 1)));
const all = blocks(data.BTC.iv, data.BTC.p, 1);
for (const y of [...new Set(all.map(b => b.day.slice(0, 4)))]) console.log(row(`  BTC, starts in ${y} (overlapping)`, all.filter(b => b.day.startsWith(y))));
const worst = [...P].sort((a, b) => a.pay - b.pay).slice(0, 3);
console.log(`\n  worst three BTC blocks: ${worst.map(b => `${b.day} IV ${(b.IV * 100).toFixed(0)} RV ${(b.RV * 100).toFixed(0)} pay ${pts(b.pay)}`).join("; ")}`);
console.log("\nUpper bound: a variance swap at DVOL, no fees, no spread, no bought wings; Deribit's volatility, not CME's.");
