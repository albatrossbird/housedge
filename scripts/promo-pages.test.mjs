// The public promo pages are rendered on the server with real data
// (lib/promoServer.js, bonusTable), each book's terms are its own and sourced
// (lib/bookTerms.js), and housedge.vercel.app's pages redirect, not its API.
import { readFileSync } from "node:fs";
import { BOOK_SLUGS, bonusTable, etTime } from "../lib/promoPublic.js";
import { BOOK_TERMS, CHECKED } from "../lib/bookTerms.js";
import { promoProps, forgetPromos } from "../lib/promoServer.js";
import config from "../next.config.mjs";
let fails = 0; const ok = (c, m, x = "") => { console.log(`${c ? "ok  " : "FAIL"} ${m} ${c ? "" : x}`); if (!c) fails++; };

const bv = { builtAt: "2026-12-23T01:17:06.445Z", amount: 100, minGames: 4, minBooks: 3,
  bySport: { americanfootball_nfl: { games: 14, byBook: { fanduel: { cash: 70, games: 14 }, betmgm: { cash: 65, games: 3 }, draftkings: { cash: 0, games: 9 }, kalshi: { cash: 80, games: 9 } } }, basketball_nba: { games: 2, byBook: { fanduel: { cash: 66, games: 2 } } } },
  overall: { games: 20, byBook: { fanduel: { cash: 69, games: 16 }, williamhill_us: { cash: 71, games: 8 }, bet365: { cash: 90, games: 1 } } } };
const t = bonusTable(bv);
ok(t.rows.map(r => r.slug).join() === "caesars,fanduel", "best first; a book under the minimum, at zero, or with no guide is left out", JSON.stringify(t.rows));
ok(t.sports.map(s => s.name).join() === "NFL" && t.rows[1].bySport.americanfootball_nfl.cash === 70 && t.rows[0].bySport.americanfootball_nfl === undefined, "a sport with nothing over the minimum has no column; a missing cell is missing, not zero");
ok(bonusTable(null) === null && bonusTable({ bySport: {}, overall: null }) === null, "nothing to show reads as null");
ok(etTime(bv.builtAt).replace(/\u202f/g, " ") === "December 22, 2026 at 8:17 PM ET", "dates are Eastern and spelled out", etTime(bv.builtAt));

const venues = Object.values(BOOK_SLUGS);
ok(venues.every(v => { const b = BOOK_TERMS[v]; return b && b.lasts && b.expiry && b.odds && b.sources.length && b.sources.every(s => s.label && s.url.startsWith("https://")); }) && Object.keys(BOOK_TERMS).length === venues.length, "every guide has its own expiry and odds, with a source");
ok(new Set(venues.map(v => BOOK_TERMS[v].expiry)).size === 9 && new Set(venues.map(v => BOOK_TERMS[v].odds)).size === 9 && Number.isFinite(Date.parse(CHECKED)), "no two books share a line, and the check is dated");

const feed = { scannedAt: "2026-12-23T01:17:06Z", promos: [], offers: [], bonusValue: bv }, real = globalThis.fetch;
let calls = 0; const answer = status => { globalThis.fetch = async () => { calls++; return { ok: status === 200, status, json: async () => feed }; }; };
const env = { SPORTS_PROMO_URL: "https://scanner.example/promo.json" };
answer(200); const a = await promoProps({ slug: "fanduel" }, env); await promoProps({}, env);
ok(a.props.initial.bonusValue.overall.byBook.fanduel.cash === 69 && a.props.slug === "fanduel" && a.revalidate === 900 && calls === 1, "the page is built with the data, and pages rebuilt together share one read");
forgetPromos(); answer(500);
ok(await promoProps({}, env).then(() => false, () => true), "a failed rebuild throws, so the last good page keeps serving");
const b = await promoProps({}, { ...env, NEXT_PHASE: "phase-production-build" });
ok(b.props.initial === null && b.revalidate === 60, "a failed read at build time does not fail the deploy, and is retried in a minute");
answer(200); ok((await promoProps({}, env)).props.initial !== null, "a failure is not remembered");
globalThis.fetch = real;

const src = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8"), map = src("public/sitemap.xml");
ok(["bonus-bet-value", "convert", ...Object.keys(BOOK_SLUGS).map(s => `convert/${s}`)].every(u => map.includes(`<loc>https://marketslap.com/${u}</loc>`)), "the hub, the value page and every guide are in the sitemap");
ok(/\{data && !mine\.length && <p[^>]*>No public/.test(src("pages/convert/[book].js")), "\"No public offer\" waits for the data");
const old = (await config.redirects()).filter(r => r.has?.[0]?.value === "housedge.vercel.app");
ok(old.length === 2 && old.every(r => r.permanent && r.destination.startsWith("https://marketslap.com/")) && old[1].source.includes("(?!api/"), "the old address redirects its pages for good and leaves /api/ alone");
if (fails) process.exit(1); console.log("all passed");
