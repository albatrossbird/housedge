// The sports board's Tracker, saved to the member's account (0037).
//
// The board app (public/sports-app) writes documents through the small
// database API it was built against: set, update and delete one bet by its
// id. On the site those calls go to /api/tracker, which runs handleTracker
// for the signed-in member. Nothing here trusts the document beyond what it
// needs: the id's shape, the size, the kind, and the legs the settle job
// reads. It is the member's own record, rendered back only to them, and the
// app escapes everything it draws.
//
// Results: gradeBet() settles a pending bet from the scanner's results feed
// (SPORTS_RESULTS_URL, the same server as the board), one outcome per leg,
// keyed exactly as the board keys a line. See /api/tracker-settle.
import { db as serviceDb } from "./serviceDb.js";
import { pageAll } from "./restPage.js";

export const ID_RE = /^(arb|ev|promo)-[0-9a-z]{2,40}$/;   // and 0037/0038's check
export const MAX_DOC_BYTES = 8 * 1024;
export const MAX_BETS = 2000;
const OUTCOMES = new Set(["win", "loss", "push", "void"]);
const PATCH_KEYS = new Set(["status", "results", "profit", "settledBy", "settledAt", "why", "legs"]);

export class TrackerError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

// SEVERAL BETS ON ONE LINE (board v65, 2026-12-24). Only the id is unique.
// v65 picked a new bet's id from the bets the page HAD LOADED, so a second
// phone, or a tab left open, could pick one that was already another bet, and
// writing over it would lose that bet. v66 makes every id random, but a page
// opened before it, and a browser's own old bets, still carry the old ids. So
// a save never overwrites: an id taken by a different bet gets a fresh one
// here, and the answer says which. The page only ever sets a NEW bet; changes
// go through update.
export const newId = id => `${id.split("-")[0]}-${Array.from(globalThis.crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join("")}`;
// The same bet sent twice (a retry, an import run again), not another on its
// line: the page stamps trackedAt when Track is tapped, and a save that failed
// goes out again unchanged (v66), in case the first one landed.
export const sameBet = (a, b) => (a?.trackedAt || b?.trackedAt ? a?.trackedAt === b?.trackedAt : JSON.stringify(a?.legs) === JSON.stringify(b?.legs));

// Insert one bet, never over another. -> { id, doc } as stored.
async function insertBet(profileId, id, doc, db) {
  const at = k => `/tracked_bets?profile_id=eq.${encodeURIComponent(profileId)}&id=eq.${encodeURIComponent(k)}`;
  for (let k = id, n = 0; n < 5; n++, k = newId(id)) {
    const put = await db(`/tracked_bets?on_conflict=profile_id,id`, { method: "POST", body: [rowOf(profileId, k, doc)], prefer: "resolution=ignore-duplicates,return=representation" });
    if (put?.length) return { id: k, doc };
    const have = (await db(`${at(k)}&select=doc`))?.[0]?.doc;
    if (have && sameBet(have, doc)) return { id: k, doc: have };
  }
  throw new TrackerError(409, "could not save that bet, try again", "conflict");
}

const iso = v => (v != null && Number.isFinite(Date.parse(v)) ? new Date(Date.parse(v)).toISOString() : null);

