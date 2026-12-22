// What the sports board covers, in one place for every page that describes
// it (landing, pricing, sign-up, FAQ, share card, structured data), so a
// count can never disagree with the names. From the scanner's facts of
// 2026-12-04: bettable venues only. Pinnacle, Circa and the other books that
// feed the fair price are never offered, so they are not counted.
//
// Public wording rules (2026-12-09): never "every sports arb". The board sees
// these venues, pregame, every 2 minutes, so the true claim is "every arb and
// +EV price the board finds", or "arbs and +EV prices across <COVERAGE>".
// No venue COUNTS in public copy (owner's call): name the kinds, list names
// where detail helps. No slogan for now (owner, 2026-12-10): the top of the
// landing STATES the value plainly (SUMMARY), then the points in priority
// order. "Odds that slap" was tried and dropped.
//
// The value points (owner, 2026-12-10), and the line each must not cross:
// - Pregame arbs carry lower limit risk than live ones: they stay open for
//   minutes, not seconds, so nobody is racing stale live lines. LOWER, never
//   "no" or "limit-proof" (the FAQ says any winning account can be limited).
//   The headline says "limit-friendly" (owner, 2026-12-10). Never "low risk"
//   or "risk-free": a reader hears MONEY risk, which an arb still carries
//   (a leg that does not fill, a void, a price that moves), and it is the
//   wording regulators and ad reviewers police. The first value point says
//   why: games before they start. "Pregame" itself is NOT public wording
//   (owner, 2026-12-15): a pitch says "limit-friendly", and a statement of
//   coverage says "games before they start" or "no live betting", so the
//   reader still learns that live arbs are not on the board. The Pro board
//   follows this too since board v63 (2026-12-18).
// - The promo converter "turns sportsbooks' promotions into profit" (owner,
//   2026-12-15; was "into cash"), kept near "converted correctly" or "when
//   you hedge the other side" wherever there is room. "Cash" stays where it
//   is the measured figure ("worth $71 in cash", "60% to 75% of its face
//   value in cash"): that sentence tells a reader a bonus bet HAS cash value.
//   EXCEPT on the bonus bet calculator (owner, 2026-12-22): it says "profit"
//   for what the reader keeps ("worth $66.67 profit, win or lose"), to match
//   the X ad that lands there, with "converted correctly" in the intro.
//   Paid ad text keeps "cash": gambling ad review flags outcome words.
// - +EV comes with quality flags. Never "high-quality +EV" or any +EV profit
//   claim, and NO +EV past-results figures anywhere (owner, 2026-12-21, board
//   v64: the backtest history is not a good enough read to show, so the
//   board's Learn tab dropped it). Arb figures from our own arb log are fine.
// - Cadence: "every 2 minutes" (owner, 2026-12-18: "about" reads as
//   sloppy). The scanner holds 2 minutes most of the time; on the heaviest
//   slates a cycle stretches to ~2.5 (at most 6), and the board shows when
//   the last scan ran.
// - A +EV bet's dollar EV is an AVERAGE over many bets like it, never
//   "locked in" or "guaranteed"; only an arb's profit is locked in
//   (scanner, board v62, 2026-12-17).
// - Lists of three or more take the Oxford comma ("A, B, and C"; owner,
//   2026-12-11), in page copy, bios and posts alike. list() does it.
// - After fees, on one clean board, AT the Pro price ("$39 a month", never
//   "from $39": the yearly plan is cheaper per month), "a fraction of what
//   most arb tools charge" (they run $80-500 a month). Name no competitor.
export const SPORTSBOOKS = ["DraftKings", "FanDuel", "BetMGM", "Caesars", "bet365", "Fanatics", "Hard Rock", "BetRivers", "Bally Bet"];
export const EXCHANGES = ["Kalshi", "Polymarket US", "Novig", "ProphetX"];
export const COVERAGE = "sportsbooks and prediction markets";
export const HEADLINE = "Limit-friendly arbs and +EV betting, at a fraction of the price.";
export const SUMMARY = "Limit-friendly arbs and +EV bets across sportsbooks and prediction markets, after fees, at a fraction of what other tools charge.";
// Oxford comma (owner, 2026-12-11): "A, B, and C"; two items are "A and B".
export const list = xs => (xs.length > 2 ? `${xs.slice(0, -1).join(", ")}, and ${xs.at(-1)}` : xs.join(" and "));
// For <title> and og:title: "MarketSlap: limit-friendly arbs and +EV ...".
export const TITLE = `MarketSlap: ${HEADLINE[0].toLowerCase()}${HEADLINE.slice(1, -1)}`;
// The share card (og:image). A NEW file name on every change, never the old
// one overwritten: iMessage, X and Slack cache a preview by the image URL, so
// an overwritten file keeps showing the old card. scripts/make-og.mjs draws
// it from the constants above and writes exactly this path.
export const OG_IMAGE = "/og-2026-12-18b.png";
// Second line on the card and in og:description: what else the site does.
// Owner's wording (2026-12-14, "into profit" 2026-12-15); "all the major
// sportsbooks" was proposed and dropped: the board sees nine books, and a
// coverage claim reads as false the moment a reader's book is missing, the
// same way "every sports arb" did.
export const SCAN_LINE = "Rescanned every 2 minutes. Sportsbooks and prediction markets compared, plus a promo converter that turns sportsbooks' promotions into profit.";
