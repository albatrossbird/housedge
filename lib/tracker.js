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

export const ID_RE = /^(arb|ev|promo)-[0-9a-z]{2,40}$/;   // and 0037/0038's check
export const MAX_DOC_BYTES = 8 * 1024;
export const MAX_BETS = 2000;
const OUTCOMES = new Set(["win", "loss", "push", "void"]);
const PATCH_KEYS = new Set(["status", "results", "profit", "settledBy", "settledAt", "why", "legs"]);

export class TrackerError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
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
    const rows = await db(`/tracked_bets?profile_id=eq.${pid}&select=id,doc&order=created_at&limit=${MAX_BETS}`);
    return { bets: (rows || []).map(r => ({ id: r.id, doc: r.doc })) };
  }
  if (method !== "POST") throw new TrackerError(405, "method not allowed");
  const op = body?.op;
  if (op === "import") {
    const entries = Object.entries(body.bets || {}).filter(([id]) => ID_RE.test(id)).slice(0, 500);
    const rows = [];
    for (const [id, doc] of entries) { try { rows.push(rowOf(profileId, id, checkDoc(doc))); } catch {} }
    if (rows.length) await db(`/tracked_bets?on_conflict=profile_id,id`, { method: "POST", body: rows, prefer: "resolution=ignore-duplicates,return=minimal" });
    return { imported: rows.length };
  }
  const id = body?.id;
  if (typeof id !== "string" || !ID_RE.test(id)) throw new TrackerError(400, "bad bet id", "invalid_argument");
  const at = `/tracked_bets?profile_id=eq.${pid}&id=eq.${encodeURIComponent(id)}`;
  if (op === "delete") { await db(at, { method: "DELETE", prefer: "return=minimal" }); return { id, deleted: true }; }
  if (op === "set") {
    const doc = checkDoc(body.doc);
    const have = await db(`/tracked_bets?profile_id=eq.${pid}&select=id&limit=${MAX_BETS + 1}`);
    if ((have || []).length >= MAX_BETS && !(have || []).some(r => r.id === id)) throw new TrackerError(413, `at most ${MAX_BETS} tracked bets: remove some settled ones`, "quota_exceeded");
    await db(`/tracked_bets?on_conflict=profile_id,id`, { method: "POST", body: [rowOf(profileId, id, doc)], prefer: "resolution=merge-duplicates,return=minimal" });
    return { id, doc };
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

// A TIED GAME IS NOT A REFUND ON AN EXCHANGE. The results feed gives one
// outcome a line and no venue, so a tied moneyline arrives as "push", which
// is what a sportsbook does with it. Kalshi, Polymarket US and Novig pay 50c
// a contract instead (Ravens 13, Steelers 13, 2026-12-20: Kalshi and
// Polymarket US both settled at $0.50; Novig's contract filing says the
// same). Those legs are stored as "tie".
//   - `h2h` only, the full-game two-way moneyline. Soccer's h2h_3way lists
//     the draw as its own outcome, and so does Kalshi for a tied quarter,
//     half or period (h2h_q1...), where both teams' contracts pay nothing.
//   - ProphetX stays a refund: 50c only on lines first listed from
//     2026-12-16, and a tracked bet does not say when its line was listed.
const TIE_PAYS_HALF = new Set(["kalshi", "polymarket", "novig"]);
export const legOutcome = (market, venue, outcome) =>
  outcome === "push" && market === "h2h" && TIE_PAYS_HALF.has(venue) ? "tie" : outcome;

// A bet the settle job graded before it knew that -> the patch that corrects
// it, or null. Never a bet the member marked by hand.
export function regradeTie(doc) {
  if (doc?.status !== "settled" || doc.settledBy !== "box score" || !Array.isArray(doc.legs) || !Array.isArray(doc.results)) return null;
  const results = doc.results.map((r, i) => ({ ...r, outcome: legOutcome(doc.market, doc.legs[i]?.venue, r?.outcome) }));
  if (results.every((r, i) => r.outcome === doc.results[i]?.outcome)) return null;
  return { results, profit: profitOf(doc.legs, results.map(r => r.outcome)) };
}

// Same arithmetic as the app's trackProfit: a win pays stake x (decNet - 1),
// a loss costs the stake, a push or void gives it back. A tie pays half of
// what a win returns: stake x decNet is the number of $1 contracts, the fee
// already paid inside it. A promo leg (board
// v46) that loses costs nothing if it was a bonus bet (free) and
// stake x (1 - refund) if it was a no-sweat; a boost's leg is saved at the
// boosted odds, so its win needs nothing special.
export const lossOf = l => (l.free === true ? 0 : -Number(l.stake) * (1 - (Number(l.refund) || 0)));
export function profitOf(legs, outcomes) {
  const p = legs.reduce((s, l, i) => s + (outcomes[i] === "win" ? Number(l.stake) * (Number(l.decNet) - 1) : outcomes[i] === "loss" ? lossOf(l) : outcomes[i] === "tie" ? Number(l.stake) * (Number(l.decNet) / 2 - 1) : 0), 0);
  return Math.round(p * 100) / 100;
}

// A pending bet -> the patch to apply, or null to leave it alone.
//   - every leg graded: settled, by the box score.
//   - a voided Novig leg: Novig settles a void at fair value, not stake back,
//     so the bet stays pending with a note to mark it by hand.
//   - an arb or a promo whose two sides came out the same way (both won or
//     both lost) is held, never booked: one of the two grades is wrong, or
//     the bet was not the pair it says (the scanner's rule, 2026-12-10).
//   - nothing graded 7 days after the game: a note, so it is not left
//     waiting silently.
export function gradeBet(doc, results, now = Date.now()) {
  if (!doc || doc.status === "settled" || !Array.isArray(doc.legs)) return null;
  const grades = doc.legs.map(l => results.get(lineKey(doc, l.side)) || null);
  if (grades.every(Boolean)) {
    if (doc.legs.some((l, i) => l.venue === "novig" && grades[i].outcome === "void")) {
      const why = "Novig settles a voided market at fair value: mark this one yourself.";
      return doc.why === why ? null : { why };
    }
    const outs = grades.map((g, i) => legOutcome(doc.market, doc.legs[i].venue, g.outcome));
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
