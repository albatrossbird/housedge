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
// When Novig began charging it is unknown (none pregame on 2026-10-06 and
// 2026-10-10), so every earlier leg is re-priced: it can understate an old
// arb, never overstate one.
import { arbDays, peakCapital } from "../lib/arbLog.js";
import { pageAll } from "../lib/restPage.js";
import { db } from "../lib/serviceDb.js";

const stakes = (process.env.STAKES || "100,250,500").split(",").map(Number).filter(n => n > 0);
const days = Number(process.env.DAYS || 14), price = Number(process.env.PRICE || 39);
const since = new Date(Date.now() - days * 86400000).toISOString();
const eps = await pageAll(q => db(`/${q}`), "arb_episodes",
  "id,first_seen,last_seen,scans,commence,ret_first,ret_last,ret_max,max_stake,venues,legs",
  `first_seen=gte.${encodeURIComponent(since)}`);
const excl = (process.env.EXCLUDE_VENUE || "").split(",").map(s => s.trim()).filter(Boolean);
if (excl.length) {
  const n = eps.length;
  for (let i = eps.length - 1; i >= 0; i--) if ((eps[i].venues || []).some(v => excl.includes(v))) eps.splice(i, 1);
  console.log(`Left out ${n - eps.length} episodes with a leg at ${excl.join(", ")}.`);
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
