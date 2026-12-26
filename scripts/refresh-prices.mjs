// The scheduled price refresh, run in the GitHub Actions runner.
//
// It used to be a curl at https://housedge.vercel.app/api/refresh. That
// made every scheduled sweep a Vercel function invocation — ~8-12 a day
// at ~90 seconds each — and measured 2026-09-07 it was the dominant
// consumer of the Hobby plan's 4 Fluid Active CPU-hours a MONTH, at 3
// of 4 used, spent almost entirely on cron traffic hitting our own API
// with essentially no visitors on the site.
//
// The job reads two public venues and writes Supabase. None of that
// needs a serverless function, and Actions minutes are free and
// unmetered on a public repo.
//
// THE ROUTE IS UNCHANGED and still serves the browser's on-demand
// refresh, which is what actually keeps prices ~3 minutes fresh. Both
// callers run the same runRefresh() out of lib/refreshPrices.js, so the
// scheduled sweep and the on-demand one cannot drift — the same reason
// lib/matcher.js is shared between the route and match-category.mjs.
import { runRefresh } from "../lib/refreshPrices.js";

if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) {
  console.error("::error::SUPABASE_URL / SUPABASE_ANON_KEY repository secrets are not set");
  process.exit(1);
}

// ifStale=0: the scheduled run always reads the venues. The cooldown
// exists to bound what the BROWSER can ask for, and the runner is the
// credentialed caller the route would have let through anyway.
let r;
try {
  r = await runRefresh({ ifStale: 0 });
} catch (err) {
  // A clean one-line failure, not a stack trace. The workflow log is
  // where this job is read from, and an unhandled rejection buries the
  // reason under twelve frames of node internals.
  console.error(`::error::refresh threw: ${err.message}`);
  process.exit(1);
}

console.log(JSON.stringify(r, null, 1).slice(0, 2000));

const n = (v) => Number(v) || 0;
const list = (v) => (Array.isArray(v) ? v : []);

let failed = false;
const fail = (msg) => { console.error(`::error::${msg}`); failed = true; };

// PER VENUE, not combined. This check was once "both venues wrote nothing",
// so polyUpdated sat at 0 while Kalshi carried the run: every global
// Polymarket price on the site frozen, with a green tick on every run. And
// against what was asked, or a venue that answered with nothing would pass
// (a failed US book read still writes its row: the size becomes unknown).
const venues = [
  ["Kalshi", n(r.kalshiAsked), n(r.kalshiFetched), n(r.kalshiUpdated)],
  ["polymarket.com", n(r.polyAsked), n(r.polyFetched), n(r.polyUpdated)],
  ["Polymarket US", n(r.polyUsRequested), n(r.polyUsRequested) - n(r.polyUsFailed), n(r.polyUsUpdated)],
];
console.log(`\n${n(r.pairsSeen)} pairs, ${n(r.kalshiAlreadyClosed)} Kalshi markets already closed and not read`);
for (const [venue, asked, got, wrote] of venues) {
  console.log(`${venue}: asked ${asked}, priced ${got}, wrote ${wrote}`);
  if (asked && !(got && wrote)) fail(`asked ${venue} about ${asked} markets, priced ${got} and wrote ${wrote}`);
}
if (venues.every(([, asked]) => !asked)) fail("no open pair to read a price for");

for (const e of list(r.errors).slice(0, 3)) fail(e);

// THE ALARMS THIS JOB EXISTS FOR: a card whose price stops moving with
// nothing to say so. Every paired market still open is asked about by ticker,
// so one can only be lost here, and each way of losing it is named.
for (const e of list(r.pairReadErrors)) fail(`the pairs read stopped partway, so the pairs past it were not read: ${e}`);
if (n(r.kalshiFailed)) fail(`Kalshi never answered for ${r.kalshiFailed} markets (${list(r.kalshiErrors).join("; ")}): ${list(r.kalshiFailedIds).join(", ")}`);
for (const id of list(r.kalshiNoPrice).slice(0, 10)) fail(`trading on Kalshi, but the answer had no price: ${id}`);

// Listed but not trading: the last price and its age stay as they are.
for (const s of list(r.kalshiNotTrading).slice(0, 10)) console.log(`::warning::paired market not trading and not closed: ${s}`);
for (const id of list(r.kalshiUnknown).slice(0, 10)) console.log(`::warning::paired ticker unknown to Kalshi: ${id}`);
// Closed markets are the expected case and are printed, not failed: the
// job has just written their real close_time, which is what takes them
// off the site. Named so each one can be checked against the venue.
for (const s of list(r.kalshiClosedIds).slice(0, 10)) console.log(`closed on Kalshi, hidden from the site: ${s}`);
for (const e of list(r.closeTimeErrors)) console.log(`::warning::could not read stored close times, so asked Kalshi about those too: ${e}`);

for (const w of (r.warnings || [])) console.log(`::warning::${w}`);
for (const s of (r.polyShortfall || [])) console.log(`::warning::polymarket shortfall: ${s}`);
for (const e of (r.polyFetchErrors || []).slice(0, 3)) console.log(`::warning::polymarket: ${e}`);
for (const e of (r.polyUsErrors || []).slice(0, 3)) console.log(`::warning::polymarket US: ${e}`);
if (n(r.polyUsFailed)) console.log(`::warning::polymarket US: ${r.polyUsFailed} of ${n(r.polyUsRequested)} book reads failed`);
console.log(`timings: ${Object.entries(r.timingsMs || {}).map(([k, v]) => `${k}=${Math.round(v / 1000)}s`).join(" ")}`);
// Expired names lose their price here; discovery pairs the re-listed "-v2".
if ((r.polyUsExpired || []).length) console.log(`polymarket US expired names: ${r.polyUsExpired.join(", ")}`);

process.exit(failed ? 1 : 0);
