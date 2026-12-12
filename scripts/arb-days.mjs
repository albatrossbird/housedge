// Daily totals from the arb log: what each day of the board's arbs would
// have paid at a stated bet size (lib/arbLog.js arbDays says how it stays
// conservative). Read-only, service role (0036 is closed to anon). Prints
// aggregate figures only: no game, line, price or link.
//   STAKES="100,250,500" DAYS=14 PRICE=39 node scripts/arb-days.mjs
// EXCLUDE_VENUE=fanatics leaves out every episode with a leg at that venue
// (the scanner found stale Fanatics prices before 2026-12-12 ~20:30 UTC).
import { arbDays, peakCapital } from "../lib/arbLog.js";
import { pageAll } from "../lib/restPage.js";
import { db } from "../lib/serviceDb.js";

const stakes = (process.env.STAKES || "100,250,500").split(",").map(Number).filter(n => n > 0);
const days = Number(process.env.DAYS || 14), price = Number(process.env.PRICE || 39);
const since = new Date(Date.now() - days * 86400000).toISOString();
const eps = await pageAll(q => db(`/${q}`), "arb_episodes",
  "id,first_seen,last_seen,scans,commence,ret_first,ret_last,ret_max,max_stake,venues",
  `first_seen=gte.${encodeURIComponent(since)}`);
const excl = (process.env.EXCLUDE_VENUE || "").trim();
if (excl) {
  const n = eps.length;
  for (let i = eps.length - 1; i >= 0; i--) if ((eps[i].venues || []).includes(excl)) eps.splice(i, 1);
  console.log(`Left out ${n - eps.length} episodes with a ${excl} leg.`);
}
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(Date.now());
console.log(`${eps.length} episodes since ${since}. Today (${today} ET) is partial; the summary leaves it and the first, partial day out.`);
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
