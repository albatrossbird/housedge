// Polymarket US re-listed its game winners as "<slug>-v2" and its /bbo
// "depth" counts price levels, not contracts (both found 2026-12-23).
//
// Driven through the real functions against a fake gateway whose replies
// are copied from the live ones: an expired old name is absent from
// /markets but still answers 200 on /bbo and /book with an empty book.
process.env.SUPABASE_URL ||= "http://localhost:1";
process.env.SUPABASE_ANON_KEY ||= "x";
import assert from "node:assert/strict";

const calls = [];
let world = {};
globalThis.fetch = async url => {
  const u = new URL(String(url));
  calls.push(u.pathname + u.search);
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const q = u.searchParams.get("slug");
  if (q) return reply(200, { markets: world[q]?.market ? [world[q].market] : [] });
  const m = u.pathname.match(/\/markets\/([^/]+)\/(book|bbo)$/);
  const w = m && world[m[1]];
  if (!w) return reply(404, {});
  if (w.fail) return reply(400, {});
  const lv = ([p, s]) => ({ px: { value: String(p), currency: "USD" }, qty: String(s) });
  const bids = (w.bids || []).map(lv), offers = (w.asks || []).map(lv);
  return reply(200, { marketData: m[2] === "book"
    ? { bids, offers, state: w.state || "MARKET_STATE_OPEN" }
    : { bestBid: bids[0]?.px, bestAsk: offers[0]?.px, bidDepth: bids.length, askDepth: offers.length } });
};

const { fetchUsGameMarket, fetchUsBbo, fetchUsBook, usTouch, usSlugCodes } = await import("../lib/polymarketUs.js");
const { usRefreshUpdate } = await import("../lib/refreshPrices.js");
const { matchSportsMarkets, fetchPolymarketUsGames } = await import("../lib/discover.js");
const { polyGameKey, polyGameDate, polyOutcomeIndex, listingVersion } = await import("../lib/sportsKeys.js");
const { sizesForOutcome } = await import("../lib/polymarketClob.js");
const { bestArb } = await import("../lib/fees.js");
const { polymarketUsUrl } = await import("../lib/titles.js");
const { usUrl } = await import("../lib/movers.js");
const { usSlugDate } = await import("../lib/xsport.js");

const OLD = "aec-nba-hou-lal-2026-12-29", NEW = `${OLD}-v2`;
const market = (over = {}) => ({ closed: false, question: "Rockets vs. Lakers", outcomes: '["Rockets","Lakers"]',
  outcomePrices: '["0.31","0.69"]', feeCoefficient: 0.11, category: "sports", marketSides: [], ...over });
// Three bid levels, 56,276 contracts at the best one: "bidDepth" is 3.
const book = { bids: [[0.31, 56276.21], [0.30, 10], [0.29, 10]], asks: [[0.33, 41], [0.34, 900]] };
const expired = { state: "MARKET_STATE_EXPIRED" };
const get = () => fetchUsGameMarket("nba", ["HOU", "LAL"], "2026-12-29");

// ── which name is stored ──
world = { [OLD]: { market: market(), ...book }, [NEW]: { market: market(), ...book } };
assert.equal((await get()).id, OLD, "an open old name is used");
assert.ok(!calls.some(c => c.includes("-v2")), "and -v2 is never asked for");

world = { [OLD]: expired, [NEW]: { market: market(), ...book } };
let row = await get();
assert.equal(row.id, NEW, "old name gone from /markets -> -v2");
assert.equal(row.slug, NEW);
assert.equal(row.fee_schedule.rate, 0.11, "the fee is read off the market");

world = { [OLD]: { market: market({ closed: true }), ...expired }, [NEW]: { market: market(), ...book } };
assert.equal((await get()).id, NEW, "old name listed but closed -> -v2");

