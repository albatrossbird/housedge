import fs from "node:fs";
// lib/tracker.js and /api/tracker-settle — tracked bets in the account, and
// results from the scanner's feed. A fake PostgREST stands in for Supabase.
import { handleTracker, checkDoc, gradeBet, indexResults, lineKey, profitOf, TrackerError, MAX_BETS, legOutcome, regradeTie, paysHalf, refunds, ID_RE } from "../lib/tracker.js";
import { settle } from "../pages/api/tracker-settle.js";

let failed = 0;
const ok = (c, w, extra = "") => { if (c) console.log(`  ok  ${w}`); else { failed++; console.error(`FAIL ${w} ${extra}`); } };
const throwsCode = async (f, status) => { try { await f(); return false; } catch (e) { return e instanceof TrackerError && e.status === status; } };

// A tiny PostgREST over one table, enough for the calls lib/tracker.js makes.
function fakeDb() {
  const rows = [];
  const parse = path => { const u = new URL(`http://x${path}`); const f = {}; for (const [k, v] of u.searchParams) if (/^eq\.|^lt\./.test(v)) f[k] = v; return f; };
  const match = (r, f) => Object.entries(f).every(([k, v]) => v.startsWith("eq.") ? String(r[k]) === v.slice(3) : String(r[k]) < v.slice(3));
  const db = async (path, { method = "GET", body, prefer = "" } = {}) => {
    const f = parse(path);
    if (method === "GET") {
      const u = new URL(`http://x${path}`).searchParams, k = (u.get("order") || "").split(".")[0];
      let rs = rows.filter(r => match(r, f));
      if (k) { rs.sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0)); if (/^gt\./.test(u.get(k) || "")) rs = rs.filter(r => r[k] > u.get(k).slice(3)); }
      return rs.slice(0, Math.min(1000, Number(u.get("limit") || 1000))).map(r => ({ ...r }));   // PostgREST's own cap
    }
    if (method === "POST") {
      const put = [];
      for (const b of body) {
        const i = rows.findIndex(r => r.profile_id === b.profile_id && r.id === b.id);
        if (i < 0) { rows.push({ created_at: new Date().toISOString(), ...b }); put.push(b); }
        else if (!prefer.includes("ignore-duplicates")) rows[i] = { ...rows[i], ...b };
      }
      return prefer.includes("return=representation") ? put : null;
    }
    if (method === "PATCH") { rows.filter(r => match(r, f)).forEach(r => Object.assign(r, body)); return null; }
    if (method === "DELETE") { for (let i = rows.length - 1; i >= 0; i--) if (match(rows[i], f)) rows.splice(i, 1); return null; }
  };
  db.rows = rows;
  return db;
}

const P = "11111111-1111-1111-1111-111111111111", Q = "22222222-2222-2222-2222-222222222222";
const evDoc = (over = {}) => ({ kind: "ev", status: "pending", sport: "americanfootball_nfl", event: "owls:a@b:2026-12-06", game: "A @ B", commence: "2026-12-06T18:00:00Z",
  market: "player_receptions", subject: "Jo Smith", point: 3.5, evNet: 0.05, legs: [{ venue: "fanduel", side: "Over", label: "Jo Smith Over 3.5", am: 120, dec: 2.2, decNet: 2.2, stake: 10 }], ...over });
const arbDoc = (over = {}) => ({ kind: "arb", status: "pending", sport: "americanfootball_nfl", event: "owls:a@b:2026-12-06", game: "A @ B", commence: "2026-12-06T18:00:00Z",
  market: "player_receptions", subject: "Jo Smith", point: 3.5, ret: 0.02,
  legs: [{ venue: "novig", side: "Over", stake: 48, decNet: 2.1 }, { venue: "bet365", side: "Under", stake: 52, decNet: 1.96 }], ...over });

