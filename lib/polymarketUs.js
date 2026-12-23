import { teamNameKey } from "./sportsKeys.js";

// Polymarket US — a separate venue, not a mirror of polymarket.com.
//
// polymarket.com and polymarket.us are different exchanges with
// different market sets, different slugs, and different books. A US
// account can only trade the .us one, so pricing a Kalshi leg against
// a .com book produces an edge the reader cannot take.
//
// Verified on the same claim, same moment:
//
//   Kalshi         Bitcoin above $199,999.99 by Dec 31 2026   0.03 / 0.04
//   Polymarket US  Bitcoin above $200k by 12/31/2026          0.05
//
// CORRECTION, and the reason the next part matters: an earlier version
// of this comment claimed .us lists no per-game markets, "589 live MLB
// markets, every one a future". That was wrong. It came from paginating
// /v1/markets and /v1/events and finding none — but GAME markets are
// not returned by the list endpoints while they are OPEN. /v1/events
// does page through `aec-` slugs, chronologically, from Oct 2025 — so a
// sweep of it looks like it disproves this — but
// /v1/events?closed=false returns 600+ open events and zero games. A
// game appears in the listing only once it can no longer be traded,
// while a direct lookup of aec-mlb-mil-nym-2026-08-27 returns a live
// book immediately.
//
// So games are reachable ONLY by direct slug lookup, and any future
// attempt to enumerate them from a list endpoint will conclude they do
// not exist. They do.
//
// Public market data needs no key: gateway.polymarket.us. The
// authenticated api.polymarket.us is for trading and is not used here.
const GATEWAY = "https://gateway.polymarket.us/v1";

// A plain, honest client identifier. The gateway does not require one —
// it answers with any User-Agent or none — but naming ourselves to a
// venue we poll on a schedule is the polite default.
//
// NOTE for anyone testing this from a sandbox: a 403 whose body reads
// "Host not in allowlist: gateway.polymarket.us" is the local egress
// proxy, NOT Polymarket. It says nothing about this code. Verify with
// curl (which is proxied differently) or in a deployed environment.
const UA = "housedge/1.0 (+https://housedge.vercel.app)";
const usFetch = (url) => fetch(url, { headers: { "User-Agent": UA } });

export const POLY_US_PLATFORM = "polymarket_us";

export function polyUsUrl(slug) {
  return slug ? `https://polymarket.us/event/${slug}` : "https://polymarket.us/";
}

// The strike lives in the SLUG, not the question. Polymarket US
// templates a whole family under one title —
//
//   question  "Will Bitcoin be above ___ in 2026?"
//   slug      cpc-btc-above-yr-12-31-2026-200k
//
// — so the title alone cannot distinguish the $200k market from the
// $250k one. Every scalar gate in lib/v2/claims.js reads titles, so the
// strike has to be put back into the title for them to work at all.
// Without this the two would look identical and pair interchangeably,
// which is exactly the bucket problem the gates exist to stop.
const STRIKE_RE = /-(\d+(?:\.\d+)?)(k|m)?$/i;

export function synthesizeTitle(market) {
  const q = String(market.question || "").trim();
  // `titleShort` is the market's own side label — "Above 2.5%",
  // "$200,000", "Cut", "Jon Ossoff (D)" — and every one of the 5,877
  // non-sports US markets carries one.
  const short = String(market.titleShort || "").replace(/\s+/g, " ").trim();

  // "Will Bitcoin be above ___ in 2026?" — the placeholder families.
  // titleShort already holds the strike in display form, so prefer it
  // and keep the slug parse as the fallback it always was.
  if (q.includes("___")) {
    if (short) return q.replace("___", short);
    const m = String(market.slug || "").match(STRIKE_RE);
    if (!m) return q;
    let value = parseFloat(m[1]);
    if (!isFinite(value)) return q;
    if (m[2]) value *= (m[2].toLowerCase() === "k" ? 1e3 : 1e6);
    return q.replace("___", `$${value.toLocaleString("en-US")}`);
  }

  // Everything else in a templated family shares ONE question: all six
  // GDP strikes are "US GDP Growth in Q3 2026?", every candidate in a
  // race is "Who will win ...?". 5,866 of 5,877 non-sports US markets
  // share a question with a sibling, so without the side label the
  // whole catalogue collapses to ~1,062 distinct titles and the scalar
  // gates have nothing to tell family members apart with. That is why
  // crypto matched exactly one family (the ___ case above, the only one
  // this function used to handle) and politics matched nothing at all.
  //
  // The em-dash form mirrors how Kalshi writes its own side labels
  // ("... in Q3 2026? — Above 3.0%"), which is also the shape the
  // extractors in lib/v2/claims.js already read.
  if (!short) return q;
  if (/^(yes|no)$/i.test(short)) return q;             // binary: adds nothing
  if (q.toLowerCase().includes(short.toLowerCase())) return q;  // already stated
  return `${q} — ${short}`;
}

