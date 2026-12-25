// The sports board: +EV prices and arbitrage pairs from the sports scanner,
// which runs on its own server and rewrites data.json every 2 minutes (3 before 2026-12-13, 5 before 2026-12-07) as
// { scannedAt, rows, arbs }.
//
// The site never talks to the odds feed. /api/sports-board fetches the
// scanner's data.json server-side (SPORTS_BOARD_URL, optionally with
// SPORTS_BOARD_TOKEN) and passes on only what sanitizeBoard keeps. The feed's
// license allows showing DERIVED results publicly, never the raw feed or its
// key, so this is a whitelist, not a blacklist: a field the scanner adds
// later reaches no visitor until it is named here.
//
// Also dropped on purpose:
//   stake    sized from the scanner's own bankroll; not advice to anyone else
//   lead     a research tag ("to test forward, not an edge")
//   source   which upstream a row came from
//   propLimit Pinnacle's own prop cap; the scanner sends a yes/no lowLimit
//            (cap of $250 or less) instead, which IS passed (2026-12-04)
// and every link that is not plain https, so a bad value cannot become a
// javascript: URL on the page.

import { venueLink } from "./titles.js";

export const ROW_FIELDS = ["venue", "sport", "event", "game", "home", "away", "commence", "market", "family", "subject",
  "point", "side", "label", "am", "dec", "decNet", "price", "p", "ev", "evNet", "n", "disp", "limit", "flags", "link", "ageS", "lowLimit"];
export const ARB_FIELDS = ["sport", "event", "game", "home", "away", "commence", "market", "family", "subject", "who",
  "point", "margin", "ret", "payout", "maxPayout", "maxStake", "maxProfit", "lowLimit", "room"];
export const LEG_FIELDS = ["venue", "side", "label", "am", "dec", "decNet", "limit", "link", "ageS", "lowLimit"];

export const VENUE_NAMES = {
  kalshi: "Kalshi", polymarket: "Polymarket US", polymarket_us: "Polymarket US", novig: "Novig", prophetx: "ProphetX",
  draftkings: "DraftKings", fanduel: "FanDuel", betmgm: "BetMGM", williamhill_us: "Caesars", fanatics: "Fanatics",
  hardrockbet: "Hard Rock Bet", espnbet: "ESPN BET", betrivers: "BetRivers", ballybet: "Bally Bet", fliff: "Fliff",
  bovada: "Bovada", betonlineag: "BetOnline", betus: "BetUS", mybookieag: "MyBookie", bet365: "bet365",
};
// Venues that publish a size at the price. A sportsbook's limit is per
// account and unknown, so only an exchange hedge can be too small.
export const EXCHANGE_VENUES = ["kalshi", "polymarket", "polymarket_us", "novig", "prophetx"];
// Which hedge a promo line uses, as the page picks it (board v57 pFits): the
// first at another venue whose size, when known, covers the hedge stake for
// this promo and amount. A $100 bonus bet at +1250 needs ~$1,150 on the other
// side (bonus hedge = amount x (promo odds - 1) / hedge odds after fees), and
// an exchange with $200 at that price cannot take it. The default view is a
// $100 bonus bet, which is what the server-side counts use.
// The longest promo price the site counts (owner, 2026-12-14): +500. A bonus
// bet's hedge grows with about the square of the odds (a $100 bonus bet needs
// ~$140 of cash at +200, ~$420 at +500, ~$900 at +1000), and the keep rate
// falls past +500 (Dec 10 scan: 72% at +300..+499, 63% at +500+), so a longer
// line costs more cash to keep less. The converter is asked to default to the
// same cap; until it does, Pro's "No max odds" view can show more than we count.
export const PROMO_MAX_DEC = 6;
export const promoOddsCounted = x => x?.dec > 1 && x.dec <= PROMO_MAX_DEC;
export function promoHedge(e, x, amount = 100) {
  if (!promoOddsCounted(x)) return null;
  return (e.h || []).find(y => y.venue !== x.venue && (!EXCHANGE_VENUES.includes(y.venue) || y.limit == null || !(y.decNet > 1)
    || Number(y.limit) >= amount * (x.dec - 1) / y.decNet - 0.5)) || null;
}
export const SPORT_NAMES = {
  americanfootball_nfl: "NFL", americanfootball_ncaaf: "College football", baseball_mlb: "MLB",
  basketball_nba: "NBA", icehockey_nhl: "NHL", basketball_ncaab: "College basketball",
  soccer_epl: "Premier League", soccer_uefa_champs_league: "Champions League", soccer_usa_mls: "MLS",
};
export const venueName = v => VENUE_NAMES[v] ?? String(v ?? "");
export const sportName = s => SPORT_NAMES[s] ?? String(s ?? "");

