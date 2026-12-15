// lib/sportsBoard.js sanitizePromos: what of the scanner's promo.json a reader may see (board v46).
// Pass the board artifact's HTML as an argument to also run its inlined snapshot through the whitelist.
import { readFileSync } from "node:fs";
import { limitBoard } from "../lib/entitlements.js";
import { sanitizePromos, PROMO_FIELDS, PROMO_PRICE_FIELDS, PROMO_HEDGE_FIELDS, MAX_PROMO_BYTES, isSuspectArb, isSmallArb } from "../lib/sportsBoard.js";

let failed = 0;
const ok = (c, w, extra = "") => { if (c) console.log(`  ok  ${w}`); else { failed++; console.error(`FAIL ${w} ${extra}`); } };

const promo = { sport: "americanfootball_nfl", event: "e1", game: "IND @ PHI", home: "PHI", away: "IND", commence: "2026-12-13T18:00:00Z",
  market: "player_receptions", family: "prop", subject: "a gould", who: "A Gould", point: 2.5, propLimit: 200, side: "Under",
  label: "A Gould Under 2.5", hside: "Over", hlabel: "A Gould Over 2.5", source: "owls", raw: { x: 1 },
  p: [{ venue: "fanduel", am: -114, dec: 1.877, link: "https://sportsbook.fanduel.com/x", ageS: 24, key: "k" }],
  h: [{ venue: "novig", am: 105, dec: 2.05, decNet: 2.05, limit: 40, link: "javascript:alert(1)", ageS: 3 },
      ...Array.from({ length: 6 }, (_, i) => ({ venue: "kalshi", am: 100 + i, dec: 2, decNet: 1.98, limit: 10, link: "https://kalshi.com", ageS: 1 }))] };
const offer = { id: "dk-1", book: "draftkings", type: "profit_boost", label: "Boost", title: "50% NFL boost", detail: "max $25", sport: "americanfootball_nfl",
  states: ["nj", "NY", "<script>", 7], starts: "2026-12-10T00:00:00Z", ends: "2026-12-14T00:00:00Z", seen: "2026-12-10T16:50:00Z", link: "https://sportsbook.draftkings.com/promos", boost: { price: 150, was: 120, x: 1 },
  targeted: true, convert: { type: "boost", boost: 50, amount: 25, evil: "y" }, internal: 1 };
const now = Date.parse("2026-12-10T17:05:00Z");
const bonusValue = { builtAt: "2026-12-10T16:58:00Z", amount: 100, band: [200, 500], hours: 120, minGames: 4, minBooks: 3, secret: "x",
  bySport: { basketball_nba: { games: 11, byBook: { fanduel: { cash: 71, games: 11, raw: 1 }, "bad key!": { cash: 1 }, bet365: { games: 5 } } }, "<x>": { games: 1 } },
  overall: { games: 18, byBook: { fanduel: { cash: 71, games: 18 } } } };
const d = sanitizePromos({ scannedAt: "2026-12-10T17:00:00Z", offersAt: "2026-12-10T16:55:00Z", bonusValue, promos: [promo, { ...promo, propLimit: 5000 }], offers: [offer, { ...offer, convert: { type: "sgp" } }], extra: 1 }, now);
ok(JSON.stringify(d.bonusValue) === JSON.stringify({ builtAt: "2026-12-10T16:58:00.000Z", amount: 100, band: [200, 500], hours: 120, minGames: 4, minBooks: 3,
  bySport: { basketball_nba: { games: 11, byBook: { fanduel: { cash: 71, games: 11 } } } }, overall: { games: 18, byBook: { fanduel: { cash: 71, games: 18 } } } }),
  "bonusValue (v59) passes with its named fields only: a book without cash, a bad key and extras are dropped", JSON.stringify(d.bonusValue));
ok(sanitizePromos({ scannedAt: "2026-12-10T17:00:00Z", promos: [] }).bonusValue === null && sanitizePromos({ scannedAt: "2026-12-10T17:00:00Z", promos: [], bonusValue: null }).bonusValue === null, "no bonusValue reads as null, never as zeros");

