// The movers lists (lib/movers.js). Each case is a way the first cut got
// a row wrong against the live venues, 2026-11-26.
import {
  mid, kalshiRow, comRow, comNames, usRow, rankVenue, appendHistory, fromHistory, usVisitPlan,
  indexPairs, counterpartIds, orientCounterpart, storedRow, shapeMovers, kalshiCategory, comCategory, usCategory,
  kalshiMarketUrl, DAY_MS, HISTORY_STEP, snapshotOf, dayAgoSnapshot,
} from "../lib/movers.js";

let bad = 0;
const ok = (c, w) => { if (c) console.log(`  ok  ${w}`); else { bad++; console.error(`FAIL ${w}`); } };
const near = (a, b) => a != null && Math.abs(a - b) < 1e-9;

const NOW = Date.parse("2026-11-26T12:00:00Z");
const old = new Date(NOW - 3 * DAY_MS).toISOString();
const later = new Date(NOW + 30 * DAY_MS).toISOString();

console.log("mid");
ok(near(mid("0.40", "0.44"), 0.42), "two-sided book is its midpoint");
ok(mid("0", "1") === null, "an untraded 0/1 book is not a price");
ok(mid("0.5", "0.4") === null, "a crossed book is not a price");

console.log("kalshiRow");
const ev = { event_ticker: "KXPVSNP", title: "When will P vs NP be resolved?", category: "Science and Technology", markets: [{}, {}] };
const km = {
  ticker: "KXPVSNP-28", event_ticker: "KXPVSNP", status: "active", open_time: old, close_time: later,
  yes_bid_dollars: "0.70", yes_ask_dollars: "0.72", previous_yes_bid_dollars: "0.45", previous_yes_ask_dollars: "0.47",
  previous_price_dollars: "0.46", last_price_dollars: "0.71", volume_24h_fp: "5000", yes_sub_title: "Before 2028",
};
const kr = kalshiRow(km, ev, NOW);
ok(near(kr.price, 0.71) && near(kr.prev, 0.46), "day-ago price is the day-ago MIDPOINT");
ok(near(kr.volume_usd, 5000 * (0.71 + 0.46) / 2), "contracts x average price");
ok(kr.outcome === "Before 2028" && kr.category === "culture", "outcome named on a multi-market event; category mapped");
// The first cut ranked "0 -> 99" rows that were markets SETTLING: no
// trade a day ago reads as previous_price 0.
const settling = kalshiRow({ ...km, previous_yes_bid_dollars: "0", previous_yes_ask_dollars: "1", previous_price_dollars: "0" }, ev, NOW);
ok(settling.prev === null, "no two-sided book a day ago -> no day-ago price, not 0");
ok(kalshiRow({ ...km, open_time: new Date(NOW - 3600e3).toISOString() }, ev, NOW).prev === null, "listed under a day ago -> no day-ago price");
ok(kalshiRow({ ...km, ticker: "KXMVESPORTS-1" }, ev, NOW) === null, "parlay tickers skipped");
ok(kalshiRow({ ...km, status: "finalized" }, ev, NOW) === null, "closed markets skipped");
// One market in the event: the label shows when it says more than the title.
const one = (title, yes_sub_title) => kalshiRow({ ...km, yes_sub_title }, { ...ev, title, markets: [{}] }, NOW).outcome;
ok(one("S&P 500 Daily Up/Down", "Above 7378.44") === "Above 7378.44" && one("Will Trump be impeached during his term?", "Before Jan 20, 2029") === "Before Jan 20, 2029", "a level or a date the title leaves out is shown");
ok(one("BTC 15 min · $49,688.09 target", "Target Price: $49,688.09") === null && one("US personal saving rate below 2% in 2026?", "Below 2.0%") === null && one("Recession in 2027?", "Yes") === null, "one it already states is not repeated");

