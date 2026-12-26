// /api/tracker-settle — fill in results for members' tracked bets.
//
// Run every 15 minutes by Vercel's cron (vercel.json). Reads the scanner's
// results feed (SPORTS_RESULTS_URL, bearer SPORTS_BOARD_TOKEN: the same
// server and token as the board), then every pending tracked bet whose game
// started more than SETTLE_AFTER_H hours ago, and settles what the feed
// grades (lib/tracker.js gradeBet). A bet the feed cannot grade stays
// pending; after 7 days it says so on the card.
//
// WHY EVERY 15 MINUTES (2026-12-20). The feed grades a line once its game
// began 3.5 hours ago and is rebuilt every 30 minutes, so a result lands
// there 3.5 to 4 hours after kickoff. Read every 3 hours, a 1 PM game's bets
// were still pending past 5 PM. At 15 minutes the job adds at most 15. A run
// with nothing to settle is one small feed read and one indexed select;
// gradeBet returns null for a bet it already noted, so stale pending bets
// are read again but never rewritten.
//
// The gate is 3 hours, under the feed's 3.5: it only saves work, and a
// tracked bet's kickoff can differ from the feed's by a few minutes.
//
// The pending read is PAGED (lib/restPage.js). It asked limit=5000, which
// PostgREST's 1000-row cap ignores, oldest first, so past 1000 pending bets
// (and bets that never grade stay pending for good) the newest games would
// never have been read.
//
// Inert until SPORTS_RESULTS_URL is set: it answers 503 and touches nothing.
// A feed that cannot be read is a 502, never "nothing to settle".
import { cronAuthorized } from "../../lib/cronAuth.js";
import { db } from "../../lib/serviceDb.js";
import { indexResults, gradeBet } from "../../lib/tracker.js";
import { pageAll } from "../../lib/restPage.js";

export const SETTLE_AFTER_H = 3;

export async function settle({ env = process.env, now = Date.now(), fetchImpl = fetch, dbImpl = db } = {}) {
  const url = env.SPORTS_RESULTS_URL;
  if (!url) return { status: 503, body: { error: "SPORTS_RESULTS_URL not set" } };
  const headers = { accept: "application/json" };
  if (env.SPORTS_BOARD_TOKEN) headers.authorization = `Bearer ${env.SPORTS_BOARD_TOKEN}`;
  let feed;
  try {
    const r = await fetchImpl(url, { headers, signal: AbortSignal.timeout(15000), cache: "no-store" });
    if (!r.ok) return { status: 502, body: { error: `results feed answered ${r.status}` } };
    feed = await r.json();
  } catch (e) { return { status: 502, body: { error: `results feed unreachable: ${e.message}` } }; }
  if (!Array.isArray(feed?.results)) return { status: 502, body: { error: "results feed has no results array" } };
  const results = indexResults(feed);
  const before = new Date(now - SETTLE_AFTER_H * 3600e3).toISOString();
  const pending = await pageAll(q => dbImpl(`/${q}`, { env }), "tracked_bets", "profile_id,id,commence,doc",
    `status=eq.pending&commence=lt.${encodeURIComponent(before)}`, { key: "commence", dedupeOn: "profile_id,id" });
  let settled = 0, noted = 0;
  for (const row of pending || []) {
    const patch = gradeBet(row.doc, results, now);
    if (!patch) continue;
    const doc = { ...row.doc, ...patch };
    // Only while it is still pending: the member may have marked it since the
    // read above, and typed what the venue paid, which exists nowhere else.
    await dbImpl(`/tracked_bets?profile_id=eq.${encodeURIComponent(row.profile_id)}&id=eq.${encodeURIComponent(row.id)}&status=eq.pending`, {
      method: "PATCH", body: { doc, status: doc.status === "settled" ? "settled" : "pending", updated_at: new Date(now).toISOString() }, prefer: "return=minimal", env,
    });
    if (patch.status === "settled") settled++; else noted++;
  }
  return { status: 200, body: { results: results.size, pending: (pending || []).length, settled, noted } };
}

export default async function handler(req, res) {
  const auth = cronAuthorized(req);
  if (!auth.ok) return res.status(401).json({ error: "unauthorized" });
  res.setHeader("Cache-Control", "no-store");
  try {
    const { status, body } = await settle();
    return res.status(status).json(body);
  } catch (e) {
    return res.status(502).json({ error: e.message });
  }
}