console.log("handleTracker");
const db = fakeDb();
ok(await throwsCode(() => handleTracker({ method: "GET", profileId: null }, { db }), 401), "signed out: 401");
await handleTracker({ method: "POST", profileId: P, body: { op: "set", id: "ev-abc123", doc: evDoc() } }, { db });
await handleTracker({ method: "POST", profileId: Q, body: { op: "set", id: "ev-zzz999", doc: evDoc() } }, { db });
let got = await handleTracker({ method: "GET", profileId: P }, { db });
ok(got.bets.length === 1 && got.bets[0].id === "ev-abc123", "a member reads only their own bets");
ok(db.rows.find(r => r.id === "ev-abc123").commence === "2026-12-06T18:00:00.000Z" && db.rows[0].status === "pending", "status and kickoff copied out for the settle job");
let u = await handleTracker({ method: "POST", profileId: P, body: { op: "update", id: "ev-abc123", patch: { status: "settled", results: [{ outcome: "win" }], profit: 12, settledBy: "manual" } } }, { db });
ok(u.doc.status === "settled" && u.doc.market === "player_receptions" && db.rows.find(r => r.id === "ev-abc123").status === "settled", "update merges into the document and the status column");
ok(await throwsCode(() => handleTracker({ method: "POST", profileId: P, body: { op: "update", id: "ev-abc123", patch: { kind: "arb" } } }, { db }), 400), "update may not touch fields outside the result/stake set");
ok(await throwsCode(() => handleTracker({ method: "POST", profileId: Q, body: { op: "update", id: "ev-abc123", patch: { profit: 1 } } }, { db }), 404), "another member cannot update it");
await handleTracker({ method: "POST", profileId: Q, body: { op: "delete", id: "ev-abc123" } }, { db });
ok(db.rows.some(r => r.profile_id === P && r.id === "ev-abc123"), "another member's delete removes nothing of yours");
ok(await throwsCode(() => handleTracker({ method: "POST", profileId: P, body: { op: "set", id: "../x", doc: evDoc() } }, { db }), 400), "bad ids refused");
ok(await throwsCode(() => handleTracker({ method: "POST", profileId: P, body: { op: "set", id: "ev-big", doc: evDoc({ game: "x".repeat(9000) }) } }, { db }), 413), "an oversized bet is refused");
ok(await throwsCode(() => handleTracker({ method: "POST", profileId: P, body: { op: "set", id: "ev-nolegs", doc: evDoc({ legs: [] }) } }, { db }), 400), "a bet with no legs is refused");
await handleTracker({ method: "POST", profileId: P, body: { op: "delete", id: "ev-abc123" } }, { db });
ok(!db.rows.some(r => r.profile_id === P), "the owner's delete works");
const imp = await handleTracker({ method: "POST", profileId: P, body: { op: "import", bets: { "ev-loc1": evDoc(), "arb-loc2": arbDoc(), "bad id": evDoc(), "ev-broken": { kind: "ev" } } } }, { db });
ok(imp.imported === 2, "import takes the valid bets and skips the rest", JSON.stringify(imp));
await handleTracker({ method: "POST", profileId: P, body: { op: "import", bets: { "ev-loc1": evDoc({ game: "OVERWRITTEN" }) } } }, { db });
ok(db.rows.find(r => r.id === "ev-loc1").doc.game === "A @ B", "import never overwrites a bet already in the account");
const big = fakeDb();
for (let i = 0; i < MAX_BETS; i++) big.rows.push({ profile_id: P, id: `ev-${i.toString(36)}aa`, doc: {}, status: "pending" });
ok(await throwsCode(() => handleTracker({ method: "POST", profileId: P, body: { op: "set", id: "ev-onemore", doc: evDoc() } }, { db: big }), 413), `capped at ${MAX_BETS} bets`);
let threw = false; try { checkDoc({ kind: "ev", legs: [{ stake: -1 }] }); } catch { threw = true; }
ok(threw, "a negative stake is refused");