console.log("comRow");
const cev = { slug: "nba-phx-hou-2026-11-27", title: "Suns vs. Rockets", tags: [{ label: "Sports" }, { label: "Basketball" }], markets: [] };
const cm = { id: "1", lastTradePrice: 0.6, oneDayPriceChange: 0.1, volume24hr: 20000, createdAt: old, endDate: later, outcomes: '["Suns","Rockets"]', active: true, closed: false };
cev.markets = [cm];
const cr = comRow(cm, cev, NOW);
ok(near(cr.prev, 0.5) && cr.outcome === "Suns", "prev = price - oneDayPriceChange; moneyline names its first outcome");
ok(cr.url === null, "polymarket.com is never linked");
ok(comRow({ ...cm, closed: true }, cev, NOW) === null, "closed market inside an open event skipped");

// Whose price is it? Every case is a live market of 2026-12-24.
console.log("comNames");
const names = (title, question, groupItemTitle, first) => { const n = comNames({ question, groupItemTitle, outcomes: JSON.stringify([first, "x"]) }, title && { title }); return `${n.title} | ${n.outcome}`; };
const is = (got, want, why) => ok(got === want, got === want ? why : `${why}\n     got  ${got}\n     want ${want}`);
is(names("Boxing: Jake Paul vs. Cédric Doumbé", "Boxing: Jake Paul vs. Cédric Doumbé", null, "Paul"), "Boxing: Jake Paul vs. Cédric Doumbé | Paul", "a question that is the title again is no label: the priced side is named");
is(names("Will Variational launch a token by ___ ?", "Will Variational launch a token by December 31, 2026?", "December 31, 2026", "Yes"), "Will Variational launch a token by December 31, 2026? | null", "a blank in the title: the market's own question");
is(names("US military action against Cuba by...?", "US strike on Cuba by December 31?", "December 31", "Yes"), "US strike on Cuba by December 31? | null", "\"by...?\" is a blank too");
is(names("Texans vs. Eagles", "Texans vs. Eagles", null, "Texans"), "Texans vs. Eagles | Texans", "a game names the team the price is for");
is(names("Bengals vs. Colts", "Spread: Bengals (-5.5)", "Spread -5.5", "Bengals"), "Bengals vs. Colts | Bengals -5.5", "a spread's number is the first team's");
is(names("Sharjah FC vs. Al Ain FC - More Markets", "Sharjah FC vs. Al Ain FC: O/U 2.5", "O/U 2.5", "Over"), "Sharjah FC vs. Al Ain FC - More Markets | Over 2.5", "a total is the Over");
is(names("Hornets vs. Magic", "Hornets Team Total: O/U 92.5", "Hornets O/U 92.5", "Over"), "Hornets vs. Magic | Hornets Over 92.5", "a team total keeps its team");
is(names("Spurs vs. Knicks", "Karl-Anthony Towns: Rebounds O/U 3.5", "Karl-Anthony Towns: Rebounds O/U 3.5", "Yes"), "Spurs vs. Knicks | Karl-Anthony Towns: Rebounds Over 3.5", "a prop's Yes is the Over");
is(names("Dota 2: Koma Club vs Cooman Club (BO3)", "Dota 2: Koma Club vs Cooman Club - Game 2 Winner", "Game 2 Winner", "Koma Club"), "Dota 2: Koma Club vs Cooman Club (BO3) | Koma Club, Game 2 Winner", "\"Game 2 Winner\" names no one");
is(names("Who will die in Avengers: Doomsday?", "Will Spider-Man die in Avengers: Doomsday?", "Spider-Man", "Yes"), "Who will die in Avengers: Doomsday? | Spider-Man", "the last open market of an event keeps its label");
is(names("Recession in 2027?", "Recession in 2027?", null, "Yes"), "Recession in 2027? | null", "a plain question needs no label");
is(names(null, "Recession in 2027?", null, "Yes"), "Recession in 2027? | null", "a market fetched without its event");