world = { [OLD]: expired, [NEW]: { market: market({ closed: true }) } };
assert.equal(await get(), null, "a -v2 waiting to open is not listed yet");
world = {};
assert.equal(await get(), null, "neither name listed");
world = { [NEW]: { market: market(), ...expired } };
assert.equal(await get(), null, "an expired book is not a price");

// ── sizes are contracts, never level counts ──
assert.equal(row.bid, 0.31); assert.equal(row.ask, 0.33);
assert.equal(row.bid_size, 56276.21, "contracts at the best bid, not the 3 levels");
assert.equal(row.ask_size, 41, "contracts at the best offer, not the 2 levels");

world = { [NEW]: { market: market(), ...book } };
const bbo = await fetchUsBbo(NEW);
assert.ok(!("bidDepth" in bbo) && !("askDepth" in bbo), "/bbo's level counts are not handed out as depth");
let u = usRefreshUpdate(NEW, await fetchUsBook(NEW));
assert.deepEqual([u.bid, u.ask, u.bid_size, u.ask_size, u.yes_price, u.no_price], [0.31, 0.33, 56276.21, 41, 0.33, 0.67]);
assert.ok(!("outcome_prices" in u), "a live market keeps its outcome prices");

assert.deepEqual(usTouch({ bids: [{ price: 0.2, size: 5 }, { price: 0.3, size: 7 }], asks: [{ price: 0.5, size: 1 }, { price: 0.4, size: 2 }] }),
  { bid: 0.3, ask: 0.4, bidSize: 7, askSize: 2 }, "the best level, whatever the order");
assert.deepEqual(usTouch({ bids: [], asks: [] }), { bid: null, ask: null, bidSize: null, askSize: null });

// A failed read: sizes unknown, price and its age untouched.
world = { [NEW]: { fail: true } };
assert.deepEqual(usRefreshUpdate(NEW, await fetchUsBook(NEW)), { id: NEW, bid_size: null, ask_size: null });
assert.equal(usRefreshUpdate(NEW, { notListed: true }), null);

// An expired name has no price, and no last price to fall back to.
world = { [OLD]: expired };
u = usRefreshUpdate(OLD, await fetchUsBook(OLD));
assert.equal(u.bid, null); assert.equal(u.yes_price, null);
assert.deepEqual(JSON.parse(u.outcome_prices), [null, null]);

// ── the second team's side takes the other queue ──
const touch = { bidSize: 56276.21, askSize: 41 };
const size = (idx, noAsk, yesAsk) => bestArb({ yesAsk: 0.30, noAsk: 0.99, yesAskSize: 1e6, yesBidSize: 1e6, feeMultiplier: 1 },
  { yesAsk, noAsk, ...sizesForOutcome(touch, idx), feeSchedule: null }).maxContracts;
// Kalshi YES on the first team, so .us NO on it: sells into the 56,276 bid.
assert.equal(size(0, 0.69, 0.33), 56276.21);
// Kalshi YES on the second team, so .us buys the FIRST team: the 41 offer.
assert.equal(size(1, 0.33, 0.69), 41);

// ── the join takes the listing that trades, whatever the row order ──
const kal = [{ id: "KXNBAGAME-26DEC29HOULAL-HOU", title: "Houston wins", side_label: "Houston" }];
const day = new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10);
const MON = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"][Number(day.slice(5, 7)) - 1];
kal[0].id = `KXNBAGAME-${day.slice(2, 4)}${MON}${day.slice(8)}HOULAL-HOU`;
const us = v => ({ id: `aec-nba-hou-lal-${day}${v}`, slug: `aec-nba-hou-lal-${day}${v}`, platform: "polymarket_us", sport_tag: "nba", title: "Rockets vs. Lakers" });
for (const rows of [[us(""), us("-v2")], [us("-v2"), us("")]]) {
  const { newPairs } = matchSportsMarkets(kal, rows, "nba");
  assert.deepEqual(newPairs.map(p => p.polymarket_id), [`aec-nba-hou-lal-${day}-v2`]);
}
assert.equal(matchSportsMarkets(kal, [us("")], "nba").newPairs.length, 1, "an old name on its own still pairs");
// The version never outranks the market type.
assert.equal(matchSportsMarkets(kal, [us(""), { ...us("-v2"), title: "Rockets vs. Lakers: O/U 220.5" }], "nba").newPairs[0].polymarket_id, us("").id);

