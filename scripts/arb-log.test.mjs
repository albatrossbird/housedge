// lib/arbLog.js and /api/arb-record — the arb log's episodes.
import { arbKey, planScan, summarize, arbDays, GAP_MS, MAX_GAP_MS, gapFor } from "../lib/arbLog.js";
import { fetchBoard } from "../lib/sportsBoard.js";
import { recordScan } from "../pages/api/arb-record.js";

let failed = 0;
const ok = (c, w, extra = "") => { if (c) console.log(`  ok  ${w}`); else { failed++; console.error(`FAIL ${w} ${extra}`); } };

const T0 = Date.parse("2026-11-30T18:00:00Z");
const at = m => new Date(T0 + m * 60000).toISOString();
const arb = (over = {}) => ({ sport: "basketball_nba", event: "e1", game: "A @ B", market: "h2h", family: "main", subject: null, point: null,
  ret: 0.006, maxStake: 200, maxProfit: 1.2, legs: [{ venue: "novig", side: "A", am: 110 }, { venue: "fanduel", side: "B", am: -105 }], ...over });

console.log("arbKey");
ok(arbKey(arb()) === arbKey(arb({ ret: 0.02, legs: [{ venue: "fanduel", side: "B", am: -120 }, { venue: "novig", side: "A", am: 130 }] })), "same arb whatever the prices or leg order");
ok(arbKey(arb()) !== arbKey(arb({ point: 3.5 })) && arbKey(arb()) !== arbKey(arb({ legs: [{ venue: "kalshi", side: "A" }, { venue: "fanduel", side: "B" }] })), "a different line or venue is a different arb");

console.log("planScan");
const p1 = planScan({ scannedAt: at(0), arbs: [arb(), arb({ ret: 0.009 }), arb({ event: "e2" })] });
ok(p1.rows.length === 2 && p1.started === 2 && p1.duplicatesInScan === 1, "a scan listing an arb twice keeps one row");
ok(p1.rows.find(r => r.arb_key === arbKey(arb())).ret_max === 0.009, "...the better of the two");
ok(p1.rows[0].venues.join() === "fanduel,novig", "venues sorted");
const open = p1.rows.map(r => ({ ...r }));
const p2 = planScan({ scannedAt: at(5), arbs: [arb({ ret: 0.004, maxProfit: 3, maxStake: 500 })], open });
const r2 = p2.rows[0];
ok(p2.continued === 1 && r2.first_seen === at(0) && r2.last_seen === at(5) && r2.scans === 2, "seen again within the gap: same episode, scans counted");
ok(r2.ret_max === 0.009 && r2.ret_last === 0.004 && r2.ret_first === 0.009, "best and latest return both kept");
ok(r2.max_profit === 3 && r2.max_stake === 500, "best profit kept with ITS stake");
const p3 = planScan({ scannedAt: at(5), arbs: [arb({ maxProfit: 0.5, maxStake: 10 })], open });
ok(p3.rows[0].max_profit === 1.2 && p3.rows[0].max_stake === 200, "a smaller profit later does not replace the best");
const p4 = planScan({ scannedAt: new Date(T0 + GAP_MS + 60000).toISOString(), arbs: [arb()], open });
ok(p4.started === 1 && p4.rows[0].first_seen !== at(0), "back after more than the gap: a new episode");
ok(planScan({ scannedAt: at(0), arbs: [arb()], open: [{ ...open[0], last_seen: at(0) }] }).started === 1, "an episode last seen AT this scan is not continued (no double count)");
let threw = false; try { planScan({ scannedAt: "x", arbs: [] }); } catch { threw = true; }
ok(threw, "a bad scannedAt throws");

