// /api/tracker — the signed-in member's tracked bets (lib/tracker.js, 0037).
//
//   GET                         -> { bets: [{ id, doc }] }
//   POST { op, id, doc|patch }  -> set / update / delete one bet
//   POST { op: "import", bets } -> a browser's bets, into the account once
//
// Never cached. POSTs must come from this site (sameOrigin), like every
// other account write. Signed out answers 401, and the board app keeps the
// bets in that browser instead.
import { getSession, sameOrigin } from "../../lib/auth/session.js";
import { getProfile, ensureProfile } from "../../lib/auth/profiles.js";
import { handleTracker, TrackerError } from "../../lib/tracker.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method === "POST" && !sameOrigin(req)) return res.status(403).json({ error: "cross-site request" });
  try {
    const s = await getSession(req, res);
    if (!s.user) return res.status(401).json({ error: "sign in to keep tracked bets in your account", ...(s.unavailable ? { unavailable: true } : {}) });
    // The row references the profile, so make sure there is one.
    if (req.method === "POST") (await getProfile(s.user.id)) || (await ensureProfile(s.user));
    const out = await handleTracker({ method: req.method, profileId: s.user.id, body: req.body });
    return res.status(200).json(out);
  } catch (e) {
    if (e instanceof TrackerError) return res.status(e.status).json({ error: e.message, code: e.code });
    return res.status(502).json({ error: e.message });
  }
}