const MAX_ROWS = 5000, MAX_ARBS = 2000, MAX_STR = 300;

function clean(v) {
  if (v == null) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") return v.slice(0, MAX_STR);
  if (typeof v === "boolean") return v;
  return null;
}
function safeLink(v) {
  if (typeof v !== "string") return null;
  // venueLink: polymarket.com is never linked, here either.
  try { const u = new URL(v); return u.protocol === "https:" ? venueLink(u.toString()) : null; } catch { return null; }
}
function pick(o, fields) {
  const out = {};
  for (const k of fields) {
    if (k === "link") out.link = safeLink(o[k]);
    else if (k === "flags") out.flags = Array.isArray(o.flags) ? o.flags.filter(f => typeof f === "string").slice(0, 10).map(f => f.slice(0, 40)) : [];
    else out[k] = clean(o[k]);
  }
  return out;
}

// data.json -> what a visitor may see. Throws on a body that is not the
// board's shape: a broken read must look broken, never like an empty board.
// An arb or an ended arb: the whitelisted fields, at most 4 legs. An ended
// arb's leg may be { venue, side, gone: true } when that venue no longer
// quotes its side; then it has no price, and ret and margin are null.
// `ended` is capped (MAX_ENDED, and MAX_ENDED_BYTES since a function
// response over 4.5MB is refused); dropping some only costs an open sheet
// its update, and endedTruncated says so.
export const MAX_ENDED = 3000;
export const MAX_ENDED_BYTES = 1_500_000;
// `evEnded` (scanner, board v61, 2026-12-17): +EV prices published in the
// last 60 minutes that have since left the board, at most 2,000. A priced
// entry is a row (ROW_FIELDS) plus ended: true, its EV the LATEST (usually
// below 0, or cut by the row cap). A gone entry means the venue no longer
// quotes that price, and carries only EV_GONE_FIELDS. The page uses them
// only to say "No longer +EV" on an open +EV sheet; NOTHING on the site
// counts them as +EV prices (landing, locked counts, logs). Capped like
// `ended`, with evEndedTruncated.
export const MAX_EV_ENDED = 2000;
export const MAX_EV_ENDED_BYTES = 1_000_000;
export const EV_GONE_FIELDS = ["market", "subject", "point", "side", "venue", "event", "commence"];
// A +EV row. `tie` (scanner, board v67, 2026-12-24) is the chance the line ends
// level, on lines where that venue pays 50c a contract for it. The page tells
// three cases apart: a number, null (not known), and no key at all (not one of
// those lines). So it is not in ROW_FIELDS, where pick() makes a missing key null.
const isChance = v => typeof v === "number" && v >= 0 && v <= 1;
function cleanRow(r) {
  return { ...pick(r, ROW_FIELDS), ...(r.tie === null || isChance(r.tie) ? { tie: r.tie } : {}) };
}
function cleanEvEnded(x) {
  return x.gone === true ? { ...pick(x, EV_GONE_FIELDS), ended: true, gone: true } : { ...cleanRow(x), ended: true };
}
function cleanArb(a, ended = false) {
  const legs = a.legs.filter(l => l && typeof l === "object").slice(0, 4)
    .map(l => (ended && l.gone === true ? { ...pick(l, LEG_FIELDS), gone: true } : pick(l, LEG_FIELDS)));
  return { ...pick(a, ARB_FIELDS), ...(ended ? { ended: true } : {}), legs };
}

