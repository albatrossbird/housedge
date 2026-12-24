// Daily totals from the arb log: what each day of the board's arbs would
// have paid at a stated bet size (lib/arbLog.js arbDays says how it stays
// conservative). Read-only, service role (0036 is closed to anon). Prints
// aggregate figures only: no game, line, price or link.
//   STAKES="100,250,500" DAYS=14 PRICE=39 node scripts/arb-days.mjs
// EXCLUDE_VENUE=fanatics leaves out every episode with a leg at that venue
// (the scanner found stale Fanatics prices before 2026-12-12 ~20:30 UTC); a
// comma list leaves out several (stale DraftKings, FanDuel and bet365 copies
// were filtered from 2026-12-13).
// NOVIG_FEE_BEFORE=<ISO time> re-prices episodes first seen before then with
// Novig's pregame taker fee (0.03 x P x (1 - P) a contract, counted by the
// scanner from board v53, 2026-12-12): the Novig leg's price is raised by the
// fee and the return recomputed with the other leg held where it was.
// Novig began charging it 2026-12-01 00:00 ET (its changelog), so a re-priced
// leg is exact from then and understates only the log's first days (11-28 to
// 11-30), never overstates.
import { arbDays, peakCapital, summarize } from "../lib/arbLog.js";
import { pageAll } from "../lib/restPage.js";
import { db } from "../lib/serviceDb.js";

const stakes = (process.env.STAKES || "100,250,500").split(",").map(Number).filter(n => n > 0);
const days = Number(process.env.DAYS || 14), price = Number(process.env.PRICE || 39);
const since = new Date(Date.now() - days * 86400000).toISOString();
const eps = await pageAll(q => db(`/${q}`), "arb_episodes",
  "id,first_seen,last_seen,scans,commence,ret_first,ret_last,ret_max,max_stake,venues,legs,market,sport",
  `first_seen=gte.${encodeURIComponent(since)}`);
