// The sports board: +EV prices and arbitrage pairs from the sports scanner,
// which runs on its own server and rewrites data.json every 3 minutes (5 before 2026-12-07) as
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

export const ROW_FIELDS = ["venue", "sport", "event", "game", "home", "away", "commence", "market", "family", "subject",
  "point", "side", "label", "am", "dec", "decNet", "price", "p", "ev", "evNet", "n", "disp", "limit", "flags", "link", "ageS", "lowLimit"];
export const ARB_FIELDS = ["sport", "event", "game", "home", "away", "commence", "market", "family", "subject", "who",
  "point", "margin", "ret", "payout", "maxPayout", "maxStake", "maxProfit", "lowLimit"];
export const LEG_FIELDS = ["venue", "side", "label", "am", "dec", "decNet", "limit", "link", "ageS", "lowLimit"];

export const VENUE_NAMES = {
  kalshi: "Kalshi", polymarket: "Polymarket US", polymarket_us: "Polymarket US", novig: "Novig", prophetx: "ProphetX",
  draftkings: "DraftKings", fanduel: "FanDuel", betmgm: "BetMGM", williamhill_us: "Caesars", fanatics: "Fanatics",
  hardrockbet: "Hard Rock Bet", espnbet: "ESPN BET", betrivers: "BetRivers", ballybet: "Bally Bet", fliff: "Fliff",
  bovada: "Bovada", betonlineag: "BetOnline", betus: "BetUS", mybookieag: "MyBookie", bet365: "bet365",
};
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
  try { const u = new URL(v); return u.protocol === "https:" ? u.toString() : null; } catch { return null; }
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
export function sanitizeBoard(j, now = Date.now()) {
  if (!j || typeof j !== "object" || !Array.isArray(j.rows) || !Array.isArray(j.arbs)) throw new Error("not a sports board: expected { scannedAt, rows, arbs }");
  const scanned = Date.parse(j.scannedAt);
  if (!Number.isFinite(scanned)) throw new Error("sports board has no scannedAt");
  const rows = j.rows.filter(r => r && typeof r === "object").slice(0, MAX_ROWS).map(r => pick(r, ROW_FIELDS));
  const arbs = j.arbs.filter(a => a && typeof a === "object" && Array.isArray(a.legs)).slice(0, MAX_ARBS)
    .map(a => ({ ...pick(a, ARB_FIELDS), legs: a.legs.filter(l => l && typeof l === "object").slice(0, 4).map(l => pick(l, LEG_FIELDS)) }));
  return {
    scannedAt: new Date(scanned).toISOString(),
    ageSeconds: Math.max(0, Math.round((now - scanned) / 1000)),
    rows, arbs,
    truncated: j.rows.length > MAX_ROWS || j.arbs.length > MAX_ARBS,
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
export function summarizeBoard(board) {
  const rows = board.rows || [], arbs = board.arbs || [];
  const ev = rows.filter(r => Number(r.evNet) > 0);
  const games = new Set([...rows.map(r => r.event), ...arbs.map(a => a.event)].filter(Boolean));
  const books = new Set([...rows.map(r => r.venue), ...arbs.flatMap(a => (a.legs || []).map(l => l.venue))].filter(Boolean));
  const sports = [...new Set([...rows.map(r => r.sport), ...arbs.map(a => a.sport)].filter(Boolean))].map(sportName).sort();
  return { scannedAt: board.scannedAt, ageSeconds: board.ageSeconds, arbs: arbs.length, evPrices: ev.length, games: games.size, books: books.size, sports };
}