// A whole document, as the app sets it.
export function checkDoc(doc) {
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) throw new TrackerError(400, "bet must be an object", "invalid_argument");
  if (!["arb", "ev", "promo"].includes(doc.kind)) throw new TrackerError(400, "bet kind must be arb, ev or promo", "invalid_argument");
  if (!Array.isArray(doc.legs) || doc.legs.length < 1 || doc.legs.length > 4) throw new TrackerError(400, "a bet has 1 to 4 legs", "invalid_argument");
  for (const l of doc.legs) {
    if (!l || typeof l !== "object" || !Number.isFinite(Number(l.stake)) || Number(l.stake) < 0) throw new TrackerError(400, "each leg needs a stake", "invalid_argument");
    // A promo leg (board v46): free for a bonus bet, refund (0-1) for a no-sweat.
    if (l.free != null && typeof l.free !== "boolean") throw new TrackerError(400, "free is true or false", "invalid_argument");
    if (l.refund != null && !(Number(l.refund) >= 0 && Number(l.refund) <= 1)) throw new TrackerError(400, "refund is between 0 and 1", "invalid_argument");
  }
  if (doc.status != null && !["pending", "settled"].includes(doc.status)) throw new TrackerError(400, "bad status", "invalid_argument");
  if (doc.results != null && !Array.isArray(doc.results)) throw new TrackerError(400, "results must be a list", "invalid_argument");
  // What a venue paid back on a voided leg (board v67), typed by the member: in
  // dollars, the stake included. Absent means the stake counts as returned.
  for (const r of doc.results || []) {
    if (r?.paid != null && !(typeof r.paid === "number" && Number.isFinite(r.paid) && r.paid >= 0 && r.outcome === "void")) throw new TrackerError(400, "paid is a dollar amount on a voided leg", "invalid_argument");
  }
  if (JSON.stringify(doc).length > MAX_DOC_BYTES) throw new TrackerError(413, "bet too large", "quota_exceeded");
  return doc;
}

export function rowOf(profileId, id, doc) {
  return { profile_id: profileId, id, doc, status: doc.status === "settled" ? "settled" : "pending", commence: iso(doc.commence), updated_at: new Date().toISOString() };
}

// GET: every bet the member has tracked, as the app's snapshot wants them.
// POST: { op: "set" | "update" | "delete", id, doc | patch }, or
//       { op: "import", bets: { id: doc } } to bring a browser's bets into
//       the account on first sign-in (never overwriting one already there).
export async function handleTracker({ method, profileId, body }, { db = serviceDb } = {}) {
  if (!profileId) throw new TrackerError(401, "sign in to keep tracked bets in your account");
  const pid = encodeURIComponent(profileId);
  if (method === "GET") {
    // Paged: PostgREST answers at most 1000 rows whatever limit asks for.
    const rows = await pageAll(q => db(`/${q}`), "tracked_bets", "id,doc", `profile_id=eq.${pid}`, { key: "id" });
    return { bets: rows.map(r => ({ id: r.id, doc: r.doc })) };
  }
  if (method !== "POST") throw new TrackerError(405, "method not allowed");
  const op = body?.op;
  if (op === "import") {
    // Bets whose id is taken by another bet get a new id, never dropped: the
    // page clears the browser's copy once this answers.
    const have = new Map((await pageAll(q => db(`/${q}`), "tracked_bets", "id,doc", `profile_id=eq.${pid}`, { key: "id" })).map(r => [r.id, r.doc]));
    const rows = [], clash = [];
    for (const [id, doc] of Object.entries(body.bets || {}).filter(([id]) => ID_RE.test(id)).slice(0, 500)) {
      try { checkDoc(doc); } catch { continue; }
      if (!have.has(id)) rows.push(rowOf(profileId, id, doc));
      else if (![...have.values()].some(d => sameBet(d, doc))) clash.push([id, doc]);
    }
    if (rows.length) await db(`/tracked_bets?on_conflict=profile_id,id`, { method: "POST", body: rows, prefer: "resolution=ignore-duplicates,return=minimal" });
    for (const [id, doc] of clash) await insertBet(profileId, id, doc, db);
    return { imported: rows.length + clash.length };
  }
  const id = body?.id;
  if (typeof id !== "string" || !ID_RE.test(id)) throw new TrackerError(400, "bad bet id", "invalid_argument");
  const at = `/tracked_bets?profile_id=eq.${pid}&id=eq.${encodeURIComponent(id)}`;
  if (op === "delete") { await db(at, { method: "DELETE", prefer: "return=minimal" }); return { id, deleted: true }; }
  if (op === "set") {
    const doc = checkDoc(body.doc);
    const have = await pageAll(q => db(`/${q}`), "tracked_bets", "id", `profile_id=eq.${pid}`, { key: "id" });
    if (have.length >= MAX_BETS) throw new TrackerError(413, `at most ${MAX_BETS} tracked bets: remove some settled ones`, "quota_exceeded");
    return insertBet(profileId, id, doc, db);
  }
  if (op === "update") {
    const patch = body.patch;
    if (!patch || typeof patch !== "object" || Object.keys(patch).some(k => !PATCH_KEYS.has(k))) throw new TrackerError(400, "bad update", "invalid_argument");
    const cur = (await db(`${at}&select=doc`))?.[0]?.doc;
    if (!cur) throw new TrackerError(404, "no such bet", "not_found");
    const doc = checkDoc({ ...cur, ...patch });
    await db(at, { method: "PATCH", body: { doc, status: doc.status === "settled" ? "settled" : "pending", updated_at: new Date().toISOString() }, prefer: "return=minimal" });
    return { id, doc };
  }
  throw new TrackerError(400, "unknown op", "invalid_argument");
}

