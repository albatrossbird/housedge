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
//              The pages SHOW typicalBonus, not the best: one thin exchange
//              offer can make a single line read 90%+, and a public number
//              should not rest on one line. typicalBonus is the MEDIAN ACROSS
//              GAMES of each game's best bonus-bet conversion at promo odds
//              +200 to +500 (the band where a bonus bet keeps most; measured
//              68-72% on Dec 10). Not a median over lines: promo.json is a
//              SELECTION (the 8 lowest-hold prices per book, sport, kind and
//              odds band, short odds included; scanner, 2026-12-14), so a
//              line median reflects which bands the file happens to list.
//              Computed here from that selection until the scanner publishes
//              the same figure from the full set (offered; see CLAUDE.md).
//              Lines past +500 are not counted at all (PROMO_MAX_DEC): their
//              hedge costs several times the bonus in cash.
import { VENUE_NAMES, promoHedge, sportName } from "./sportsBoard.js";

// The bettable sportsbooks (scanner facts, 2026-12-04), as URL slugs for the
// per-book guides. Exchanges are hedges, not promo books, so none here.
export const BOOK_SLUGS = {
  draftkings: "draftkings", fanduel: "fanduel", betmgm: "betmgm", caesars: "williamhill_us", bet365: "bet365",
  fanatics: "fanatics", "hard-rock-bet": "hardrockbet", betrivers: "betrivers", "bally-bet": "ballybet",
};
export const bookName = venue => VENUE_NAMES[venue] ?? String(venue ?? "");
export const slugOfVenue = venue => Object.keys(BOOK_SLUGS).find(s => BOOK_SLUGS[s] === venue) ?? null;

// The odds band typicalBonus is read in: +200 to +500, as decimal odds.
export const TYPICAL_BAND = { minDec: 3, maxDec: 6, label: "+200 to +500" };

export function converterByBook(promos, now = Date.now()) {
  const byBook = {}, games = new Map();
  let lines = 0, best = null;
  const inBand = d => d >= TYPICAL_BAND.minDec && d <= TYPICAL_BAND.maxDec;
  const keep = (map, key, kept) => { if (!(map.get(key) > kept)) map.set(key, kept); };
  for (const e of promos || []) {
    if (e.family === "prop" || !(Date.parse(e.commence) > now)) continue;
    const game = e.event || e.game;
    for (const x of e.p || []) {
      const h = promoHedge(e, x);
      if (!h || !(x.dec > 1) || !(h.decNet > 1)) continue;
      const kept = (x.dec - 1) * (1 - 1 / h.decNet);
      const b = (byBook[x.venue] ||= { lines: 0, bestBonus: null, games: new Map() });
      b.lines++; lines++;
      if (b.bestBonus == null || kept > b.bestBonus) b.bestBonus = kept;
      if (best == null || kept > best) best = kept;
      if (game != null && inBand(x.dec)) { keep(b.games, game, kept); keep(games, game, kept); }
    }
  }
  for (const b of Object.values(byBook)) { b.bestBonus = r3(b.bestBonus); b.typicalBonus = r3(median([...b.games.values()])); b.typicalGames = b.games.size; delete b.games; }
  return { lines, bestBonus: r3(best), typicalBonus: r3(median([...games.values()])), typicalGames: games.size, typicalBand: TYPICAL_BAND.label, byBook };
}

const r3 = x => (x == null ? null : Math.round(x * 1000) / 1000);
const median = xs => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// What the pages say for a book: the scanner's bonusValue when it has the
// book (absent = under its bar), else our figure from the selection.
export function bookBonusLine(pub, venue) {
  const bv = pub?.bonusValue, ob = bv?.overall?.byBook?.[venue];
  if (ob && ob.cash != null) return { kind: "scanner", cash: ob.cash, games: ob.games, amount: bv.amount ?? 100 };
  const c = pub?.converter?.byBook?.[venue];
  if (c?.typicalBonus != null) return { kind: "ours", kept: c.typicalBonus, games: c.typicalGames };
  return null;
}

// The scanner's bonusValue as a table: one row per sportsbook with a guide,
// best first, one column per sport. A figure under the scanner's minimum
// number of games is left out here too, and never read as zero. Null when
// there is nothing to show.
export function bonusTable(bv) {
  const min = bv?.minGames ?? 0;
  const cell = x => (x && x.cash > 0 && x.games >= Math.max(1, min) ? { cash: Math.round(x.cash), games: x.games } : null);
  const sports = Object.entries(bv?.bySport || {}).map(([key, s]) => ({ key, name: sportName(key), byBook: s.byBook || {} }))
    .filter(s => Object.keys(s.byBook).some(v => slugOfVenue(v) && cell(s.byBook[v])));
  const rows = Object.entries(BOOK_SLUGS).map(([slug, venue]) => ({
    slug, venue, name: bookName(venue), overall: cell(bv?.overall?.byBook?.[venue]),
    bySport: Object.fromEntries(sports.map(s => [s.key, cell(s.byBook[venue])]).filter(([, c]) => c)),
  })).filter(r => r.overall || Object.keys(r.bySport).length)
    .sort((a, b) => (b.overall?.cash ?? 0) - (a.overall?.cash ?? 0) || a.name.localeCompare(b.name));
  return rows.length ? { amount: bv.amount ?? 100, builtAt: bv.builtAt, sports: sports.map(({ key, name }) => ({ key, name })), rows } : null;
}

// Dates are written in US Eastern time, spelled out, so the server's page and
// the browser's are the same text and a crawled copy still says when it was
// true ("2 min ago" would not).
export const etTime = s => (Number.isFinite(Date.parse(s)) ? `${new Date(s).toLocaleString("en-US", { timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })} ET` : null);
export const etDay = s => (Number.isFinite(Date.parse(s)) ? new Date(s).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }) : null);

export function promoOffersPublic(data, now = Date.now()) {
  return {
    scannedAt: data.scannedAt, ageSeconds: data.ageSeconds, offersAt: data.offersAt ?? null,
    // The scanner's own figure (v59), preferred by the pages over converter.typicalBonus when present.
    bonusValue: data.bonusValue ?? null,
    offers: data.offers || [],
    converter: converterByBook(data.promos, now),
  };
}
