// /api/tracker-settle — fill in results for members' tracked bets.
//
// Run daily by Vercel's cron (vercel.json), after the night's games. Reads
// the scanner's results feed (SPORTS_RESULTS_URL, bearer SPORTS_BOARD_TOKEN:
// the same server and token as the board), then every pending tracked bet
// whose game started more than 4 hours ago, and settles what the feed
// grades (lib/tracker.js gradeBet). A bet the feed cannot grade stays
// pending; after 7 days it says so on the card.
//
// Inert until SPORTS_RESULTS_URL is set: it answers 503 and touches nothing.
// A feed that cannot be read is a 502, never "nothing to settle".
import { cronAuthorized } from "../../lib/cronAuth.js";
import { db } from "../../lib/serviceDb.js";
import { indexResults, gradeBet } from "../../lib/tracker.js";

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
  const before = new Date(now - 4 * 3600e3).toISOString();
  const pending = await dbImpl(`/tracked_bets?status=eq.pending&commence=lt.${encodeURIComponent(before)}&select=profile_id,id,doc&order=commence&limit=5000`, { env });
  let settled = 0, noted = 0;
  for (const row of pending || []) {
    const patch = gradeBet(row.doc, results, now);
    if (!patch) continue;
    const doc = { ...row.doc, ...patch };
    await dbImpl(`/tracked_bets?profile_id=eq.${encodeURIComponent(row.profile_id)}&id=eq.${encodeURIComponent(row.id)}`, {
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