// ---- Results

// One line on the board, as the board keys it: the same fields data.json
// carries, so the scanner's grade and our bet meet on identical strings.
export const lineKey = (x, side) => [x.event, x.market, x.subject ?? null, x.point ?? null, side].map(v => (v == null ? "" : String(v))).join("|");

// The results feed -> Map(lineKey -> { outcome, note }).
export function indexResults(feed) {
  const m = new Map();
  for (const r of feed?.results || []) {
    if (!r || !OUTCOMES.has(r.outcome) || r.side == null || r.event == null) continue;
    m.set(lineKey(r, r.side), { outcome: r.outcome, note: typeof r.note === "string" ? r.note.slice(0, 200) : null });
  }
  return m;
}

// A TIE IS NOT A REFUND ON AN EXCHANGE. The results feed gives one outcome a
// line and no venue, so a tied moneyline arrives as "push", which is what a
// sportsbook does with it. An exchange pays 50c a contract instead (Ravens 13,
// Steelers 13, 2026-12-20: Kalshi and Polymarket US both settled at $0.50).
// Those legs are stored as "tie".
//
// paysHalf is the BOARD'S OWN rule (its paysHalf, v65, 2026-12-24), and the
// test compares the two, so the page and this job cannot disagree:
//   - Kalshi, Polymarket US: h2h, the full-game two-way moneyline.
//   - Novig: h2h and its halves, quarters and periods.
//   - ProphetX: the same, plus spreads, totals and team totals landing
//     exactly on the number. Lines it first listed before 2026-12-16 refund,
//     which a tracked bet cannot say.
//   - Never soccer's h2h_3way, where the draw is its own outcome, btts, or a
//     player prop.
export function paysHalf(market, venue) {
  const winner = /^h2h(_[hqp]\d)?$/.test(market);
  if (venue === "prophetx") return winner || /^(alternate_)?(spreads|totals|team_totals)(_[hqp]\d)?$/.test(market);
  return venue === "novig" ? winner : (venue === "kalshi" || venue === "polymarket") && market === "h2h";
}
export const legOutcome = (market, venue, outcome) => (outcome === "push" && paysHalf(market, venue) ? "tie" : outcome);

// WHO GIVES THE STAKE BACK on a push or a void. Also the board's own rule (its
// refunds, v66, 2026-12-24), compared with the page's by the test: every
// sportsbook, and ProphetX on player props. Kalshi, Novig, Polymarket US, and
// ProphetX's game lines in any period settle a void at a fair price from
// before the news. (ProphetX's game lines first listed before 2026-12-16 did
// refund, which a tracked bet cannot say, so those wait for the member too.)
const EXCHANGE = { novig: "Novig", kalshi: "Kalshi", polymarket: "Polymarket US", prophetx: "ProphetX" };
export function refunds(market, venue) {
  return venue === "prophetx" ? /^(player|batter|pitcher)_/.test(market) : !EXCHANGE[venue];
}

