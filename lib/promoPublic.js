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
//              The pages SHOW the median (typicalBonus), not the best: one
//              stale sportsbook copy can make a single line read 90%+, and a
//              public number should not rest on one line.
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
  const byBook = {}, all = [];
  let lines = 0, best = null;
  for (const e of promos || []) {
    if (e.family === "prop" || !(Date.parse(e.commence) > now)) continue;
    for (const x of e.p || []) {
      const h = (e.h || []).find(y => y.venue !== x.venue);
      if (!h || !(x.dec > 1) || !(h.decNet > 1)) continue;
      const kept = (x.dec - 1) * (1 - 1 / h.decNet);
      const b = (byBook[x.venue] ||= { lines: 0, bestBonus: null, kept: [] });
      b.lines++; lines++; b.kept.push(kept); all.push(kept);
      if (b.bestBonus == null || kept > b.bestBonus) b.bestBonus = kept;
      if (best == null || kept > best) best = kept;
    }
  }
  for (const b of Object.values(byBook)) { b.bestBonus = r3(b.bestBonus); b.typicalBonus = r3(median(b.kept)); delete b.kept; }
  return { lines, bestBonus: r3(best), typicalBonus: r3(median(all)), byBook };
}

const r3 = x => (x == null ? null : Math.round(x * 1000) / 1000);
const median = xs => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export function promoOffersPublic(data, now = Date.now()) {
  return {
    scannedAt: data.scannedAt, ageSeconds: data.ageSeconds,
    offers: data.offers || [],
    converter: converterByBook(data.promos, now),
  };
}
