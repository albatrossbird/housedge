// The promo converter's data (board v46): the scanner's promo.json, fetched
// server-side and passed through lib/sportsBoard.js's whitelist.
//
// SPORTS_PROMO_URL sits beside data.json on the scanner's server and takes
// the same bearer token (SPORTS_BOARD_TOKEN). Neither is a NEXT_PUBLIC_
// variable: the browser only ever sees this route.
//
// One URL, cached 60s at the edge. It is the same for every reader, so it can
// be: proxy.js walls it like the board (an account is needed once
// ACCOUNTS_MODE is on), and no plan changes what it holds. If promos ever
// become a paid feature, this needs the board's two-URL shape
// (?tier=member, no-store), or the cache would hand a paid list to whoever
// asked next.
import { fetchPromos } from "../../lib/sportsBoard.js";

export default async function handler(req, res) {
  const { promos, status, error } = await fetchPromos();
  if (!promos) { res.setHeader("Cache-Control", "no-store"); return res.status(status).json({ error }); }
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=240");
  return res.status(200).json(promos);
}