ok(d.ageSeconds === 300 && !("extra" in d), "the scan's age is reported, top-level extras dropped");
ok(d.offersAt === "2026-12-10T16:55:00.000Z" && sanitizePromos({ scannedAt: "2026-12-10T17:00:00Z", promos: [] }).offersAt === null, "offersAt (v57) passes when present, null when the file has none");
ok(d.offers[0].starts === "2026-12-10T00:00:00Z" && d.offers[0].seen === "2026-12-10T16:50:00Z", "an offer's starts and seen (v57) pass");
ok(Object.keys(d.promos[0]).sort().join() === [...PROMO_FIELDS, "lowLimit", "p", "h"].sort().join(), "a promo carries exactly the whitelisted fields");
ok(!("propLimit" in d.promos[0]), "propLimit never passes");
ok(d.promos[0].lowLimit === true && d.promos[1].lowLimit === false, "propLimit becomes the yes/no lowLimit ($250 or less)");
ok(Object.keys(d.promos[0].p[0]).sort().join() === [...PROMO_PRICE_FIELDS].sort().join(), "promo prices are whitelisted");
ok(Object.keys(d.promos[0].h[0]).sort().join() === [...PROMO_HEDGE_FIELDS].sort().join(), "hedges are whitelisted");
ok(d.promos[0].h.length === 5, "at most 5 hedges");
ok(d.promos[0].h[0].link === null && d.promos[0].p[0].link === "https://sportsbook.fanduel.com/x", "only https links survive");
const o = d.offers[0];
ok(!("internal" in o) && o.states.join() === "nj,NY", "offers: unknown fields dropped, states are two letters only");
ok(JSON.stringify(o.boost) === '{"price":150,"was":120}' && JSON.stringify(o.convert) === '{"type":"boost","boost":50,"amount":25}', "boost and convert keep their named fields only");
ok(d.offers[1].convert === null, "a convert type the page cannot use is null");
let threw = 0;
for (const bad of [null, {}, { promos: {} }, { scannedAt: "nope", promos: [] }]) { try { sanitizePromos(bad); } catch { threw++; } }
ok(threw === 4, "a body that is not a promo file throws, never reads as an empty one");
ok(sanitizePromos({ scannedAt: "2026-12-10T17:00:00Z", promos: [] }).offers.length === 0, "a file without offers still reads");

const big = sanitizePromos({ scannedAt: "2026-12-10T17:00:00Z", promos: Array.from({ length: 5000 }, (_, i) => ({ ...promo, label: "x".repeat(280) + i, hlabel: "y".repeat(280) })), offers: [] });
ok(big.truncated && JSON.stringify(big).length <= MAX_PROMO_BYTES && big.promos.length > 1000, "an oversized file is cut to fit Vercel's response limit, and says so", `${big.promos.length} ${JSON.stringify(big).length}`);

const lb = limitBoard({ rows: [], arbs: [{ sport: "nba", ret: 0.002 }, { sport: "nba", ret: 0.03 }, { sport: "nba", ret: 0.2 }] });
ok(lb.locked.arb.count === 1 && lb.arbs.length === 1, "the free view's locked count leaves out arbs over 10%");
ok(isSuspectArb({ ret: 0.1001 }) && !isSuspectArb({ ret: 0.10 }) && !isSuspectArb({}), "suspect arbs: return above 10%, the board's own test");
const lr = limitBoard({ rows: [], arbs: [{ sport: "nba", ret: 0.03, room: 99.5 }, { sport: "nba", ret: 0.03, room: 100 }, { sport: "nba", ret: 0.03, room: null }, { sport: "nba", ret: 0.03 }] });
ok(lr.locked.arb.count === 3, "the free view's locked count leaves out arbs with under $100 of room; unknown room counts (v56)");
ok(isSmallArb({ room: 99.99 }) && !isSmallArb({ room: 100 }) && !isSmallArb({ room: null }) && !isSmallArb({}) && !isSmallArb({ room: "x" }), "small arbs: room known and under $100");

if (process.argv[2]) {
  const h = readFileSync(process.argv[2], "utf8");
  const get = n => JSON.parse(h.match(new RegExp(`^let ${n} = (.*);$`, "m"))[1]);
  const P = get("PROMOS"), O = get("OFFERS");
  const s = sanitizePromos({ scannedAt: "2026-12-10T17:00:00Z", promos: P, offers: O });
  ok(s.promos.length === P.length && s.offers.length === O.length && !s.truncated, `the artifact's snapshot passes whole (${P.length} promos, ${O.length} offers, ${JSON.stringify(s).length} bytes)`);
  ok(s.offers.filter(x => x.convert).length === O.filter(x => x.convert).length, "every convertible offer stays convertible");
  ok(s.promos.every(e => e.p.length && e.p.every(x => x.link === null || x.link.startsWith("https://"))), "every promo keeps its prices and https links");
}
if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log("\nall passed");
