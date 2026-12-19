// /api/arb-record — log the sports scanner's arbs (lib/arbLog.js, 0036).
//
// Run by Vercel's cron every 2 minutes (vercel.json); the scanner writes a
// new scan every 5 minutes while people are looking and every 30 otherwise,
// so every scan is seen at least once and a scan seen twice is recorded once
// (arb_scans is keyed on the scanner's scannedAt).
//
// Reads the board through lib/sportsBoard.js's whitelist, like the page,
// so only derived results are ever stored. Writes with the service-role
// key; both tables are closed to anon.
//
// Gated by CRON_SECRET once it is set (Vercel's cron sends it). Answers
// 502 when the scanner or Supabase cannot be read, never a quiet 200 that
// recorded nothing.
import { cronAuthorized } from "../../lib/cronAuth.js";
import { fetchBoard, isSuspectArb, isSmallArb } from "../../lib/sportsBoard.js";
import { planScan, gapFor } from "../../lib/arbLog.js";
import { db } from "../../lib/serviceDb.js";
import { pageAll } from "../../lib/restPage.js";

export async function recordScan({ env = process.env, fetchBoardImpl = fetchBoard } = {}) {
  // A background read: the scanner must not take this cron for a person.
  const { board, status, error } = await fetchBoardImpl(env, { background: true });
  if (!board) return { status: status || 502, body: { error } };
  const at = board.scannedAt;
  const seen = await db(`/arb_scans?scanned_at=eq.${encodeURIComponent(at)}&select=scanned_at`, { env });
  if (seen?.length) return { status: 200, body: { scannedAt: at, skipped: "scan already recorded" } };
  // The window stretches to the previous recorded scan, since the scanner
  // slows to every 30 minutes when nobody is looking (lib/arbLog.js).
  const prev = await db(`/arb_scans?scanned_at=lt.${encodeURIComponent(at)}&select=scanned_at&order=scanned_at.desc&limit=1`, { env });
  const gapMs = gapFor(at, prev?.[0]?.scanned_at);
  const since = new Date(Date.parse(at) - gapMs).toISOString();
  // Paged: `limit=5000` never lifted PostgREST's 1000-row cap, and an open
  // episode cut from this read would be logged again as a new one.
  const open = await pageAll(q => db(`/${q}`, { env }), "arb_episodes",
    "id,arb_key,first_seen,last_seen,scans,ret_first,ret_max,max_profit,max_stake",
    `last_seen=gte.${encodeURIComponent(since)}&last_seen=lt.${encodeURIComponent(at)}`, { key: "last_seen", dedupeOn: "id" });
  // Left out, as the board hides them by default: arbs over 10% (v46; on the
  // scan that prompted it, every one had a stale bet365 prop leg) and arbs
  // with under $100 of stake room at the shown prices (v56, `room`).
  const suspectSkipped = board.arbs.filter(isSuspectArb).length;
  const smallSkipped = board.arbs.filter(a => !isSuspectArb(a) && isSmallArb(a)).length;
  const arbs = board.arbs.filter(a => !isSuspectArb(a) && !isSmallArb(a));
  const plan = planScan({ scannedAt: at, arbs, open: open || [], gapMs });
  if (plan.rows.length) {
    await db(`/arb_episodes?on_conflict=arb_key,first_seen`, { method: "POST", body: plan.rows, prefer: "resolution=merge-duplicates,return=minimal", env });
  }
  // Recorded LAST: a failed episode write leaves the scan unrecorded, so the
  // next run retries it instead of skipping it.
  await db(`/arb_scans?on_conflict=scanned_at`, { method: "POST", body: [{ scanned_at: at, arbs: arbs.length, rows: board.rows.length }], prefer: "resolution=ignore-duplicates,return=minimal", env });
  return { status: 200, body: { scannedAt: at, gapMin: Math.round(gapMs / 60000), arbs: arbs.length, suspectSkipped, smallSkipped, started: plan.started, continued: plan.continued, duplicatesInScan: plan.duplicatesInScan, truncated: board.truncated } };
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
