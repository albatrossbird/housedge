// The books' public promotions and COUNTS of what the Pro converter holds,
// for the public promo pages (/promos, /convert/<book>). No line, price,
// hedge or link of ours (lib/promoPublic.js), so it stays outside the
// account wall like /api/board-summary, and is cached at the edge.
import { fetchPromos } from "../../lib/sportsBoard.js";
import { promoOffersPublic } from "../../lib/promoPublic.js";

export default async function handler(req, res) {
  const { promos, status, error } = await fetchPromos();
  if (!promos) { res.setHeader("Cache-Control", "no-store"); return res.status(status).json({ error }); }
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  return res.status(200).json(promoOffersPublic(promos));
}