// outcomes and outcomePrices are NOT reliably aligned here either: a
// market with outcomes ["No","Yes"] came back with prices
// ["0.0400","0.97"] where 0.04 is the YES price. `marketSides` pairs a
// description with its own price explicitly, so read that and treat the
// parallel arrays as a fallback only.
export function sidePrices(market) {
  const sides = Array.isArray(market.marketSides) ? market.marketSides : [];
  let yes = null, no = null;

  for (const s of sides) {
    const px = Number(s.price);
    if (!isFinite(px)) continue;
    const label = String(s.description || "").toLowerCase();
    if (s.long === true || label === "yes") yes = px;
    else if (s.long === false || label === "no") no = px;
  }

  if (yes == null && no != null) yes = Math.round((1 - no) * 10000) / 10000;
  if (no == null && yes != null) no = Math.round((1 - yes) * 10000) / 10000;
  return { yes, no };
}

// Polymarket US lists 71,378 open markets, MEASURED 2026-09-08 by
// paging /v1/markets?closed=false to exhaustion: 143 pages of 500.
//
// This ceiling has now been wrong twice, the same way both times. The
// original 20 x 200 = 4,000 covered a fifth of the venue, and I used
// that partial set to conclude the two venues do not overlap outside
// sports — politics showed 191 markets where there were 2,469. It was
// then raised to 60 x 500 = 30,000 against a venue of ~20,500, which
// was headroom at the time; the venue has since grown 3.5x and 30,000
// is 42% of it.
//
// So the number is not the fix — SAYING SO is. Exhausting the page cap
// used to end the loop indistinguishably from reading a short page,
// which is a truncation reported as a complete catalogue: the same
// shape as the embedded-titles read that re-bought politics embeddings
// every run. `truncated` is now returned and flows into the discovery
// job's `truncatedReads`, which fails the run.
//
// The cap is 400 pages (200,000 markets) so it is headroom rather than
// a limit, and it costs nothing: the loop early-stops on the first
// short page, so a 143-page catalogue issues 144 requests whatever the
// cap says. Page size is the maximum the gateway accepts.
export async function fetchPolymarketUs({ maxPages = 400, pageSize = 500, concurrency = 6 } = {}) {
  const out = [];
  const errors = [];
  let pagesRead = 0;
  // Only a SHORT PAGE proves the catalogue ended. Stopping for any
  // other reason — an error, or running out of pages — is a truncation
  // even though the rows already read are fine.
  let sawShortPage = false;

  // Paged in waves rather than one request at a time.
  //
  // Sixty sequential pages is most of a politics discovery run's budget
  // before it has fetched anything else, and every non-sports category
  // pays it to keep the handful of markets that belong to it. With the
  // fetch that slow, the run hit Vercel's 300s ceiling and returned no
  // body at all - the category could not be rebuilt.
  //
  // Waves keep the early-stop: a short page means the catalogue ended,
  // so the wave containing it is the last one worth issuing.
  for (let page = 0; page < maxPages && !sawShortPage; page += concurrency) {
    const wave = [];
    for (let i = 0; i < concurrency && page + i < maxPages; i++) {
      const offset = (page + i) * pageSize;
      wave.push(
        usFetch(`${GATEWAY}/markets?limit=${pageSize}&offset=${offset}&closed=false`)
          .then(async r => {
            if (!r.ok) return { error: `gateway ${r.status}`, rows: [] };
            const data = await r.json();
            return { rows: data.markets || [] };
          })
          .catch(err => ({ error: `fetch: ${err.message}`, rows: [] }))
      );
    }

    const results = await Promise.all(wave);
    let stop = false;
    for (const r of results) {
      if (r.error) { errors.push(r.error); stop = true; continue; }
      pagesRead++;
      out.push(...r.rows);
      if (r.rows.length < pageSize) { sawShortPage = true; stop = true; }
    }
    if (stop) break;
  }

  // The gateway pages by OFFSET over a set that can include duplicates
  // across pages; dedupe on id rather than trusting the paging.
  // `duplicatesDropped` is reported because offset paging over an
  // order the server does not promise can also SKIP rows, and a
  // duplicate count climbing off zero is the visible half of that.
  const markets = [...new Map(out.map(m => [String(m.id), m])).values()];

  const truncated = !sawShortPage
    ? `polymarket.us: read ${pagesRead} pages x ${pageSize} and never reached the end of the catalogue — the fetch is TRUNCATED at ${markets.length} markets${errors.length ? ` (${errors[0]})` : ` (page cap ${maxPages})`}`
    : null;
  if (truncated) errors.push(truncated);

  return {
    markets,
    errors,
    truncated,
    pagesRead,
    duplicatesDropped: out.length - markets.length,
  };
}