console.log("grading");
const feed = { results: [
  { event: "owls:a@b:2026-12-06", market: "player_receptions", subject: "Jo Smith", point: 3.5, side: "Over", outcome: "win", note: "5 receptions" },
  { event: "owls:a@b:2026-12-06", market: "player_receptions", subject: "Jo Smith", point: 3.5, side: "Under", outcome: "loss" },
  { event: "x", market: "h2h", side: "A", outcome: "bogus" },
] };
const R = indexResults(feed);
ok(R.size === 2, "only real outcomes are indexed");
ok(lineKey(evDoc(), "Over") === "owls:a@b:2026-12-06|player_receptions|Jo Smith|3.5|Over", "keyed as the board keys a line");
const NOW = Date.parse("2026-12-07T10:00:00Z");
const g = gradeBet(evDoc(), R, NOW);
ok(g.status === "settled" && g.settledBy === "box score" && g.profit === 12 && g.results[0].why === "5 receptions", "an +EV bet settles from the feed with its profit", JSON.stringify(g));
const ga = gradeBet(arbDoc({ legs: [{ venue: "kalshi", side: "Over", stake: 48, decNet: 2.1 }, { venue: "bet365", side: "Under", stake: 52, decNet: 1.96 }] }), R, NOW);
ok(ga.status === "settled" && ga.profit === profitOf([{ stake: 48, decNet: 2.1 }, { stake: 52, decNet: 1.96 }], ["win", "loss"]) && ga.profit === 0.8, "an arb settles both legs: +52.80 - 52 = +0.80", JSON.stringify(ga));
ok(gradeBet(evDoc({ point: 4.5 }), R, NOW) === null, "a line the feed does not grade stays pending, quietly");
ok(/mark it yourself/.test(gradeBet(evDoc({ point: 4.5 }), R, Date.parse("2026-12-14T10:00:00Z")).why), "...and says so after 7 days");
ok(gradeBet(evDoc({ point: 4.5, why: "No result found for this line: mark it yourself." }), R, Date.parse("2026-12-14T10:00:00Z")) === null, "...once, not every night");
const V = indexResults({ results: [{ ...feed.results[0], outcome: "void" }, { ...feed.results[1], outcome: "void" }] });
ok(/Novig/.test(gradeBet(arbDoc(), V, NOW).why) && !gradeBet(arbDoc(), V, NOW).status, "a voided Novig leg is left for the member to mark");
ok(gradeBet(evDoc({ status: "settled" }), R, NOW) === null, "a settled bet is never regraded");

console.log("promo bets (board v46)");
const promoDoc = (promo = {}, over = {}) => ({ kind: "promo", status: "pending", sport: "americanfootball_nfl", event: "owls:a@b:2026-12-06", game: "A @ B",
  commence: "2026-12-06T18:00:00Z", market: "player_receptions", subject: "Jo Smith", point: 3.5, promoType: "bonus", amount: 100,
  legs: [{ venue: "fanduel", side: "Under", stake: 100, decNet: 1.9, promo: true, ...promo }, { venue: "novig", side: "Over", stake: 40, decNet: 2.1 }], ...over });
await handleTracker({ method: "POST", profileId: P, body: { op: "set", id: "promo-1a2b3c", doc: promoDoc({ free: true }) } }, { db });
ok(db.rows.some(r => r.id === "promo-1a2b3c"), "a promo bet saves, with its promo- id");
ok(await throwsCode(() => handleTracker({ method: "POST", profileId: P, body: { op: "set", id: "promo-x9", doc: promoDoc({ refund: 1.5 }) } }, { db }), 400), "a refund outside 0-1 is refused");
ok(await throwsCode(() => handleTracker({ method: "POST", profileId: P, body: { op: "set", id: "promo-x8", doc: promoDoc({ free: "yes" }) } }, { db }), 400), "free must be true or false");
// R: Over wins, Under loses. The promo leg (Under) loses, the hedge (Over) wins: +40 x 1.1 = +44.
ok(gradeBet(promoDoc({ free: true }), R, NOW).profit === 44, "a losing bonus bet costs nothing: +44 from the hedge");
ok(gradeBet(promoDoc({ refund: 0.7 }), R, NOW).profit === 14, "a losing no-sweat costs stake x (1 - refund): 44 - 30 = +14");
ok(gradeBet(promoDoc({}), R, NOW).profit === -56, "any other losing leg costs its stake: 44 - 100 = -56");
ok(profitOf([{ stake: 100, decNet: 1.9, free: true }, { stake: 40, decNet: 2.1 }], ["win", "loss"]) === 50, "a winning bonus bet pays stake x (decNet - 1): 90 - 40 = +50");
const same = gradeBet(promoDoc({ free: true }, { legs: [{ venue: "fanduel", side: "Over", stake: 100, decNet: 1.9, free: true }, { venue: "novig", side: "Over", stake: 40, decNet: 2.1 }] }), R, NOW);
ok(!same.status && /Both sides graded won/.test(same.why), "a promo whose two sides came out the same way is held, never booked");
const sameArb = gradeBet(arbDoc({ legs: [{ venue: "kalshi", side: "Under", stake: 48, decNet: 2.1 }, { venue: "bet365", side: "Under", stake: 52, decNet: 1.96 }] }), R, NOW);
ok(!sameArb.status && /Both sides graded lost/.test(sameArb.why), "...and so is an arb");