export function sanitizeBoard(j, now = Date.now()) {
  if (!j || typeof j !== "object" || !Array.isArray(j.rows) || !Array.isArray(j.arbs)) throw new Error("not a sports board: expected { scannedAt, rows, arbs }");
  const scanned = Date.parse(j.scannedAt);
  if (!Number.isFinite(scanned)) throw new Error("sports board has no scannedAt");
  const rows = j.rows.filter(r => r && typeof r === "object").slice(0, MAX_ROWS).map(cleanRow);
  const isArb = a => a && typeof a === "object" && Array.isArray(a.legs);
  const arbs = j.arbs.filter(isArb).slice(0, MAX_ARBS).map(a => cleanArb(a));
  // `ended` (2026-12-12): arbs from the last hour that are no longer arbs,
  // re-priced at the same two venues on the same line. The page uses them
  // only to update an open arb sheet; nothing on the site counts them.
  const ended = [];
  let endedBytes = 0, endedTruncated = false;
  for (const a of (Array.isArray(j.ended) ? j.ended : []).filter(isArb)) {
    const c = cleanArb(a, true), n = JSON.stringify(c).length;
    if (ended.length >= MAX_ENDED || endedBytes + n > MAX_ENDED_BYTES) { endedTruncated = true; break; }
    endedBytes += n; ended.push(c);
  }
  const evEnded = [];
  let evEndedBytes = 0, evEndedTruncated = false;
  for (const x of (Array.isArray(j.evEnded) ? j.evEnded : []).filter(x => x && typeof x === "object")) {
    const c = cleanEvEnded(x), n = JSON.stringify(c).length;
    if (evEnded.length >= MAX_EV_ENDED || evEndedBytes + n > MAX_EV_ENDED_BYTES) { evEndedTruncated = true; break; }
    evEndedBytes += n; evEnded.push(c);
  }
  return {
    scannedAt: new Date(scanned).toISOString(),
    ageSeconds: Math.max(0, Math.round((now - scanned) / 1000)),
    rows, arbs, ended, evEnded,
    truncated: j.rows.length > MAX_ROWS || j.arbs.length > MAX_ARBS,
    endedTruncated, evEndedTruncated,
  };
}

// The scanner's data.json, fetched server-side and sanitized. Used by the
// page's route and by the arb recorder, so both see the same whitelist.
// Returns { board } or { status, error }; never throws.
//
// `background: true` sends X-Board-Background: 1, which the scanner reads
// as "no person is looking" (2026-12-04): it rescans every 5 minutes only
// while a PERSON has fetched in the last 10, else every 30. Only the arb
// recorder sends it; page reads must not, they are what say someone is
// looking.
export async function fetchBoard(env = process.env, { background = false } = {}) {
  const url = env.SPORTS_BOARD_URL;
  if (!url) return { status: 503, error: "sports board not configured (SPORTS_BOARD_URL)" };
  const headers = { accept: "application/json" };
  if (env.SPORTS_BOARD_TOKEN) headers.authorization = `Bearer ${env.SPORTS_BOARD_TOKEN}`;
  if (background) headers["x-board-background"] = "1";
  let body;
  try {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!r.ok) return { status: 502, error: `scanner answered ${r.status}` };
    body = await r.json();
  } catch (e) {
    return { status: 502, error: `scanner unreachable: ${e.name === "TimeoutError" ? "timed out" : e.message}` };
  }
  try { return { board: sanitizeBoard(body) }; } catch (e) { return { status: 502, error: e.message }; }
}

// Counts only, for the signed-out landing page (/api/board-summary): how
// many arbs and +EV prices the last scan found, over how many games and
// books. No price, game, line or link leaves here, so it can be shown to
// anyone without giving the board away. A +EV price is a row whose edge
// after fees (evNet) is above zero, the same test the board's list uses.
//
// Arbs over 10% (board v46) and under $100 of room (v56) are not counted,
// as the page hides them by default, though their games and books still are.
export function summarizeBoard(board) {
  const rows = board.rows || [], allArbs = board.arbs || [];
  const arbs = allArbs.filter(isCountedArb);
  const ev = rows.filter(r => Number(r.evNet) > 0);
  const games = new Set([...rows.map(r => r.event), ...allArbs.map(a => a.event)].filter(Boolean));
  const books = new Set([...rows.map(r => r.venue), ...allArbs.flatMap(a => (a.legs || []).map(l => l.venue))].filter(Boolean));
  const sports = [...new Set([...rows.map(r => r.sport), ...allArbs.map(a => a.sport)].filter(Boolean))].map(sportName).sort();
  return { scannedAt: board.scannedAt, ageSeconds: board.ageSeconds, arbs: arbs.length, evPrices: ev.length, games: games.size, books: books.size, sports };
}

// ---- Arbs the board calls suspect (board v46, 2026-12-10)
// The page hides arbs returning more than 10% by default ("Hide 10%+"): on
// the scan that prompted it, every one had a stale bet365 NBA prop leg.
// data.json still carries them, so the page can show them on request; what
// the SITE counts as an arb (the arb log, the landing's counts, the locked
// counts) leaves them out, the same cut, so no figure we publish rests on
// one. Same test as the app's: ret above SUSPECT_RET.
export const SUSPECT_RET = 0.10;
export const isSuspectArb = a => Number(a?.ret) > SUSPECT_RET;