// A bet the settle job graded before it knew that -> the patch that corrects
// it, or null. Never a bet the member marked by hand, and never a ProphetX
// leg: those games were listed while it still refunded.
export function regradeTie(doc) {
  if (doc?.status !== "settled" || doc.settledBy !== "box score" || !Array.isArray(doc.legs) || !Array.isArray(doc.results)) return null;
  const results = doc.results.map((r, i) => ({ ...r, outcome: doc.legs[i]?.venue === "prophetx" ? r?.outcome : legOutcome(doc.market, doc.legs[i]?.venue, r?.outcome) }));
  if (results.every((r, i) => r.outcome === doc.results[i]?.outcome)) return null;
  return { results, profit: profitOf(doc.legs, results.map(r => r.outcome)) };
}

// Same arithmetic as the app's trackProfit: a win pays stake x (decNet - 1),
// a loss costs the stake, a push or void gives it back, or pays whatever the
// member says the venue paid (v67). A tie pays half of
// what a win returns: stake x decNet is the number of $1 contracts, the fee
// already paid inside it. A promo leg (board
// v46) that loses costs nothing if it was a bonus bet (free) and
// stake x (1 - refund) if it was a no-sweat; a boost's leg is saved at the
// boosted odds, so its win needs nothing special.
export const lossOf = l => (l.free === true ? 0 : -Number(l.stake) * (1 - (Number(l.refund) || 0)));
export function profitOf(legs, outcomes, paid = []) {
  const p = legs.reduce((s, l, i) => s + (outcomes[i] === "win" ? Number(l.stake) * (Number(l.decNet) - 1) : outcomes[i] === "loss" ? lossOf(l) : outcomes[i] === "tie" ? Number(l.stake) * (Number(l.decNet) / 2 - 1)
    : (outcomes[i] === "push" || outcomes[i] === "void") && paid[i] != null ? Number(paid[i]) - Number(l.stake) : 0), 0);
  return Math.round(p * 100) / 100;
}

// A pending bet -> the patch to apply, or null to leave it alone.
//   - every leg graded: settled, by the box score.
//   - a void where the venue does not refund (see refunds): it settles at a
//     fair price the feed cannot give, so the bet stays pending with a note to
//     mark it by hand, where the page asks what the venue paid (results[i].paid,
//     v67; never written here). So does a Novig spread or total landing exactly
//     on its number (its help centre and its filings: fair value, not a refund).
//   - an arb or a promo whose two sides came out the same way (both won or
//     both lost) is held, never booked: one of the two grades is wrong, or
//     the bet was not the pair it says (the scanner's rule, 2026-12-10).
//   - nothing graded 7 days after the game: a note, so it is not left
//     waiting silently.
export function gradeBet(doc, results, now = Date.now()) {
  if (!doc || doc.status === "settled" || !Array.isArray(doc.legs)) return null;
  const grades = doc.legs.map(l => results.get(lineKey(doc, l.side)) || null);
  if (grades.every(Boolean)) {
    const outs = grades.map((g, i) => legOutcome(doc.market, doc.legs[i].venue, g.outcome));
    const i = outs.findIndex((o, i) => (o === "void" || o === "push") && !refunds(doc.market, doc.legs[i].venue));
    if (i >= 0) {
      const what = outs[i] === "void" ? "settles a voided market at a fair price" : "does not refund a result exactly on the line";
      const why = `${EXCHANGE[doc.legs[i].venue]} ${what}: check your account and mark this one yourself.`;
      return doc.why === why ? null : { why };
    }
    if ((doc.kind === "arb" || doc.kind === "promo") && outs.length === 2 && outs[0] === outs[1] && (outs[0] === "win" || outs[0] === "loss")) {
      const why = `Both sides graded ${outs[0] === "win" ? "won" : "lost"}: check the result and mark this one yourself.`;
      return doc.why === why ? null : { why };
    }
    return { status: "settled", results: grades.map((g, i) => ({ outcome: outs[i], why: g.note })), profit: profitOf(doc.legs, outs),
      settledBy: "box score", settledAt: new Date(now).toISOString(), why: null };
  }
  const start = Date.parse(doc.commence);
  if (Number.isFinite(start) && now - start > 7 * 86400e3) {
    const why = "No result found for this line: mark it yourself.";
    return doc.why === why ? null : { why };
  }
  return null;
}