const excl = (process.env.EXCLUDE_VENUE || "").split(",").map(s => s.trim()).filter(Boolean);
if (excl.length) {
  const n = eps.length;
  for (let i = eps.length - 1; i >= 0; i--) if ((eps[i].venues || []).some(v => excl.includes(v))) eps.splice(i, 1);
  console.log(`Left out ${n - eps.length} episodes with a leg at ${excl.join(", ")}.`);
}
// ONLY_VENUES=kalshi,polymarket_us,novig,prophetx keeps only episodes whose
// EVERY leg is at one of those venues (exchange-only arbs, a bot's universe;
// docs/research/sports-xarb-plan.md), and prints their size and duration.
const only = (process.env.ONLY_VENUES || "").split(",").map(s => s.trim()).filter(Boolean);
if (only.length) {
  const n = eps.length;
  for (let i = eps.length - 1; i >= 0; i--) { const v = eps[i].venues || []; if (!v.length || !v.every(x => only.includes(x))) eps.splice(i, 1); }
  console.log(`Kept ${eps.length} of ${n} episodes with every leg at ${only.join(", ")}.`);
}
const feeBefore = Date.parse(process.env.NOVIG_FEE_BEFORE || "");
if (Number.isFinite(feeBefore)) {
  let n = 0;
  for (const e of eps) {
    const leg = (e.legs || []).find(l => l.venue === "novig");
    if (!leg || !(Date.parse(e.first_seen) < feeBefore) || !Number.isFinite(Number(leg.am)) || !Number(leg.am)) continue;
    const am = Number(leg.am), a = am > 0 ? 1 + am / 100 : 1 + 100 / -am, P = 1 / a, a2 = 1 / (P + 0.03 * P * (1 - P));
    const adj = r => { if (r == null) return r; const ib = 1 / (1 + Number(r)) - 1 / a; return ib > 0 ? 1 / (1 / a2 + ib) - 1 : r; };
    e.ret_first = adj(e.ret_first); e.ret_last = adj(e.ret_last); e.ret_max = adj(e.ret_max); n++;
  }
  // An arb the fee turns into a loss would never have been listed: drop it,
  // so the first 10 of a morning are the first 10 the board would have shown.
  const before = eps.length;
  for (let i = eps.length - 1; i >= 0; i--) if (!(Number(eps[i].ret_first) > 0)) eps.splice(i, 1);
  console.log(`Re-priced ${n} episodes with a Novig leg for Novig's pregame fee; ${before - eps.length} no longer arbs, left out.`);
}
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(Date.now());
if (only.length) {
  const md = xs => { const t = xs.filter(Number.isFinite).sort((a, b) => a - b), m = t.length >> 1; return t.length ? (t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2) : null; };
  const f = (v, d = 2) => v == null ? "-" : v.toFixed(d);
  const ok = eps.filter(e => !(Number(e.ret_max) > 0.10));
  const groups = new Map([["all", ok]]);
  for (const e of ok) { const k = [...(e.venues || [])].sort().join("+"); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
  // Player props against game lines, and the most common markets.
  const isProp = m => /^(player|batter|pitcher)_/.test(m || "");
  for (const [k, sel] of [["PROPS", e => isProp(e.market)], ["GAME LINES", e => !isProp(e.market)]]) groups.set(k, ok.filter(sel));
  for (const v of [...new Set(ok.flatMap(e => e.venues || []))]) groups.set(`PROPS with ${v}`, ok.filter(e => isProp(e.market) && (e.venues || []).includes(v)));
  const mk = {}; for (const e of ok) mk[e.market || "?"] = (mk[e.market || "?"] || 0) + 1;
  console.log("markets:", Object.entries(mk).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([m, n]) => `${m} ${n}`).join(", "));
  // The board is pregame only by design; this counts what the log says.
  { const c = e => Date.parse(e.commence), has = ok.filter(e => Number.isFinite(c(e)));
    const startedAfter = has.filter(e => Date.parse(e.first_seen) > c(e)), ranPast = has.filter(e => Date.parse(e.first_seen) <= c(e) && Date.parse(e.last_seen) > c(e));
    const over = ranPast.map(e => (Date.parse(e.last_seen) - c(e)) / 60000).sort((a, b) => a - b);
    console.log(`in-play check: ${has.length} with a start time; first seen after the start ${startedAfter.length}; first seen before and last seen after ${ranPast.length} (minutes past the start: median ${over.length ? over[over.length >> 1].toFixed(1) : "-"}, max ${over.length ? over.at(-1).toFixed(1) : "-"})`); }
  const dayCount = Math.max(1, new Set(ok.map(e => e.first_seen.slice(0, 10))).size);
  console.log(`\n== exchange-only size and duration (${dayCount} days with any; returns are the worse of first/last) ==`);
  console.log("group                         scans  n   n/day  medRet%  medMin  pct>=4min  medRoom$");
  for (const [k, list] of groups) for (const [lab, sel] of [["2+", e => (e.scans || 1) >= 2], ["1", e => (e.scans || 1) < 2]]) {
    const l = list.filter(sel); if (!l.length) continue;
    const ret = l.map(e => Math.min(...[e.ret_first, e.ret_last].filter(v => v != null).map(Number)) * 100);
    const mins = l.map(e => (Date.parse(e.last_seen) - Date.parse(e.first_seen)) / 60000 + 2);
    console.log(`${k.padEnd(30)}${lab.padStart(4)}  ${String(l.length).padStart(4)}  ${f(l.length / dayCount, 1).padStart(5)}  ${f(md(ret)).padStart(7)}  ${f(md(mins), 1).padStart(6)}  ${f(100 * mins.filter(m => m >= 4).length / l.length, 0).padStart(8)}%  ${f(md(l.map(e => Number(e.max_stake))), 0).padStart(8)}`);
  }
}
console.log(`${eps.length} episodes since ${since}. Today (${today} ET) is partial; the summary leaves it and the first, partial day out.`);
// The same summarize() the daily drafts quote, over the whole window and the
// last 24 hours, so a drafted count can be checked against the log (counts
// and medians only: no game).
for (const [label, from] of [[`last ${days} days`, since], ["last 24 hours", new Date(Date.now() - 86400000).toISOString()]]) {
  const s = summarize(eps, { from, to: new Date().toISOString() });
  console.log(`drafts' figure, ${label}: ${s.episodes} episodes, median return ${s.medianRetPct}%, median open ${s.medianOpenMin} min, ${s.suspectExcluded} over 10% left out`);
}
const med = xs => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
const usd = v => `$${v.toFixed(2)}`;
for (const stake of stakes) {
  const rows = arbDays(eps, { stake });
  console.log(`\n== $${stake} per arb (both legs), seen on 2+ scans, worse of first/last return, no arb over 10% ==`);
  console.log("day         arbs   profit   peak$ | first 10 from 9am ET: n  profit  peak$");
  for (const r of rows) console.log(`${r.day}  ${String(r.arbs).padStart(4)}  ${r.profit.toFixed(2).padStart(7)}  ${String(r.peakCapital).padStart(6)} | ${String(r.firstN).padStart(23)}  ${r.firstNProfit.toFixed(2).padStart(6)}  ${String(r.firstNPeakCapital).padStart(5)}`);
  const full = rows.slice(1).filter(r => r.day !== today);
  if (!full.length) { console.log("no full days yet"); continue; }
  for (const [k, cap, label] of [["profit", "peakCapital", "every arb"], ["firstNProfit", "firstNPeakCapital", "first 10 "]]) {
    const v = full.map(r => r[k]);
    if (k === "firstNProfit") {
      const done = rows.slice(1).filter(r => r.day !== today || r.firstN >= 10);
      console.log(`first 10, every day whose first 10 are in (${done[0]?.day}..${done.at(-1)?.day}, ${done.length} days): total ${usd(done.reduce((n, r) => n + r.firstNProfit, 0))}, most in play at once across those days ${usd(peakCapital(done.flatMap(r => r.spans)))}`);
    }
    console.log(`${label}: ${full.length} full days, median ${usd(med(v))}, worst ${usd(Math.min(...v))}, best ${usd(Math.max(...v))}, days >= $${price}: ${v.filter(x => x >= price).length}, peak bankroll needed ${usd(Math.max(...full.map(r => r[cap])))}`);
  }
}