// market slug -> parent EVENT slug.
//
// A .us market carries no reference to its event: no eventSlug, no
// eventId, no ticker. The web route needs the event
// (/event/us-saa-q3-2026-10-29?marketSlug=gdpc-us-saa-q3-2026-10-29-gt2pt0),
// so without this every non-sports .us link is a 404.
//
// It cannot be derived from the market slug. The prefix is a per-family
// code of varying length (gdpc, cpc, enwc, nphc, ushsscc, pnwpc, rdc,
// vtc...) and the suffix is the outcome, and the event slug is not
// simply the middle: "cpc-btc-100k-10-31-2026" belongs to the event
// "btc-100k", which drops the date entirely.
//
// /v1/events?closed=false carries each event WITH its markets, so one
// paged pass builds the whole map. This is a lookup only — the market
// rows still come from /v1/markets, so a gap here costs a link, never a
// market.
// Page size 500, measured: the catalogue is 3,119 open events, which is
// seven requests and ~16s rather than thirty-one and ~23s. maxPages
// leaves an order of magnitude of headroom, because a short page is the
// only termination signal and silently truncating this map costs links
// with nothing to say so.
export async function fetchUsEventSlugs({ maxPages = 40, pageSize = 500 } = {}) {
  const map = new Map();
  for (let page = 0; page < maxPages; page++) {
    let events;
    try {
      const r = await usFetch(`${GATEWAY}/events?closed=false&limit=${pageSize}&offset=${page * pageSize}`);
      if (!r.ok) break;
      const data = await r.json();
      events = data.events || data.data || [];
    } catch { break; }
    if (!events.length) break;
    for (const e of events) {
      if (!e || !e.slug) continue;
      for (const m of e.markets || []) if (m && m.slug) map.set(String(m.slug), String(e.slug));
    }
    if (events.length < pageSize) break;
  }
  return map;
}

// Which of our categories a US market belongs to. Its own `category` is
// close but not identical to v1's sport_tag vocabulary.
export function sportTagFor(market) {
  const c = String(market.category || "").toLowerCase();
  if (c === "crypto") return "crypto";
  if (c === "politics" || c === "geopolitics") return "politics";
  if (c === "macro" || c === "finance") return "econ";
  if (c !== "sports") return null;

  const slug = String(market.slug || "");
  if (/-mlb-/.test(slug)) return "mlb";
  if (/-nba-/.test(slug)) return "nba";
  if (/-nhl-/.test(slug)) return "nhl";
  if (/-nfl-/.test(slug)) return "nfl";
  if (/-(mls|epl|ucl|soccer)-/.test(slug)) return "soccer";
  return null;
}


// ── Games ──────────────────────────────────────────────────────
// Game slugs are `aec-<league>-<away>-<home>-<yyyy-mm-dd>`, and the team
// codes are the same ones polymarket.com uses in its own slugs — so a
// .us slug can be rebuilt from a .com slug (or from a Kalshi game key)
// without a second alias table:
//
//   .com   mlb-mil-nym-2026-08-27
//   .us    aec-mlb-mil-nym-2026-08-27
//
// The order matters and matches .com's, which is also the order of
// `outcomes`, so the existing outcome-index logic carries over.
//
// US appears to list games only a couple of days out: Aug 26 and Aug 27
// fixtures resolved, Aug 28 did not. A 404 here means "not listed yet",
// not "wrong slug", and must not be treated as an error.
// polymarket.us names college football "cfb" where our sport tag says
// "ncaaf". Getting this wrong builds aec-ncaaf-… slugs, every one of
// which 404s, and the league reads as "not listed on .us" — which is
// exactly what it did read as.
const US_LEAGUE = { ncaaf: "cfb" };
export function usLeagueFor(sportTag) {
  return US_LEAGUE[sportTag] || sportTag;
}