// ── a prime-time NFL game: .com dates it a day later, .us does not ──
{
  const next = new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);
  const k = t => [{ id: `${t}-${day.slice(2, 4)}${MON}${day.slice(8)}JACDAL-DAL`, side_label: "Dallas" }];
  const com = lg => [{ slug: `${lg}-jax-dal-${next}`, platform: "polymarket" }];
  const usName = `aec-nfl-jax-dal-${day}-v2`;
  world = { [usName]: { market: market({ question: "Jaguars vs. Cowboys" }), ...book } };
  const got = await fetchPolymarketUsGames(k("KXNFLGAME"), com("nfl"), "nfl");
  assert.deepEqual(got.markets.map(m => m.id), [usName]);
  assert.deepEqual(got.diagnostics, { requested: 1, listed: 1, relisted: 1, notListed: 0 });
  // NBA teams can meet on consecutive days, so it never borrows a day.
  assert.equal((await fetchPolymarketUsGames(k("KXNBAGAME"), com("nba"), "nba")).diagnostics.requested, 0);
}

// ── college football keys on the SCHOOL, not the longest name offered ──
{
  const usName = `aec-cfb-tx-wake-${day}`;
  const side = (abbreviation, safeName, description, price) => ({ price, description, team: { abbreviation, safeName } });
  world = { [usName]: { market: market({ marketSides: [side("tx", "Texas", "Longhorns", "0.61"), side("wake", "Wake Forest", "Demon Deacons", "0.395")] }), ...book } };
  const ev = `KXNCAAFGAME-${day.slice(2, 4)}${MON}${day.slice(8)}TEXWAKE`;
  const kc = [{ id: `${ev}-TEX`, side_label: "Texas", title: "Texas wins" }, { id: `${ev}-WAKE`, side_label: "Wake Forest", title: "Wake Forest wins" }];
  const com = [{ slug: `cfb-tx-wake-${day}`, platform: "polymarket", outcomes: '["Texas","Wake Forest"]' }];
  const { markets } = await fetchPolymarketUsGames(kc, com, "ncaaf");
  assert.deepEqual(JSON.parse(markets[0].outcomes), ["Texas", "Wake Forest"]);
  assert.deepEqual(JSON.parse(markets[0].outcome_prices), ["0.61", "0.395"], "prices stay with their team");
  assert.equal(matchSportsMarkets(kc, markets, "ncaaf").newPairs.length, 1, "and the game joins");
}

// ── reading the name ──
assert.equal(listingVersion(OLD), 1); assert.equal(listingVersion(NEW), 2); assert.equal(listingVersion(null), 1);
assert.deepEqual(usSlugCodes(NEW), ["hou", "lal"]);
assert.deepEqual(usSlugCodes("aec-cfb-lcdbfc25-nwst-2026-08-27-v2"), ["lcdbfc25", "nwst"]);
assert.equal(polyGameDate(NEW), "2026-12-29");
assert.equal(polyGameKey(NEW).key, polyGameKey(OLD).key);
assert.equal(polyOutcomeIndex("KXNBAGAME-26DEC29HOULAL-LAL", NEW), 1);
assert.equal(usSlugDate(NEW), "2026-12-29", "the live sports recorder holds it too");

// ── links: plain name in the path, full name in marketSlug ──
const want = "https://polymarket.us/sports/nba/nba-hou-lal-2026-12-29?marketSlug=aec-nba-hou-lal-2026-12-29-v2";
assert.equal(polymarketUsUrl(NEW), want);
assert.equal(usUrl(NEW), want);
assert.equal(polymarketUsUrl(OLD), want.replace("-v2", ""));

console.log("us-relist: ok");