console.log("usRow");
const ur = usRow({ slug: "cpc-btc-above-yr-12-31-2026-200k", question: "Will Bitcoin be above ___ in 2026?", titleShort: "$200,000", category: "crypto", bestBidQuote: { value: "0.04" }, bestAskQuote: { value: "0.06" }, endDate: later }, "btc-above-2026");
ok(ur.outcome === "$200,000" && near(ur.price, 0.05) && ur.prev === null, "templated family keeps its strike; no history -> no move");
ok(ur.url === "https://polymarket.us/event/btc-above-2026?marketSlug=cpc-btc-above-yr-12-31-2026-200k", ".us link goes through the parent event");
// The list quotes the long side, and only the sides say who that is.
const ug = (question, name) => usRow({ slug: "aec-nfl-hou-phi-2026-12-25", question, titleShort: "", category: "sports", bestBidQuote: { value: "0.72" }, bestAskQuote: { value: "0.74" }, endDate: later,
  marketSides: [{ long: false, team: { name: "Philadelphia Eagles" } }, { long: true, team: { name } }] });
is(ug("Who will win in the upcoming football event Houston Texans vs Philadelphia Eagles?", "Houston Texans").outcome, "Houston Texans", "a .us game names the team the price is for");
is(ug("Liga MX Clausura Champion", "Club Santos Laguna").outcome, "Club Santos Laguna", "so does a season market");
is(ug("Will the Houston Texans win by over 3.5 points?", "Houston Texans").outcome, null, "a question that states its side needs no name");

console.log("categories");
ok(kalshiCategory("Elections") === "politics" && kalshiCategory("Financials") === "economics", "kalshi");
ok(comCategory([{ label: "Crypto" }, { label: "Finance" }]) === "crypto", "com: crypto beats finance");
ok(usCategory("macro") === "economics" && usCategory("culture") === "culture", "us");

console.log("rankVenue");
const base = { venue: "kalshi", category: "politics", closes_at: later };
const rows = [
  { ...base, market_id: "A1", event_id: "A", price: 0.7, prev: 0.4, volume_usd: 5000 },
  { ...base, market_id: "A2", event_id: "A", price: 0.6, prev: 0.5, volume_usd: 90000 },
  { ...base, market_id: "B1", event_id: "B", price: 0.5, prev: 0.49, volume_usd: 9000 },
  { ...base, market_id: "C1", event_id: "C", price: 0.9, prev: 0.2, volume_usd: 500 },
  { ...base, market_id: "D1", event_id: "D", price: 0.9, prev: 0.3, volume_usd: 9000, closes_at: new Date(NOW + 3600e3).toISOString() },
];
const r = rankVenue(rows, NOW);
ok(r.moves.map(x => x.market_id).join() === "A1", "moves: one per event (A1 not A2), under 3pts out (B), under $1k out (C), ends today out (D)");
ok(r.traded.map(x => x.market_id).join() === "A2,B1,D1", "traded: one per event by volume, and a market ending today IS in traded");
const settled = rankVenue([{ ...base, market_id: "S1", event_id: "S", price: 0.985, prev: 0.6, volume_usd: 9e5 }, { ...base, market_id: "S2", event_id: "T", price: 0.995, prev: 0.9, volume_usd: 9e5 }], NOW);
ok(settled.moves.length === 0, "moves: a price at 97c+ is a question answered, not a move");
ok(settled.traded.map(x => x.market_id).join() === "S1", "traded: 99c+ clean-up trading left out");
ok(kalshiRow({ ...km, expected_expiration_time: new Date(NOW + 3 * 3600e3).toISOString() }, ev, NOW).closes_at === new Date(NOW + 3 * 3600e3).toISOString(), "a game ends at its expected expiration, not its close_time");
ok(comRow({ ...cm, gameStartTime: new Date(NOW - 3600e3).toISOString() }, cev, NOW).closes_at === new Date(NOW + 3 * 3600e3).toISOString(), ".com game ends 4h after it starts");

console.log("history");
const t = 1_800_000_000;
let h = [];
h = appendHistory(h, [t - 25 * 3600, 0.40, 1000]);
h = appendHistory(h, [t - 12 * 3600, 0.45, 3000]);
h = appendHistory(h, [t - 12 * 3600 + 60, 0.46, 3100]);
ok(h.length === 2 && h[1][2] === 3100, "entries closer than a step replace the last one");
h = appendHistory(h, [t, 0.55, 6000]);
const f = fromHistory(h, t);
ok(near(f.prev, 0.40), "day-ago entry is the one nearest 24h ago");
ok(near(f.volumeShares, 5000 * 24 / 25), "volume scaled from the actual 25h span to a day");
ok(fromHistory([[t - 10 * 3600, 0.4, 1], [t, 0.5, 2]], t).prev === null, "no entry 18-30h old -> no day figure");
ok(appendHistory([[t - 40 * 3600, 0.1, 1]], [t, 0.2, 2]).length === 1, "entries past the keep window drop");
ok(HISTORY_STEP < 3600, "a step is shorter than an hour");