console.log("summarize");
const eps = [
  { first_seen: at(0), last_seen: at(0), ret_max: 0.004, max_profit: 1, max_stake: 250, venues: ["novig", "fanduel"], sport: "nba", game: "A @ B" },
  { first_seen: at(10), last_seen: at(40), ret_max: 0.006, max_profit: 6, max_stake: 1000, venues: ["kalshi", "fanduel"], sport: "nfl", game: "C @ D" },
  { first_seen: at(20), last_seen: at(30), ret_max: 0.012, max_profit: 2, max_stake: 160, venues: ["kalshi", "draftkings"], sport: "nfl", game: "E @ F" },
  { first_seen: at(-60), last_seen: at(-55), ret_max: 0.5, venues: [] },
];
const s = summarize(eps, { from: at(0), to: at(60) });
ok(s.episodes === 3, "only episodes that started in the window");
ok(s.medianRetPct === 0.6 && s.maxRetPct === 1.2, "median and max return, in percent");
ok(s.medianOpenMin === 12 && s.openAtLeast30Min === 1, "one-scan arbs count as up to a scan (2 minutes) open, not zero");
ok(s.bestProfit.profit === 6 && s.bestProfit.stake === 1000, "best profit comes with its stake");
ok(s.venues.fanduel === 2 && s.venues.kalshi === 2 && s.bySport.nfl === 2, "venue and sport counts");
ok(summarize([], { from: at(0), to: at(60) }).medianRetPct === null, "no episodes: nulls, not zeros");
const sx = summarize([...eps, { first_seen: at(5), last_seen: at(5), ret_max: 0.14, max_profit: 40, max_stake: 300, venues: ["bet365", "novig"], sport: "nba" }], { from: at(0), to: at(60) });
ok(sx.episodes === 3 && sx.suspectExcluded === 1 && sx.bestProfit.profit === 6, "an episode that went over 10% is left out of every figure (board v46)");

console.log("recordScan");
const env = { SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "sb_secret_x" };
const store = { scans: new Set(), episodes: [], failEpisodes: false };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url); const method = init.method || "GET"; const j = (v, s = 200) => new Response(v == null ? "" : JSON.stringify(v), { status: s });
  if (u.pathname.endsWith("/arb_scans")) {
    if (method === "GET") {
      const q = u.searchParams.get("scanned_at");
      if (q.startsWith("lt.")) { const prev = [...store.scans].filter(x => x < q.slice(3)).sort().pop(); return j(prev ? [{ scanned_at: prev }] : []); }
      return j(store.scans.has(q.slice(3)) ? [{}] : []);
    }
    for (const r of JSON.parse(init.body)) store.scans.add(r.scanned_at); return j(null, 201);
  }
  if (u.pathname.endsWith("/arb_episodes")) {
    if (method === "GET") return j(store.episodes);
    if (store.failEpisodes) return j({ message: "boom" }, 500);
    for (const r of JSON.parse(init.body)) { const i = store.episodes.findIndex(e => e.arb_key === r.arb_key && e.first_seen === r.first_seen); if (i >= 0) store.episodes[i] = r; else store.episodes.push(r); }
    return j(null, 201);
  }
  return j({}, 404);
};
let lastOpts = null;
const boardAt = (m, arbs) => async (_env, opts) => { lastOpts = opts; return { board: { scannedAt: at(m), rows: [], arbs, truncated: false } }; };
let r = await recordScan({ env, fetchBoardImpl: boardAt(0, [arb()]) });
ok(r.status === 200 && r.body.started === 1 && store.episodes.length === 1 && store.scans.size === 1, "first scan: one episode, scan recorded");
r = await recordScan({ env, fetchBoardImpl: boardAt(0, [arb()]) });
ok(r.body.skipped && store.episodes[0].scans === 1, "the same scan again is skipped, not counted twice");
store.failEpisodes = true;
let err = null; try { await recordScan({ env, fetchBoardImpl: boardAt(5, [arb()]) }); } catch (e) { err = e; }
ok(err && !store.scans.has(at(5)), "a failed episode write leaves the scan unrecorded, so the next run retries it");
store.failEpisodes = false;
r = await recordScan({ env, fetchBoardImpl: boardAt(5, [arb()]) });
ok(r.body.continued === 1 && store.episodes[0].scans === 2, "the retry continues the episode");
ok(lastOpts && lastOpts.background === true, "the recorder reads the board as a background fetch");
r = await recordScan({ env, fetchBoardImpl: boardAt(35, [arb()]) });
ok(r.body.continued === 1 && store.episodes.length === 1 && r.body.gapMin === 31, "after a 30-minute overnight scan gap, a still-open arb continues its episode", JSON.stringify(r.body));
const before = store.episodes.length;
r = await recordScan({ env, fetchBoardImpl: boardAt(38, [arb(), { ...arb(), ret: 0.12, legs: [{ venue: "bet365", side: "Over" }, { venue: "novig", side: "Under" }], point: 9.5 }]) });
ok(r.body.suspectSkipped === 1 && r.body.arbs === 1 && store.episodes.length === before, "an arb over 10% is not logged, and is counted as skipped", JSON.stringify(r.body));
r = await recordScan({ env, fetchBoardImpl: boardAt(39, [arb(), { ...arb(), room: 40, legs: [{ venue: "fanduel", side: "Over" }, { venue: "novig", side: "Under" }], point: 8.5 }]) });
ok(r.body.smallSkipped === 1 && r.body.arbs === 1 && store.episodes.length === before, "an arb with under $100 of room is not logged, and is counted as skipped (v56)", JSON.stringify(r.body));
{
  const n = store.episodes.length;
  const withEnded = async () => ({ board: { scannedAt: at(40), rows: [], arbs: [arb()], ended: [{ ...arb(), event: "gone-game", ret: -0.01, ended: true }], truncated: false } });
  r = await recordScan({ env, fetchBoardImpl: withEnded });
  ok(r.body.arbs === 1 && store.episodes.length === n && !store.episodes.some(e => /gone-game/.test(JSON.stringify(e))), "ended entries are never logged or counted", JSON.stringify(r.body));
}
r = await recordScan({ env, fetchBoardImpl: async () => ({ status: 502, error: "scanner answered 401" }) });
ok(r.status === 502 && /401/.test(r.body.error), "scanner unreadable: 502 with the reason");

