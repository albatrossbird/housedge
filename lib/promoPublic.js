// What the PUBLIC promo pages may show (/promos, /convert/<book>), from the
// scanner's promo.json after lib/sportsBoard.js's whitelist:
//   offers     the books' own public promotions ("Running now"), which the
//              books show anyone. Never a line of ours.
//   converter  COUNTS of what the Pro converter holds right now, by book,
//              and the best bonus-bet conversion at each: the same rule as
//              lib/entitlements.js promoSummary (a non-prop line whose game
//              has not started, with a hedge at another venue; kept =
//              (promo odds - 1) x (1 - 1 / hedge odds after fees)). No
//              game, line, price, venue pair or link leaves here, so the
//              route stays outside the account wall and is cached.
import { VENUE_NAMES } from "./sportsBoard.js";

// The bettable sportsbooks (scanner facts, 2026-12-04), as URL slugs for the
// per-book guides. Exchanges are hedges, not promo books, so none here.
export const BOOK_SLUGS = {
  draftkings: "draftkings", fanduel: "fanduel", betmgm: "betmgm", caesars: "williamhill_us", bet365: "bet365",
  fanatics: "fanatics", "hard-rock-bet": "hardrockbet", betrivers: "betrivers", "bally-bet": "ballybet",
};
export const bookName = venue => VENUE_NAMES[venue] ?? String(venue ?? "");
export const slugOfVenue = venue => Object.keys(BOOK_SLUGS).find(s => BOOK_SLUGS[s] === venue) ?? null;

export function converterByBook(promos, now = Date.now()) {
  const byBook = {};
  let lines = 0, best = null;
  for (const e of promos || []) {
    if (e.family === "prop" || !(Date.parse(e.commence) > now)) continue;
    for (const x of e.p || []) {
      const h = (e.h || []).find(y => y.venue !== x.venue);
      if (!h || !(x.dec > 1) || !(h.decNet > 1)) continue;
      const kept = (x.dec - 1) * (1 - 1 / h.decNet);
      const b = (byBook[x.venue] ||= { lines: 0, bestBonus: null });
      b.lines++; lines++;
      if (b.bestBonus == null || kept > b.bestBonus) b.bestBonus = kept;
      if (best == null || kept > best) best = kept;
    }
  }
  for (const b of Object.values(byBook)) b.bestBonus = b.bestBonus == null ? null : Math.round(b.bestBonus * 1000) / 1000;
  return { lines, bestBonus: best == null ? null : Math.round(best * 1000) / 1000, byBook };
}

export function promoOffersPublic(data, now = Date.now()) {
  return {
    scannedAt: data.scannedAt, ageSeconds: data.ageSeconds,
    offers: data.offers || [],
    converter: converterByBook(data.promos, now),
  };
}