console.log("snapshots");
ok(JSON.stringify(snapshotOf([{ market_id: "a", price: 0.12345 }, { market_id: "b", price: null }])) === '{"a":0.123}', "snapshot: rounded prices, no nulls");
const snaps = [20, 23, 26, 33].map(h => ({ at: new Date(NOW - h * 3600e3).toISOString() }));
ok(dayAgoSnapshot(snaps, NOW).at === snaps[1].at, "day-ago snapshot is the one nearest 24h");
ok(dayAgoSnapshot([{ at: new Date(NOW - 5 * 3600e3).toISOString() }], NOW) === null, "none in 18-30h -> none");

console.log("usVisitPlan");
const pool = new Set(["a", "b", "c", "d", "e", "p"]);
const p0 = usVisitPlan(pool, { priority: ["p", "zz"], budget: 3, runIndex: 0 });
const p1 = usVisitPlan(pool, { priority: ["p"], budget: 3, runIndex: 1 });
ok(p0.includes("p") && !p0.includes("zz") && p0.length === 3, "priority first, and only if in the pool");
ok(p0.filter(x => x !== "p").join() !== p1.filter(x => x !== "p").join(), "the rest rotates run to run");

console.log("pairs");
const pairs = indexPairs([{ kalshi_id: "K1", polymarket_id: "123" }, { kalshi_id: "K1", polymarket_id: "aec-nfl-a-b-2026-11-27" }]);
ok(counterpartIds("kalshi", "K1", pairs).map(c => c.venue).sort().join() === "polymarket,polymarket_us", "kalshi -> both poly venues");
ok(counterpartIds("polymarket", "123", pairs).map(c => `${c.venue}:${c.id}`).join() === "kalshi:K1,polymarket_us:aec-nfl-a-b-2026-11-27", "poly -> kalshi and the other poly");

console.log("shapeMovers");
const at = new Date(NOW - 300e3).toISOString();
const s1 = storedRow({ ...rows[0], title: "A", url: "u" }, "moves", [{ venue: "polymarket_us", market_id: "us-a", price: 0.66, prev: 0.5, url: "v" }], at);
const s2 = storedRow({ venue: "polymarket_us", market_id: "us-a", event_id: "x", category: "politics", title: "A on US", price: 0.66, prev: 0.5, volume_usd: 2000 }, "moves", [], at);
ok(s1.also[0].market_id === "us-a", "stored counterpart keeps its id");
const shaped = shapeMovers([s1, s2], NOW);
ok(shaped.moves.all.length === 1 && shaped.moves.all[0].venue === "kalshi", "a claim moving on two venues is one row, the bigger move leading");
ok(near(shaped.moves.all[0].also[0].change, 0.16), "the other venue's move rides along");
ok(shaped.venues.kalshi.ageSeconds === 300, "age per venue");
// The US view: polymarket.com rows and .com counterparts are left out.
const s3 = storedRow({ venue: "polymarket", market_id: "123", event_id: "g", category: "culture", title: "Global only", price: 0.94, prev: 0.04, volume_usd: 8000 }, "moves", [], at);
const s4 = storedRow({ ...rows[0], market_id: "KX-B", event_id: "b", title: "B", url: "u", price: 0.45, prev: 0.3 }, "moves",
  [{ venue: "polymarket", market_id: "456", price: 0.4, prev: 0.3, url: "w" }, { venue: "polymarket_us", market_id: "us-b", price: 0.41, prev: 0.3, url: "x" }], at);
