// Card titles, cleaned once.
//
// Shared by /api/markets and /api/search for the same reason
// lib/sportsKeys.js is shared: a divergent copy would show one title on
// the grid and a different one in search results for the same market,
// and the reader has no way to tell which is the market's real name.

const REDUNDANT_SIDE =
  /^(?:above|below|over|under|more than|less than|greater than|at least|at most)\s+(\$?\s*-?[\d,]+(?:\.\d+)?)\s*(%|k|m|bn|billion|trillion|million)?\.?$/i;

export function cleanTitle(raw) {
  const t = String(raw || "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();

  const parts = t.split(/\s+[\u2014\u2013-]\s+/);
  if (parts.length < 2) return t;

  const side = parts[parts.length - 1].trim();
  const question = parts.slice(0, -1).join(" \u2014 ").trim();

  // A label the question already states in full adds nothing. Kalshi
  // labels a candidate market with the candidate, so "Will Jon Ossoff
  // be the Democratic Presidential nominee in 2028? — Jon Ossoff" says
  // the name twice, on every one of 394 politics cards.
  //
  // Not on a MATCHUP, though. "Miami vs Washington (Aug 29) — Miami"
  // names both teams in the question, so there the label is the only
  // thing saying which side the price belongs to — dropping it is the
  // exact regression this function was tightened to stop. A question
  // naming one subject and a question naming two are different cases,
  // and "vs" is what separates them.
  const isMatchup = /\bv(?:s\.?|\.)\s/i.test(question);
  if (!isMatchup && side.length >= 3) {
    const escSide = side.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(^|[^\\w])${escSide}([^\\w]|$)`, "i").test(question)) return question;
  }

  const m = side.match(REDUNDANT_SIDE);
  if (!m) return t;

  const number = m[1].replace(/[$\s,]/g, "");
  const unit = (m[2] || "").toLowerCase();
  if (!number) return t;

  // Whole-number match, so "2.0" cannot be satisfied by "2026".
  const esc = number.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const statesNumber = new RegExp(`(?<![\\d.])${esc}(?![\\d])`).test(question.replace(/,/g, ""));
  if (!statesNumber) return t;

  // A unit on the label must also appear, or "700" alone could match a
  // question about a different quantity entirely.
  if (unit && !new RegExp(unit === "%" ? "%" : `\\b${unit}\\b`, "i").test(question)) return t;

  return question;
}

// A polymarket.us web URL.
//
// `/event/<slug>` is right for a futures or non-game market and WRONG
// for a game: every `aec-` slug 404s there, which is every sports pair
// on the site. The real route was read off polymarket.us's own markup
// rather than guessed —
//
//   href="/sports/atp/atp-marnav-novdjo-2026-08-30
//         ?marketSlug=aec-atp-marnav-novdjo-2026-08-30&outcomeId=10941"
//
// so a game is /sports/<league>/<slug without the aec- prefix> with the
// full slug repeated as ?marketSlug=. The league is the first segment
// after the prefix. Verified against a live fixture: the built URL
// returns a page titled "Seattle Mariners vs. Boston Red Sox".
//
// polymarket.com has the SAME split — see polymarketComUrl below.
// `eventSlug` is the parent event, stored as markets.event_ticker. A
// non-game .us market is addressed by its EVENT, not by itself:
// /event/gdpc-us-saa-q3-2026-10-29-gt2pt0 is a not-found page, while
// /event/us-saa-q3-2026-10-29?marketSlug=gdpc-us-saa-q3-2026-10-29-gt2pt0
// is the market. It cannot be derived — the family prefix varies in
// length and "cpc-btc-100k-10-31-2026" belongs to the event "btc-100k",
// which drops the date.
export function polymarketUsUrl(slug, eventSlug = null) {
  const s = String(slug || "").trim();
  const ev = String(eventSlug || "").trim();
  if (!s && !ev) return "https://polymarket.us/";
  if (!s) return `https://polymarket.us/event/${ev}`;

  if (!s.startsWith("aec-")) {
    // Without the parent this is the market slug on an /event/ route,
    // which 404s — but it is still the closest thing we have, and it
    // was the behaviour before the event slug was stored. Rows written
    // before that backfill land here.
    if (!ev) return `https://polymarket.us/event/${s}`;
    return ev === s
      ? `https://polymarket.us/event/${ev}`
      : `https://polymarket.us/event/${ev}?marketSlug=${encodeURIComponent(s)}`;
  }

  // A re-listed game ("-v2") keeps the plain name in the path and the
  // full one in marketSlug. With -v2 in the path the page names no teams.
  const rest = s.slice(4).replace(/-v\d+$/, "");
  const league = rest.split("-")[0];
  // A prefix with nothing usable after it is not a game slug; sending
  // the reader to a route built from half a slug is worse than the
  // listing page they can search from.
  if (!league || !rest.includes("-")) return "https://polymarket.us/";
  return `https://polymarket.us/sports/${league}/${rest}?marketSlug=${encodeURIComponent(s)}`;
}

// A polymarket.com web URL.
//
// The same split as .us, and it was wrong here for every game on the
// site: `/event/mlb-ari-hou-2026-09-04` renders a not-found page while
// `/sports/mlb/mlb-ari-hou-2026-09-04` is the game. The comment above
// used to claim .com was unaffected; it was not, and nobody checked
// because the .us fix looked like the whole problem.
//
// Unlike .us there is no `aec-` prefix to key on — the event slug and
// the market slug are the SAME string on .com (verified against Gamma:
// /markets?slug=mlb-ari-hou-2026-09-04 reports an event of the same
// slug). So a game is recognised by its SHAPE: league, two team codes,
// and an ISO date. `mlb-world-series-champion-2026` does not match,
// which is correct — futures markets do live under /event/.
//
// STATUS CODES CANNOT TEST THIS, and neither can the not-found marker:
// polymarket.com answers 200 for every path, and the string "not found"
// appears in the bundle of pages that ARE found. The discriminator is
// content that only the right page has — the built URL returns 18
// mentions of the two teams where /event/ returns zero, against a
// deliberately-wrong control that also returns zero.
const COM_GAME_SLUG = /^([a-z]{2,10})-[a-z0-9]{2,4}-[a-z0-9]{2,4}-\d{4}-\d{2}-\d{2}$/;

export function polymarketComUrl(slug) {
  const s = String(slug || "").trim();
  if (!s) return "https://polymarket.com/";
  const m = s.match(COM_GAME_SLUG);
  return m
    ? `https://polymarket.com/sports/${m[1]}/${s}`
    : `https://polymarket.com/event/${s}`;
}