// ---- Arbs too small to count (board v56, 2026-12-13)
// The board's Arbs tab hides, by default, an arb whose total stake room at
// the shown prices is under $100 ("asize"). data.json carries that room as
// `room` (dollars, or null when no leg has a limit). The site counts an arb
// only when the default view would show it: room unknown, or $100 or more.
export const MIN_ROOM = 100;
export const isSmallArb = a => a?.room != null && Number.isFinite(Number(a.room)) && Number(a.room) < MIN_ROOM;
// What the SITE counts as an arb: the landing, the locked counts, the arb log.
export const isCountedArb = a => !isSuspectArb(a) && !isSmallArb(a);

// ---- The promo converter (board v46): promo.json beside data.json
// { scannedAt, promos, offers }, rewritten every scan, same server and token.
//   promos  a line to place a sportsbook promo on (p: the promo book's
//           prices) and the best hedges at other venues (h, at most 5)
//   offers  DraftKings' and Bally Bet's public promos ("Running now")
// Same rule as the board: a whitelist, so a field the scanner adds later
// reaches nobody until it is named here. propLimit (Pinnacle's prop cap) is
// never passed; it becomes the same yes/no lowLimit the scanner sends on
// data.json (cap of LOW_LIMIT or less), which is all the page reads of it.
export const PROMO_FIELDS = ["sport", "event", "game", "home", "away", "commence", "market", "family", "subject", "who",
  "point", "side", "label", "hside", "hlabel"];
export const PROMO_PRICE_FIELDS = ["venue", "am", "dec", "link", "ageS"];
export const PROMO_HEDGE_FIELDS = ["venue", "am", "dec", "decNet", "limit", "link", "ageS"];
// Offers (board v57, 2026-12-14): "starts" and "seen" (when the book's page
// last showed it) ride beside "ends"; "states" are the book's own, upper
// case, and may include AB, ON or PR; an EMPTY list means the book published
// no restriction, not "everywhere". A "convert" means the converter can use
// it; a "boost" means a fixed boosted line, which is never convertible.
export const OFFER_FIELDS = ["id", "book", "type", "label", "title", "detail", "sport", "starts", "ends", "seen", "link", "targeted"];
export const LOW_LIMIT = 250;
// Vercel refuses a function response over 4.5MB; promo.json was ~3.9MB raw
// when it launched. Past this the list is cut, and says so (truncated).
export const MAX_PROMO_BYTES = 4_000_000;
const MAX_PROMOS = 5000, MAX_OFFERS = 200;

const arr = v => (Array.isArray(v) ? v.filter(x => x && typeof x === "object") : []);
function sanitizeOffer(o) {
  const out = pick(o, OFFER_FIELDS);
  out.states = Array.isArray(o.states) ? o.states.filter(s => typeof s === "string" && /^[a-z]{2}$/i.test(s)).slice(0, 60) : [];
  const b = o.boost && typeof o.boost === "object" ? { price: clean(Number(o.boost.price)), was: clean(Number(o.boost.was)) } : null;
  out.boost = b && b.price != null ? b : null;
  const c = o.convert && typeof o.convert === "object" ? o.convert : null;
  out.convert = c && (c.type === "boost" || c.type === "bonus")
    ? { type: c.type, ...(c.type === "boost" ? { boost: clean(Number(c.boost)) } : {}), ...(c.amount != null ? { amount: clean(Number(c.amount)) } : {}) }
    : null;
  return out;
}

