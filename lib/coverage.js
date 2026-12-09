// What the sports board covers, in one place for every page that describes
// it (landing, pricing, sign-up, FAQ, share card, structured data), so a
// count can never disagree with the names. From the scanner's facts of
// 2026-12-04: bettable venues only. Pinnacle, Circa and the other books that
// feed the fair price are never offered, so they are not counted.
//
// Public wording rules (2026-12-09): never "every sports arb". The board sees
// these venues, pregame, every 3 minutes, so the true claim is "every arb and
// +EV price the board finds", or "arbs and +EV prices across <COVERAGE>".
// No venue COUNTS in public copy (owner's call): name the kinds, list names
// where detail helps. The tagline is "Odds that slap."
export const SPORTSBOOKS = ["DraftKings", "FanDuel", "BetMGM", "Caesars", "bet365", "Fanatics", "Hard Rock", "BetRivers", "Bally Bet"];
export const EXCHANGES = ["Kalshi", "Polymarket US", "Novig", "ProphetX"];
export const COVERAGE = "sportsbooks and prediction markets";
export const TAGLINE = "Odds that slap.";
export const list = xs => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0]);