// The two teams a .us game slug names, in slug order — which is the
// order its prices come in. Digits are allowed because CFB codes carry
// them ("lcdbfc25"), and a version may follow the date ("-v2").
export function usSlugCodes(slug) {
  const m = String(slug || "").match(/^aec-[a-z0-9]+-([a-z0-9]+)-([a-z0-9]+)-\d{4}-\d{2}-\d{2}(?:-v\d+)?$/);
  return m ? [m[1], m[2]] : null;
}

// Each marketSide carries its OWN price and its own team, which is the
// only alignment worth trusting here: on the MLB control the top-level
// arrays disagree outright — outcomes[0] is "Los Angeles Dodgers" while
// outcomePrices[0] is 0.3250, the NATIONALS' price.
//
// Which field holds the school name flips by league. MLB puts the full
// name in `description` ("Washington Nationals") and the mascot in
// `team.safeName` ("Nationals"); CFB does the reverse — `description`
// is "Spartans" and `team.safeName` is "San Jose State". So the caller
// gets both and matches against whichever agrees with Kalshi.
export function usSidesByCode(market) {
  const out = {};
  for (const side of market?.marketSides || []) {
    const team = side.team || {};
    const abbr = String(team.abbreviation || "").toLowerCase();
    if (!abbr) continue;
    out[abbr] = {
      price: side.price != null ? Number(side.price) : null,
      names: [team.safeName, side.description, team.name, team.alias]
        .filter(n => typeof n === "string" && n.trim()),
    };
  }
  return out;
}

export function usGameSlug(league, codes, isoDate) {
  if (!league || !Array.isArray(codes) || codes.length !== 2 || !isoDate) return null;
  return `aec-${league}-${codes[0].toLowerCase()}-${codes[1].toLowerCase()}-${isoDate}`;
}

// Best bid/offer and the all-time shares traded, with NO size.
//
// `bidDepth`/`askDepth` here COUNT PRICE LEVELS; they are not contracts.
// Measured 2026-12-23 against /book on 52 games: a book with 20 bid levels
// and 56,276 contracts at the best bid reports `bidDepth: 20`. They were
// stored as contract sizes until then, so a deep book read as 20 contracts
// and a one-contract book as 12. They are not returned, so nothing can
// read them as sizes again. For price AND size use fetchUsBook + usTouch.
export async function fetchUsBbo(slug) {
  try {
    const r = await usFetch(`${GATEWAY}/markets/${encodeURIComponent(slug)}/bbo`);
    if (r.status === 404) return { notListed: true };
    if (!r.ok) return { error: `bbo ${r.status}` };

    const d = (await r.json()).marketData || {};
    const px = v => (v && v.value != null && isFinite(Number(v.value)) ? Number(v.value) : null);
    return {
      bid: px(d.bestBid),
      ask: px(d.bestAsk),
      lastTrade: px(d.lastTradePx),
    };
  } catch (err) {
    return { error: err.message };
  }
}

// THE FULL LADDER, which this venue does publish.
//
// This file, and CLAUDE.md, claimed for a long time that polymarket.us
// exposed only the touch and no order book at all — so every US leg was skipped by the depth walk as `noPolyBook`,
// on the venue the site's default filter actually shows. Probed
// 2026-09-18 against a live MLB market: `/book` answers 200 with 21 bid
// levels and 23 offer levels, sizes included.
//
// The claim was never tested; it was inherited. Same lesson as the .us
// listing sweep and the truncated Kalshi econ fetch, for the third
// time: before concluding a venue does not publish something, ask it.
//
// THE ASK SIDE IS CALLED `offers`, not `asks`. Reading `asks` returns
// undefined, which `sortOffers` turns into an empty ladder — a book
// that is present and looks absent, which is very likely how this was
// written off in the first place.
export async function fetchUsBook(slug) {
  try {
    const r = await usFetch(`${GATEWAY}/markets/${encodeURIComponent(slug)}/book`);
    if (r.status === 404) return { notListed: true };
    if (!r.ok) return { error: `book ${r.status}` };

    const d = (await r.json()).marketData || {};
    // Levels arrive as { px: { value, currency }, qty } with both as
    // decimal STRINGS. Number() them here so no caller has to know.
    const levels = rows => (Array.isArray(rows) ? rows : [])
      .map(l => ({ price: Number(l?.px?.value), size: Number(l?.qty) }))
      .filter(l => isFinite(l.price) && isFinite(l.size) && l.size > 0);

    return { bids: levels(d.bids), asks: levels(d.offers), state: d.state || null };
  } catch (err) {
    return { error: err.message };
  }
}