// promo.json's bonusValue (scanner, board v59, 2026-12-14; rebuilt every
// scan): what a $100 bonus bet converts to in cash at each sportsbook, the
// same function as the Thursday promo_value fact. Per book, the median
// across that book's games of each game's best game line at +200 to +500,
// hedged at another sportsbook or an exchange with size for the $100 hedge,
// rounded to the dollar. ABSENT MEANS UNDER THE BAR, never zero: a book with
// fewer than minGames games is missing from byBook, a sport with fewer than
// minBooks such books from bySport (NFL is usually missing on Monday and
// Tuesday: only games within "hours" count). overall pools every sport's
// games per book and is null under the bar. Null when a build did not run.
const KEY_RE = /^[a-z0-9_]{1,40}$/;
function sanitizeBonusBooks(o) {
  const out = {};
  for (const [k, v] of Object.entries(o && typeof o === "object" ? o : {})) {
    if (!KEY_RE.test(k) || !v || typeof v !== "object") continue;
    const cash = clean(Number(v.cash)), games = clean(Number(v.games));
    if (cash == null) continue;
    out[k] = { cash, games };
  }
  return out;
}
export function sanitizeBonusValue(bv) {
  if (!bv || typeof bv !== "object") return null;
  const bySport = {};
  for (const [k, v] of Object.entries(bv.bySport && typeof bv.bySport === "object" ? bv.bySport : {})) {
    if (!KEY_RE.test(k) || !v || typeof v !== "object") continue;
    bySport[k] = { games: clean(Number(v.games)), byBook: sanitizeBonusBooks(v.byBook) };
  }
  const built = Date.parse(bv.builtAt);
  const num = x => clean(Number(x));
  return {
    builtAt: Number.isFinite(built) ? new Date(built).toISOString() : null,
    amount: num(bv.amount), band: Array.isArray(bv.band) ? bv.band.slice(0, 2).map(num) : null,
    hours: num(bv.hours), minGames: num(bv.minGames), minBooks: num(bv.minBooks),
    bySport,
    overall: bv.overall && typeof bv.overall === "object" ? { games: num(bv.overall.games), byBook: sanitizeBonusBooks(bv.overall.byBook) } : null,
  };
}

// promo.json -> what a reader may see. Throws on a body that is not its
// shape, like sanitizeBoard: a broken read must look broken, not empty.
export function sanitizePromos(j, now = Date.now()) {
  if (!j || typeof j !== "object" || !Array.isArray(j.promos)) throw new Error("not a promo file: expected { scannedAt, promos, offers }");
  const scanned = Date.parse(j.scannedAt);
  if (!Number.isFinite(scanned)) throw new Error("promo file has no scannedAt");
  // When the books' offer pages were last read (v57); the lines' own age is scannedAt.
  const offersAt = Number.isFinite(Date.parse(j.offersAt)) ? new Date(Date.parse(j.offersAt)).toISOString() : null;
  const bonusValue = sanitizeBonusValue(j.bonusValue);
  let promos = arr(j.promos).slice(0, MAX_PROMOS).map(e => {
    const lim = e.propLimit == null ? null : Number(e.propLimit);
    return {
      ...pick(e, PROMO_FIELDS),
      lowLimit: e.lowLimit === true || (Number.isFinite(lim) && lim <= LOW_LIMIT),
      p: arr(e.p).slice(0, 12).map(x => pick(x, PROMO_PRICE_FIELDS)),
      h: arr(e.h).slice(0, 5).map(x => pick(x, PROMO_HEDGE_FIELDS)),
    };
  });
  const offers = arr(j.offers).slice(0, MAX_OFFERS).map(sanitizeOffer);
  let truncated = j.promos.length > MAX_PROMOS || arr(j.offers).length > MAX_OFFERS;
  const out = () => ({ scannedAt: new Date(scanned).toISOString(), ageSeconds: Math.max(0, Math.round((now - scanned) / 1000)), offersAt, bonusValue, promos, offers, truncated });
  let size = JSON.stringify(out()).length;
  if (size > MAX_PROMO_BYTES) {
    // Drop from the end, by the measured share, until it fits.
    while (size > MAX_PROMO_BYTES && promos.length) {
      promos = promos.slice(0, Math.floor(promos.length * (MAX_PROMO_BYTES / size) * 0.98));
      truncated = true;
      size = JSON.stringify(out()).length;
    }
  }
  return out();
}

// The scanner's promo.json, fetched server-side and sanitized.
// Returns { promos } or { status, error }; never throws.
export async function fetchPromos(env = process.env) {
  const url = env.SPORTS_PROMO_URL;
  if (!url) return { status: 503, error: "promo converter not configured (SPORTS_PROMO_URL)" };
  const headers = { accept: "application/json" };
  if (env.SPORTS_BOARD_TOKEN) headers.authorization = `Bearer ${env.SPORTS_BOARD_TOKEN}`;
  let body;
  try {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(10000), cache: "no-store" });
    if (!r.ok) return { status: 502, error: `scanner answered ${r.status}` };
    body = await r.json();
  } catch (e) {
    return { status: 502, error: `scanner unreachable: ${e.name === "TimeoutError" ? "timed out" : e.message}` };
  }
  try { return { promos: sanitizePromos(body) }; } catch (e) { return { status: 502, error: e.message }; }
}
