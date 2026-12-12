// /api/prefs — a signed-in member's board settings.
//
//   POST { state }   -> the board's state, in the user's Auth metadata (2026-12-07)
//   GET              -> { board }: the board's saved settings, or null
//   POST { board }   -> save them (lib/boardPrefs.js whitelist; null clears)
//
// Board settings (board v49, 2026-12-12) live in profiles.board_prefs
// (migration 0039), not in the Auth metadata: that rides inside the sign-in
// token's cookie, and 600 bytes more of it there is a cookie-size risk.
// Each copy carries `at`; a write older than the one stored keeps the stored
// one and returns it, so two devices cannot overwrite the newer settings.
//
// Signed-in members only (401 otherwise: the board keeps them in the
// browser). Same-site POSTs only, like every account write. Never cached.
import { getSession, sameOrigin } from "../../lib/auth/session.js";
import { updateUserData } from "../../lib/auth/gotrue.js";
import { cleanState, withState } from "../../lib/auth/prefs.js";
import { getProfile, ensureProfile, req as profilesReq } from "../../lib/auth/profiles.js";
import { cleanBoardPrefs } from "../../lib/boardPrefs.js";

// Before migration 0039 runs, PostgREST names the missing column.
const missingColumn = e => /board_prefs/.test(e.message) && /42703|PGRST204|does not exist|Could not find/i.test(e.message);

async function readBoard(id) {
  const rows = await profilesReq(`/profiles?id=eq.${encodeURIComponent(id)}&select=board_prefs`);
  return rows?.[0]?.board_prefs ?? null;
}

const writeBoard = (id, b) => profilesReq(`/profiles?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: { board_prefs: b }, prefer: "return=minimal" });

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "GET" && req.method !== "POST") return res.status(405).json({ error: "GET or POST only" });
  if (req.method === "POST" && !sameOrigin(req)) return res.status(403).json({ error: "cross-site request" });
  const isBoard = req.method === "GET" || (req.body && typeof req.body === "object" && "board" in req.body);

  if (!isBoard) {
    const state = cleanState(req.body?.state);
    if (state === null) return res.status(400).json({ error: "state must be two letters" });
    const s = await getSession(req, res);
    if (!s.user || !s.token) return res.status(401).json({ error: "sign in to keep settings in your account", ...(s.unavailable ? { unavailable: true } : {}) });
    const r = await updateUserData(s.token, withState(s.user, state));
    if (!r.ok) return res.status(502).json({ error: r.error });
    return res.status(200).json({ ok: true, state: state || null });
  }

  let board = null;
  if (req.method === "POST" && req.body.board !== null) {
    board = cleanBoardPrefs(req.body.board);
    if (!board) return res.status(400).json({ error: "board settings must be an object under 4KB" });
  }
  const s = await getSession(req, res);
  if (!s.user) return res.status(401).json({ error: "sign in to keep settings in your account", ...(s.unavailable ? { unavailable: true } : {}) });
  try {
    if (req.method === "GET") return res.status(200).json({ board: await readBoard(s.user.id) });
    (await getProfile(s.user.id)) || (await ensureProfile(s.user));
    const stored = await readBoard(s.user.id);
    if (board && stored && Number(stored.at) > board.at) return res.status(200).json({ ok: true, board: stored, kept: true });
    await writeBoard(s.user.id, board);
    return res.status(200).json({ ok: true, board });
  } catch (e) {
    if (missingColumn(e)) return res.status(503).json({ error: "board settings are not stored yet (migration 0039)", needsMigration: "0039" });
    return res.status(502).json({ error: e.message });
  }
}
