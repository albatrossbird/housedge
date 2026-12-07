// POST /api/prefs { state } -> keep the board's state with the account.
//
// Signed-in members only (401 otherwise: the board keeps it in the browser).
// Same-site POSTs only, like every account write. "" clears it.
import { getSession, sameOrigin } from "../../lib/auth/session.js";
import { updateUserData } from "../../lib/auth/gotrue.js";
import { cleanState, withState } from "../../lib/auth/prefs.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!sameOrigin(req)) return res.status(403).json({ error: "cross-site request" });
  const state = cleanState(req.body?.state);
  if (state === null) return res.status(400).json({ error: "state must be two letters" });
  const s = await getSession(req, res);
  if (!s.user || !s.token) return res.status(401).json({ error: "sign in to keep settings in your account", ...(s.unavailable ? { unavailable: true } : {}) });
  const r = await updateUserData(s.token, withState(s.user, state));
  if (!r.ok) return res.status(502).json({ error: r.error });
  return res.status(200).json({ ok: true, state: state || null });
}