// The best price on each side and the contracts AT that price, from a
// fetchUsBook() result. The venue sends best first; the best is still
// looked for, because a wrong level here is a wrong price on the page.
export function usTouch(book) {
  const best = (rows, better) => (rows || [])
    .reduce((a, l) => (a == null || better(l.price, a.price) ? l : a), null);
  const bid = best(book?.bids, (x, y) => x > y);
  const ask = best(book?.asks, (x, y) => x < y);
  return {
    bid: bid?.price ?? null, ask: ask?.price ?? null,
    bidSize: bid?.size ?? null, askSize: ask?.size ?? null,
  };
}

// An old game name keeps answering 200 on /bbo and /book after the venue
// re-lists the game as "-v2": this state, and an empty book.
export const usBookExpired = book => book?.state === "MARKET_STATE_EXPIRED";

// Polymarket US prices its own taker fee off `feeCoefficient` on the
// market, which is NOT the same as polymarket.com's feeSchedule.rate of
// 0.05. It is 0.11 since 2026-12-23: the rate for app and website traders
// under $10,000 over 30 days, falling to 0.0695 at $250,000. Orders through
// the API still pay 0.0695 (docs.polymarket.us/fees), which is why the
// research code keeps that figure. Read it per market.
export function usFeeSchedule(market) {
  const rate = Number(market.feeCoefficient);
  return isFinite(rate) && rate > 0 ? { rate, exponent: 1, takerOnly: true } : null;
}


// One game's tradable state on Polymarket US: metadata for the outcome
// order, plus the book for prices and sizes. Two calls because /book
// carries the book but not the outcomes, and /markets?slug= carries the
// outcomes but only last-trade prices.
//
// THE PLAIN NAME, THEN "-v2". The venue re-lists a game under a new name
// and drops the old one from /markets (see listingVersion). A "-v2" that
// is waiting to open reads `closed: true`, so it comes back null here and
// the next discovery run asks again.
//
// Returns null when the game is not listed (US publishes only a couple
// of days ahead), which is a normal state and not an error.
export async function fetchUsGameMarket(league, codes, isoDate, opts = {}) {
  const base = usGameSlug(league, codes, isoDate);
  if (!base) return null;

  let market = null, slug = null;
  for (const s of [base, `${base}-v2`]) {
    try {
      const r = await usFetch(`${GATEWAY}/markets?slug=${encodeURIComponent(s)}`);
      if (!r.ok) return null;
      const m = ((await r.json()).markets || [])[0];
      if (m && !m.closed) { market = m; slug = s; break; }
    } catch { return null; }
  }
  if (!market) return null;

  const book = await fetchUsBook(slug);
  if (!book || book.notListed || book.error || usBookExpired(book)) return null;
  const touch = usTouch(book);

  let outcomes = null;
  try { outcomes = JSON.parse(market.outcomes); } catch { /* leave null */ }

  // Names and prices in slug order, for the leagues that need them.
  let sides = null;
  if (opts.nameKeyed) {
    const codesInSlug = usSlugCodes(slug);
    const byCode = usSidesByCode(market);
    if (codesInSlug && codesInSlug.every(c => byCode[c])) {
      sides = {
        // The SCHOOL name, which is what Kalshi uses: "Texas", not
        // "Longhorns". .com's row for the same game names the schools
        // (opts.comNames), so the name that agrees with it wins. Taking
        // the longest is only the fallback: it chose the mascot on 18 of
        // 29 open bowl games (2026-12-23) and none of those could join.
        names: codesInSlug.map(c => {
          const school = new Set((opts.comNames || []).map(teamNameKey));
          return byCode[c].names.find(n => school.has(teamNameKey(n)))
            || byCode[c].names.slice().sort((a, b) => b.length - a.length)[0];
        }),
        prices: codesInSlug.map(c =>
          byCode[c].price == null ? null : String(byCode[c].price)),
      };
      // A side with no price is not a quote we can align, so drop the
      // whole rebuild rather than publish a half-aligned pair.
      if (sides.prices.some(p => p == null)) sides = null;
    }
  }

  return {
    id: slug,                      // the slug IS the venue's market id here
    platform: POLY_US_PLATFORM,
    title: synthesizeTitle(market),
    slug,
    sport_tag: sportTagFor(market),
    // The book is quoted on outcome 0, exactly as polymarket.com does,
    // so the existing complement and outcome-index logic applies
    // unchanged.
    bid: touch.bid,
    ask: touch.ask,
    bid_size: touch.bidSize,
    ask_size: touch.askSize,
    yes_price: touch.ask,
    no_price: touch.ask == null ? null : Math.round((1 - touch.ask) * 10000) / 10000,
    // On a NAME-KEYED league the outcome cannot be resolved by code —
    // that is the whole reason those leagues exist — so both arrays are
    // rebuilt from marketSides in SLUG ORDER, where each side carries
    // its own price and its own team. The top-level arrays are not
    // merely differently ordered, they are misaligned: on the MLB
    // control outcomes[0] is the Dodgers while outcomePrices[0] is the
    // Nationals' price.
    //
    // Scoped to name-keyed leagues on purpose. MLB and NFL resolve
    // through the code path today and work; rewriting their arrays here
    // would be changing a load-bearing thing to fix a different one.
    ...(sides
      ? { outcomes: JSON.stringify(sides.names), outcome_prices: JSON.stringify(sides.prices) }
      : { outcomes: outcomes ? JSON.stringify(outcomes) : null,
          outcome_prices: market.outcomePrices || null }),
    fee_schedule: usFeeSchedule(market),
    side_label: null,
    event_ticker: null,
    close_time: market.endDate || null,
    // NULL, not 0. The gateway publishes no volume field on a market at
    // all - not an empty one, absent entirely - so 0 is a number we made
    // up. It read as "nobody has traded this", which is a claim about
    // the market rather than about our data, and the card then said so
    // in words.
    volume: null,
    updated_at: Math.floor(Date.now() / 1000),
  };
}