console.log("settle");
const sdb = fakeDb();
sdb.rows.push({ profile_id: P, id: "ev-a1", doc: evDoc(), status: "pending", commence: "2026-12-06T18:00:00.000Z" });
sdb.rows.push({ profile_id: P, id: "ev-a2", doc: evDoc({ commence: "2026-12-07T09:00:00Z" }), status: "pending", commence: "2026-12-07T09:00:00.000Z" });
const feedOk = async () => new Response(JSON.stringify(feed), { status: 200 });
let out = await settle({ env: {}, now: NOW, fetchImpl: feedOk, dbImpl: sdb });
ok(out.status === 503, "inert until SPORTS_RESULTS_URL is set");
out = await settle({ env: { SPORTS_RESULTS_URL: "https://board/results.json" }, now: NOW, fetchImpl: feedOk, dbImpl: sdb });
ok(out.status === 200 && out.body.settled === 1 && out.body.pending === 1, "settles games over 4h ago, leaves the rest", JSON.stringify(out.body));
ok(sdb.rows.find(r => r.id === "ev-a1").status === "settled" && sdb.rows.find(r => r.id === "ev-a1").doc.profit === 12, "written with its status column");
out = await settle({ env: { SPORTS_RESULTS_URL: "https://board/results.json" }, now: NOW, fetchImpl: async () => new Response("no", { status: 401 }), dbImpl: sdb });
ok(out.status === 502 && /401/.test(out.body.error), "a feed that cannot be read is a 502");
out = await settle({ env: { SPORTS_RESULTS_URL: "https://board/results.json" }, now: NOW, fetchImpl: async () => new Response("{}", { status: 200 }), dbImpl: sdb });
ok(out.status === 502, "a body that is not a results feed is a 502, not 'nothing to settle'");

