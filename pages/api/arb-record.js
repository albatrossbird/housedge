// /api/arb-record — log the sports scanner's arbs (lib/arbLog.js, 0036).
//
// Run by Vercel's cron every 2 minutes (vercel.json); the scanner writes a
// new scan every 5, so every scan is seen at least once and a scan seen
// twice is recorded once (arb_scans is keyed on the scanner's scannedAt).
//
// Reads the board through lib/sportsBoard.js's whitelist, like the page,
// so only derived results are ever stored. Writes with the service-role
// key; both tables are closed to anon.
//
// Gated by CRON_SECRET once it is set (Vercel's cron sends it). Answers
// 502 when the scanner or Supabase cannot be read, never a quiet 200 that
// recorded nothing.
import { cronAuthorized } from "../../lib/cronAuth.js";
import { fetchBoard } from "../../lib/sportsBoard.js";
import { planScan, GAP_MS } from "../../lib/arbLog.js";
import { db } from "../../lib/serviceDb.js";

export async function recordScan({ env = process.env, fetchBoardImpl = fetchBoard } = {}) {
  const { board, status, error } = await fetchBoardImpl(env);
  if (!board) return { status: status || 502, body: { error } };
  const at = board.scannedAt;
  const seen = await db(`/arb_scans?scanned_at=eq.${encodeURIComponent(at)}&select=scanned_at`, { env });
  if (seen?.length) return { status: 200, body: { scannedAt: at, skipped: "scan already recorded" } };
  const since = new Date(Date.parse(at) - GAP_MS).toISOString();
  const open = await db(`/arb_episodes?last_seen=gte.${encodeURIComponent(since)}&last_seen=lt.${encodeURIComponent(at)}&select=arb_key,first_seen,last_seen,scans,ret_first,ret_max,max_profit,max_stake&limit=5000`, { env });
  const plan = planScan({ scannedAt: at, arbs: board.arbs, open: open || [] });
  if (plan.rows.length) {
    await db(`/arb_episodes?on_conflict=arb_key,first_seen`, { method: "POST", body: plan.rows, prefer: "resolution=merge-duplicates,return=minimal", env });
  }
  // Recorded LAST: a failed episode write leaves the scan unrecorded, so the
  // next run retries it instead of skipping it.
  await db(`/arb_scans?on_conflict=scanned_at`, { method: "POST", body: [{ scanned_at: at, arbs: board.arbs.length, rows: board.rows.length }], prefer: "resolution=ignore-duplicates,return=minimal", env });
  return { status: 200, body: { scannedAt: at, arbs: board.arbs.length, started: plan.started, continued: plan.continued, duplicatesInScan: plan.duplicatesInScan, truncated: board.truncated } };
}

export default async function handler(req, res) {
  const auth = cronAuthorized(req);
  if (!auth.ok) return res.status(401).json({ error: "unauthorized" });
  res.setHeader("Cache-Control", "no-store");
  try {
    const { status, body } = await recordScan();
    return res.status(status).json(body);
  } catch (e) {
    return res.status(502).json({ error: e.message });
  }
}