const both = shapeMovers([s1, s2, s3, s4], NOW);
ok(both.moves.all.some(r => r.venue === "polymarket"), "all venues keeps polymarket.com");
ok(!both.us.moves.all.some(r => r.venue === "polymarket"), "US view drops polymarket.com rows");
ok(both.us.moves.all.every(r => r.also.every(a => a.venue !== "polymarket")), "US view drops polymarket.com from also");
ok(both.us.moves.all.find(r => r.title === "B")?.also.length === 1, "US view keeps a Polymarket US twin in also");
ok(!both.us.moves.culture.length && both.moves.culture.length === 1, "a category only .com fills is empty in the US view");

console.log("links");
ok(kalshiMarketUrl("KXFED-26DEC-T4.00", "KXFED-26DEC", "fed-funds-rate") === "https://kalshi.com/markets/kxfed/fed-funds-rate/kxfed-26dec", "three-segment Kalshi url");
ok(kalshiMarketUrl("KXFED-26DEC-T4.00", "KXFED-26DEC", null) === null, "no slug -> no constructed url");

console.log("a game's counterpart is turned to the lead's team (2026-12-20)");
{
  // The live case: Kalshi's Green Bay side at 89%; the .us list quotes the
  // long side, Miami, at ~12%; .com's first outcome is Miami too.
  const gb = { venue: "kalshi", market_id: "KXNFLGAME-26DEC20MIAGB-GB", price: 0.89, prev: 0.85 };
  const mia = { venue: "kalshi", market_id: "KXNFLGAME-26DEC20MIAGB-MIA", price: 0.11, prev: 0.15 };
  const us = { venue: "polymarket_us", market_id: "aec-nfl-mia-gb-2026-12-20", event_id: "aec-nfl-mia-gb-2026-12-20", price: 0.12, prev: 0.14 };
  const com = { venue: "polymarket", market_id: "123", event_id: "nfl-mia-gb-2026-12-20", price: 0.115, prev: null };
  const a = orientCounterpart(gb, us);
  ok(near(a.price, 0.88) && near(a.prev, 0.86), "Kalshi Green Bay lead: the .us Miami price becomes Green Bay's (88%, not 12%)");
  ok(near(orientCounterpart(gb, com).price, 0.885) && orientCounterpart(gb, com).prev === null, ".com is turned the same way, and a missing day-ago price stays missing");
  ok(orientCounterpart(mia, us) === us, "Kalshi Miami lead: the .us price is already Miami's, left as it is");
  ok(near(orientCounterpart(us, gb).price, 0.11), ".us Miami lead with Kalshi's Green Bay market as the twin: Kalshi is turned to Miami");
  ok(orientCounterpart(us, com) === com, "two Polymarket venues quote the same first team: left as they are");
  const cfb = { venue: "kalshi", market_id: "KXNCAAFGAME-26DEC20ABCXYZ-ABC", price: 0.6 };
  ok(orientCounterpart(cfb, { venue: "polymarket_us", market_id: "aec-cfb-lcdbfc25-nwst-2026-12-20", price: 0.4 }) === null, "a game that cannot be oriented is left off, never shown as the other team's price");
  const fed = { venue: "kalshi", market_id: "KXFED-26DEC-T4.00", price: 0.3 };
  const fedUs = { venue: "polymarket_us", market_id: "fed-dec", price: 0.32 };
  ok(orientCounterpart(fed, fedUs) === fedUs, "not a game: returned as it is");
  const view = shapeMovers([{ venue: "kalshi", market_id: gb.market_id, list: "traded", title: "Miami vs Green Bay", category: "sports", price: 0.89, prev: null, volume_usd: 50000, updated_at: new Date(NOW).toISOString(),
    also: [{ venue: "polymarket_us", market_id: us.market_id, price: 0.12, prev: null }, { venue: "polymarket", market_id: "123", price: 0.885, prev: null }] }], NOW);
  const row = view.traded.all[0];
  ok(row.also.length === 1 && row.also[0].venue === "polymarket", "the view drops a twin over 15 points away (a row stored before the fix) and keeps the real one");
}

if (bad) { console.error(`\n${bad} failed`); process.exit(1); }
console.log("\nall passed");