console.log("settle: every 15 minutes, 3-hour gate, paged read (2026-12-20)");
const vercel = JSON.parse(fs.readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
ok(vercel.crons.find(c => c.path === "/api/tracker-settle")?.schedule === "*/15 * * * *", "the cron reads the results feed every 15 minutes");
const gdb = fakeDb();
gdb.rows.push({ profile_id: P, id: "ev-g1", doc: evDoc({ commence: "2026-12-07T06:30:00Z" }), status: "pending", commence: "2026-12-07T06:30:00.000Z" });
out = await settle({ env: { SPORTS_RESULTS_URL: "https://board/results.json" }, now: NOW, fetchImpl: feedOk, dbImpl: gdb });
ok(out.body.settled === 1, "a game that began 3.5 hours ago settles as soon as the feed grades it", JSON.stringify(out.body));
// A database that caps every read at 1000 rows, as PostgREST does, and
// honours order/limit/lt/gte on commence the way pageAll asks.
const capped = fakeDb();
const capDb = async (path, opts = {}) => {
  if ((opts.method || "GET") !== "GET") return capped(path, opts);
  const u = new URL(`http://x${path}`);
  let rs = capped.rows.filter(r => r.status === "pending");
  for (const v of u.searchParams.getAll("commence")) {
    const [op, x] = [v.slice(0, v.indexOf(".")), v.slice(v.indexOf(".") + 1)];
    rs = rs.filter(r => op === "lt" ? r.commence < x : op === "gte" ? r.commence >= x : op === "gt" ? r.commence > x : true);
  }
  rs.sort((a, b) => a.commence < b.commence ? -1 : a.commence > b.commence ? 1 : 0);
  return rs.slice(0, Math.min(1000, Number(u.searchParams.get("limit") || 1000))).map(r => ({ ...r }));
};
for (let i = 0; i < 1500; i++) {
  const c = new Date(Date.parse("2026-11-01T00:00:00Z") + Math.floor(i / 3) * 3600e3).toISOString();
  capped.rows.push({ profile_id: P, id: `ev-old${i}`, doc: evDoc({ point: 9.5, commence: c, why: "No result found for this line: mark it yourself." }), status: "pending", commence: c });
}
capped.rows.push({ profile_id: Q, id: "ev-new", doc: evDoc(), status: "pending", commence: "2026-12-06T18:00:00.000Z" });
out = await settle({ env: { SPORTS_RESULTS_URL: "https://board/results.json" }, now: NOW, fetchImpl: feedOk, dbImpl: capDb });
ok(out.body.pending === 1501 && out.body.settled === 1, "past 1000 old pending bets, the newest game is still read and settled", JSON.stringify(out.body));
ok(capped.rows.find(r => r.id === "ev-new").status === "settled", "...and written");

console.log("several bets on one line (board v65)");
{
  const d2 = fakeDb(), save = (id, doc, who = P) => handleTracker({ method: "POST", profileId: who, body: { op: "set", id, doc } }, { db: d2 });
  const bet = (stake, decNet, trackedAt) => evDoc({ trackedAt, legs: [{ venue: "fanduel", side: "Over", stake, decNet }] });
  const a = bet(9, 2.3, "2026-12-06T10:00:00.000Z"), b = bet(19, 2.2, "2026-12-06T10:05:00.000Z"), c = bet(30, 2.1, "2026-12-06T10:06:00.000Z");
  await save("ev-line1", a); await save("ev-line2", b);
  ok(d2.rows.length === 2, "two bets on one line, same event, market, side and venue, are two rows");
  const r = await save("ev-line1", c);
  ok(r.id !== "ev-line1" && ID_RE.test(r.id) && d2.rows.length === 3 && d2.rows.find(x => x.id === "ev-line1").doc.legs[0].stake === 9, "an id already used by another bet: saved under a new one, the first kept", r.id);
  const again = await save("ev-line1", a);
  ok(again.id === "ev-line1" && d2.rows.length === 3, "the same bet sent twice is one bet");
  await handleTracker({ method: "POST", profileId: P, body: { op: "delete", id: "ev-line2" } }, { db: d2 });
  ok(d2.rows.length === 2 && !d2.rows.some(x => x.id === "ev-line2"), "deleting one leaves the others");
  await save("ev-line2", b);
  for (const x of d2.rows) x.commence = "2026-12-06T18:00:00.000Z";
  const s = await settle({ env: { SPORTS_RESULTS_URL: "https://board/results.json" }, now: Date.parse("2026-12-07T10:00:00Z"), dbImpl: d2,
    fetchImpl: async () => ({ ok: true, json: async () => ({ results: [{ event: a.event, market: a.market, subject: a.subject, point: a.point, side: "Over", outcome: "win" }] }) }) });
  ok(s.body.settled === 3 && d2.rows.map(x => x.doc.profit).sort((x, y) => x - y).join() === "11.7,22.8,33", "one result settles every bet on the line, each at its own price", JSON.stringify([s.body, d2.rows.map(x => x.doc.profit)]));
  // A browser's bets on sign-in: the same bet is not doubled, another bet under a used id is kept.
  const out = await handleTracker({ method: "POST", profileId: P, body: { op: "import", bets: { "ev-line1": bet(50, 2, "2026-12-06T11:00:00.000Z"), "ev-line2": b, "ev-other": bet(5, 2, "2026-12-06T12:00:00.000Z") } } }, { db: d2 });
  ok(out.imported === 2 && d2.rows.length === 5 && d2.rows.some(x => x.doc.legs[0].stake === 50) && d2.rows.find(x => x.id === "ev-line1").doc.legs[0].stake === 9, "import keeps both bets when an id is taken", JSON.stringify(out));
  const many = fakeDb(); for (let i = 0; i < 1200; i++) many.rows.push({ profile_id: P, id: `ev-${String(i).padStart(6, "0")}`, doc: a });
  ok((await handleTracker({ method: "GET", profileId: P }, { db: many })).bets.length === 1200, "past 1000 bets, every one is read back");
  const down = async (path, o = {}) => { if (o.method === "POST") throw new Error("down"); return []; };
  ok(await handleTracker({ method: "POST", profileId: P, body: { op: "set", id: "ev-x1", doc: a } }, { db: down }).then(() => false, () => true), "a refused save rejects");
}

console.log("a tied game");
// Kalshi 100 contracts at 40c all in ($40, decNet 2.5): a tie pays $50.
const tieFeed = (market, ...sides) => indexResults({ results: sides.map(side => ({ event: "owls:bal@pit:2026-12-20", market, subject: null, point: null, side, outcome: "push", note: "13-13" })) });
const ml = (legs, over = {}) => ({ kind: legs.length > 1 ? "arb" : "ev", status: "pending", event: "owls:bal@pit:2026-12-20", market: "h2h", subject: null, point: null, commence: "2026-12-20T18:00:00Z", legs, ...over });
const K = { venue: "kalshi", side: "Ravens", stake: 40, decNet: 2.5 }, DK = { venue: "draftkings", side: "Steelers", stake: 60, decNet: 1.7 };
const T = tieFeed("h2h", "Ravens", "Steelers"), g1 = d => gradeBet(d, T, NOW);
let t = g1(ml([K]));
ok(t.status === "settled" && t.results[0].outcome === "tie" && t.profit === 10, "Kalshi pays 50c a contract, not the stake back", JSON.stringify(t));
ok(g1(ml([{ ...K, venue: "polymarket", stake: 70, decNet: 1.4 }])).profit === -21, "Polymarket US the same: a favourite bought at 71c loses on a tie");
ok(g1(ml([{ ...K, venue: "novig" }])).profit === 10, "Novig the same");
t = g1(ml([DK])); ok(t.results[0].outcome === "push" && t.profit === 0, "a sportsbook refunds it");
ok(g1(ml([{ ...K, venue: "prophetx" }])).profit === 10, "ProphetX the same");
t = g1(ml([K, DK])); ok(t.status === "settled" && t.results.map(r => r.outcome).join() === "tie,push" && t.profit === 10, "an arb with one of each settles leg by leg", JSON.stringify(t));
ok(g1(ml([K, { ...DK, venue: "polymarket" }])).profit === 1, "two exchanges: half of each");
const half = "h2h h2h_h1 h2h_q1 h2h_p1 spreads totals_h1 alternate_totals team_totals_q1 h2h_3way h2h_3way_h1 btts player_receptions player_points_alternate".split(" ");
const wants = { kalshi: ["h2h"], polymarket: ["h2h"], novig: half.slice(0, 4), prophetx: half.slice(0, 8), draftkings: [], bet365: [] };
for (const [v, ms] of Object.entries(wants)) ok(half.filter(m => paysHalf(m, v)).join() === ms.join(), `${v} pays 50c on: ${ms.join(", ") || "nothing"}`, half.filter(m => paysHalf(m, v)).join());
const at = (market, venue, outcome = "push") => gradeBet(ml([{ ...K, venue }], { market }), indexResults({ results: [{ event: "owls:bal@pit:2026-12-20", market, subject: null, point: null, side: "Ravens", outcome }] }), NOW);
ok(at("totals", "prophetx").profit === 10 && at("totals", "draftkings").profit === 0, "landing on the number: ProphetX 50c, a sportsbook refunds");
ok(/exactly on the line/.test(at("spreads", "novig").why) && !at("spreads", "novig").status, "...and Novig is left for the member: fair value");
ok(["kalshi", "polymarket", "novig"].every(v => /voided market at a fair price/.test(at("h2h", v, "void").why)), "a void at Kalshi, Polymarket US or Novig is left for the member");
// Who refunds a void (board v66): the sportsbooks, and ProphetX on player props only.
const markets = [...half, "batter_hits", "pitcher_strikeouts_alternate", "player_first_td"], venues = [...Object.keys(wants), "fanduel", "ballybet"];
const isProp = m => /^(player|batter|pitcher)_/.test(m), xchg = ["kalshi", "polymarket", "novig"];
ok(markets.every(m => venues.every(v => refunds(m, v) === (v === "prophetx" ? isProp(m) : !xchg.includes(v)))), "sportsbooks refund everything, ProphetX its player props, the other exchanges nothing");
ok(markets.every(m => venues.every(v => { const g = at(m, v, "void"); return refunds(m, v) ? g.status === "settled" && g.profit === 0 : !g.status && /settles a voided market at a fair price: check your account/.test(g.why); })), "a void settles as stake back only where the venue refunds it; everywhere else it waits for the member");
ok(["h2h", "spreads", "totals_h1", "team_totals_q1", "h2h_p1"].every(m => /^ProphetX settles a voided market/.test(at(m, "prophetx", "void").why)), "a called-off game at ProphetX waits, whatever the period");
ok(at("player_receptions", "prophetx", "void").profit === 0, "...and a ProphetX player who never played is a refund");
{
  const called = tieFeed("h2h", "Ravens", "Steelers"); for (const v of called.values()) v.outcome = "void";
  const arb = gradeBet(ml([{ ...K, venue: "prophetx" }, DK]), called, NOW);
  ok(!arb.status && /^ProphetX/.test(arb.why), "an arb with a voided ProphetX side waits, though the sportsbook side refunds", JSON.stringify(arb));
  ok(gradeBet(ml([{ ...K, venue: "prophetx" }, DK], { why: arb.why }), called, NOW) === null, "...and is noted once");
  ok(gradeBet(ml([DK, { ...DK, venue: "bet365" }]), called, NOW).profit === 0, "...two sportsbooks settle flat");
}
ok(legOutcome("h2h", "kalshi", "win") === "win" && legOutcome("h2h", "kalshi", "void") === "void", "only a push is read as a tie");
const old = ml([K, DK], { status: "settled", settledBy: "box score", results: [{ outcome: "push", why: "13-13" }, { outcome: "push", why: "13-13" }], profit: 0 });
t = regradeTie(old);
ok(t.profit === 10 && t.results[0].outcome === "tie" && t.results[0].why === "13-13" && t.results[1].outcome === "push", "a bet already graded as a refund is corrected");
ok(regradeTie({ ...old, ...t }) === null, "...once");
ok(regradeTie({ ...old, settledBy: "manual" }) === null, "a bet the member marked by hand is left alone");
ok(regradeTie({ ...old, legs: [{ ...K, venue: "prophetx" }, DK] }) === null, "a ProphetX push already booked was listed while it still refunded");
ok(regradeTie({ ...old, legs: [DK, DK] }) === null && regradeTie({ ...old, status: "pending" }) === null, "nothing to correct: null");

console.log("what a venue paid on a void (board v67)");
{
  // As the page saves it: a ProphetX moneyline at $40, called off, and $37.10 paid back.
  const d2 = fakeDb(), id = "ev-void1", called = "2026-12-21T09:00:00.000Z";
  const send = (body, who = P) => handleTracker({ method: "POST", profileId: who, body }, { db: d2 });
  const read = async () => (await handleTracker({ method: "GET", profileId: P }, { db: d2 })).bets.find(b => b.id === id).doc;
  const mark = (paid, profit, over = {}) => send({ op: "update", id, patch: { status: "settled", results: [{ outcome: "void", why: null, ...(paid === undefined ? {} : { paid }) }], profit, settledBy: "manual", settledAt: called, why: null, ...over } });
  await send({ op: "set", id, doc: ml([{ ...K, venue: "prophetx" }]) });
  await mark(undefined, 0);
  let d = await read();
  ok(d.status === "settled" && d.profit === 0 && !("paid" in d.results[0]), "left empty: the stake counts as returned, and no amount is stored");
  const r = await mark(37.1, -2.9);
  d = await read();
  ok(r.doc.results[0].paid === 37.1 && d.results[0].paid === 37.1 && d.profit === -2.9, "typed afterwards on the settled bet: stored, and read back", JSON.stringify(d));
  ok(d.settledAt === called && d2.rows[0].status === "settled" && d2.rows.length === 1, "...with the day it settled unchanged, on the same row");
  ok(profitOf(d.legs, ["void"], [37.1]) === -2.9 && profitOf(d.legs, ["void"], [0]) === -40 && profitOf(d.legs, ["void"], []) === 0, "that side's profit is what was paid less the stake; $0 is not the same as not typed");
  for (const [bad, what] of [[-1, "a negative amount"], ["37.1", "text"], [Infinity, "infinity"], [true, "a true/false"]]) ok(await throwsCode(() => mark(bad, 0), 400), `${what} is refused`);
  for (const outcome of ["win", "loss", "push", "tie"]) ok(await throwsCode(() => mark(5, 0, { results: [{ outcome, paid: 5 }] }), 400), `an amount on a ${outcome} is refused`);
  ok(await throwsCode(() => mark(5, 0, { results: { outcome: "void" } }), 400), "results that are not a list are refused");
  ok((await read()).results[0].paid === 37.1, "...and a refused change leaves the bet as it was");
  // The settle job: this game's grade lands while the member is typing.
  const job = db => settle({ env: { SPORTS_RESULTS_URL: "https://board/results.json" }, now: Date.parse("2026-12-21T10:00:00Z"), dbImpl: db,
    fetchImpl: async () => new Response(JSON.stringify({ results: [{ event: "owls:bal@pit:2026-12-20", market: "h2h", subject: null, point: null, side: "Ravens", outcome: "win" }] })) });
  await job(d2);
  ok((await read()).results[0].paid === 37.1, "the settle job does not read a settled bet");
  await send({ op: "update", id, patch: { status: "pending", results: null, profit: null, settledBy: null, settledAt: null } });
  ok((await read()).results === null && d2.rows[0].status === "pending", "undo clears it");
  await job(async (path, o = {}) => { if (o.method === "PATCH") await mark(37.1, -2.9); return d2(path, o); });
  d = await read();
  ok(d.settledBy === "manual" && d.results[0].paid === 37.1 && d.profit === -2.9, "a bet marked after the job read it is not graded over", JSON.stringify(d));
}

// The page works profit out again from the outcome names, so it must agree.
{
  const page = (await import("node:fs")).readFileSync(new URL("../public/sports-app/index.html", import.meta.url), "utf8");
  const src = page.match(/const trackProfit = (function trackProfit[\s\S]*?\n\});/)[1];
  const pageProfit = new Function(`return (${src})`)();
  const legs = [K, DK, { ...K, free: true }, { ...K, refund: 0.7 }];
  const all = ["win", "loss", "push", "void", "tie"];
  const pageHalf = new Function(`return (${page.match(/const paysHalf = (function paysHalf[\s\S]*?\n\});/)[1]})`)();
  ok(markets.every(m => venues.every(v => pageHalf(m, v) === paysHalf(m, v))), "the page and the settle job agree on who pays 50c");
  const pageRefunds = new Function(`return (${page.match(/const refunds = (function refunds[\s\S]*?\n\});/)[1]})`)();
  ok(markets.every(m => venues.every(v => pageRefunds(m, v) === refunds(m, v))), "...and on who refunds a void");
  ok(legs.every(l => all.every(o => [undefined, null, 0, 25.5, 90].every(x => pageProfit([l], [o], [x]) === profitOf([l], [o], [x])))), "the board page's profit matches the server's on every outcome, whatever was paid on it");
  ok(pageProfit(legs.slice(0, 2), ["void", "void"], [37.1]) === -2.9 && profitOf(legs.slice(0, 2), ["void", "void"], [37.1]) === -2.9 && pageProfit([K], ["void"]) === profitOf([K], ["void"]), "...and an arb with one refunding side is the other side's profit");
}

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log("\nall passed");