console.log("gapFor and the background header");
ok(gapFor(at(5), at(0)) === GAP_MS, "a 5-minute pace keeps the 12-minute window");
ok(gapFor(at(30), at(0)) === 31 * 60000, "a 30-minute pace stretches it to the gap plus a minute");
ok(gapFor(at(300), at(0)) === MAX_GAP_MS, "an outage of hours still splits episodes");
ok(gapFor(at(5), undefined) === GAP_MS, "no previous scan: the default window");
const seen = [];
globalThis.fetch = async (url, init) => { seen.push(init.headers); return new Response(JSON.stringify({ scannedAt: at(0), rows: [], arbs: [] }), { status: 200 }); };
await fetchBoard({ SPORTS_BOARD_URL: "https://board.test/data.json" }, { background: true });
await fetchBoard({ SPORTS_BOARD_URL: "https://board.test/data.json" });
ok(seen[0]["x-board-background"] === "1" && !("x-board-background" in seen[1]), "only a background read carries X-Board-Background: 1");

console.log("arbDays");
{
  // 2026-12-08 14:00Z is 9:00 ET; 12:00Z is 7:00 ET; 2026-12-09 03:00Z is 22:00 ET on the 8th.
  const ep = (first, over = {}) => ({ first_seen: first, scans: 3, commence: "2026-12-08T23:00:00Z", ret_first: 0.01, ret_last: 0.006, ret_max: 0.012, max_stake: 1000, ...over });
  const eps = [
    ep("2026-12-08T12:00:00Z"),                                  // 7am ET: counts for the day, not for first-10
    ep("2026-12-08T14:00:00Z", { max_stake: 200 }),              // capped at the depth seen
    ep("2026-12-08T15:00:00Z", { scans: 1 }),                    // seen once: out
    ep("2026-12-08T16:00:00Z", { ret_max: 0.15 }),               // suspect: out
    ep("2026-12-09T03:00:00Z", { commence: null, ret_last: null }), // 10pm ET still the 8th; ret_first only
    ep("2026-12-09T15:00:00Z"),                                  // the 9th
  ];
  const d = arbDays(eps, { stake: 500, firstN: 1 });
  const d8 = d.find(r => r.day === "2026-12-08"), d9 = d.find(r => r.day === "2026-12-09");
  ok(d.length === 2 && d8.arbs === 3 && d9.arbs === 1, "ET days; one-scan and suspect arbs left out", JSON.stringify(d));
  ok(d8.profit === 0.006 * 500 + 0.006 * 200 + 0.01 * 500, "worse of first and last return, stake capped at max_stake", String(d8.profit));
  ok(d8.firstN === 1 && d8.firstNProfit === 1.2, "first N counts from 9am ET in order seen", JSON.stringify(d8));
  ok(d8.peakCapital === 700, "capital held until 4h after the game starts", String(d8.peakCapital));
}

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log("\nall passed");