// A list-sourced US market (crypto, macro, finance, politics) in v1's
// row shape.
//
// Unlike games these ARE returned by /v1/markets, so they arrive in
// bulk with prices but no book — /bbo is a per-market call and there are
// hundreds. The book is left null here and filled by /api/refresh, which
// is already scoped to markets that appear in `pairs`, so only the
// handful that actually matched cost a request.
export function toMarketRow(market, eventSlug = null) {
  const tag = sportTagFor(market);
  if (!tag) return null; // culture, technology: nothing on Kalshi to pair

  const { yes, no } = sidePrices(market);
  return {
    id: String(market.slug || market.id),
    platform: POLY_US_PLATFORM,
    // Strike restored from the slug — see synthesizeTitle. Without it a
    // whole templated family shares one title and the scalar gates
    // cannot tell its members apart.
    title: synthesizeTitle(market),
    slug: market.slug || null,
    sport_tag: tag,
    yes_price: yes,
    no_price: no,
    bid: null,
    ask: null,
    fee_schedule: usFeeSchedule(market),
    outcomes: market.outcomes || null,
    outcome_prices: market.outcomePrices || null,
    // The market's own side label, and the thing that distinguishes it
    // from its siblings. Stored rather than discarded so the title is
    // not the only place it exists.
    side_label: String(market.titleShort || "").replace(/\s+/g, " ").trim() || null,
    // The gateway calls it `description`, Kalshi calls it
    // rules_primary; one venue-neutral column so the card can put the
    // two resolution texts side by side and let the reader judge
    // whether the pair is really one claim.
    resolution: market.description || null,
    // The parent EVENT slug, which is the only thing that makes a
    // working web link — see fetchUsEventSlugs. Named event_ticker
    // because that column already exists and holds exactly this for
    // Kalshi.
    event_ticker: eventSlug || null,
    close_time: market.endDate || null,
    // NULL, not 0. The gateway publishes no volume field on a market at
    // all - not an empty one, absent entirely - so 0 is a number we made
    // up. It read as "nobody has traded this", which is a claim about
    // the market rather than about our data, and the card then said so
    // in words.
    volume: null,
    updated_at: Math.floor(Date.now() / 1000),
  };
}
