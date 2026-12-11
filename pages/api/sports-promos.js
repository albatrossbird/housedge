// The promo converter's data (board v46): the scanner's promo.json, fetched
// server-side and passed through lib/sportsBoard.js's whitelist.
//
// SPORTS_PROMO_URL sits beside data.json on the scanner's server and takes
// the same bearer token (SPORTS_BOARD_TOKEN). Neither is a NEXT_PUBLIC_
// variable: the browser only ever sees this route.
//
// The converter is Pro only (owner, 2026-12-11), so this has the board's
// two URLs, because the edge cache keys on the URL and not on cookies:
//   /api/sports-promos              public, cached 60s. Every line while
//                                   ACCOUNTS_MODE is off or preview; once it
//                                   is on, NO line: the locked summary
//                                   (lib/entitlements.js limitPromos) and the
//                                   books' public offers.
//   /api/sports-promos?tier=member  the signed-in reader's view by plan, never
//                                   cached: every line for Pro or a day pass,
//                                   the locked summary for anyone else.
// proxy.js walls both: signed out, it is "sign in first".
import { fetchPromos } from "../../lib/sportsBoard.js";
import { accountsMode } from "../../lib/auth/config.js";
import { getSession } from "../../lib/auth/session.js";
import { getProfile, ensureProfile } from "../../lib/auth/profiles.js";
import { entitlementsOf, limitPromos } from "../../lib/entitlements.js";

const readPromos = () => fetchPromos();

export default async function handler(req, res) {
  const mode = accountsMode();
  if (req.query.tier === "member") {
    res.setHeader("Cache-Control", "private, no-store");
    if (mode === "off") return res.status(404).json({ error: "accounts are off" });
    const s = await getSession(req, res);
    if (!s.user) return res.status(401).json({ error: "sign in to use the promo converter" });
    let ent;
    try { ent = entitlementsOf((await getProfile(s.user.id)) || (await ensureProfile(s.user))); }
    catch (e) { return res.status(502).json({ error: `plan unavailable: ${e.message}` }); }
    const { promos, status, error } = await readPromos();
    if (!promos) return res.status(status).json({ error });
    return res.status(200).json(limitPromos(promos, ent));
  }
  const { promos, status, error } = await readPromos();
  if (!promos) { res.setHeader("Cache-Control", "no-store"); return res.status(status).json({ error }); }
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=240");
  return res.status(200).json(mode === "on" ? limitPromos(promos) : promos);
}
