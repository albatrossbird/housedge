// Every footer says "MarketSlap LLC links only to sportsbooks licensed by state
// gaming regulators and to exchanges designated by the CFTC" (LINKS_STATEMENT),
// and Google's gambling certification is declared on that sentence. This is what
// keeps it true. polymarket.com is neither, and was linked until 2026-12-24.
import { readFileSync, readdirSync } from "node:fs";
import { venueLink } from "../lib/titles.js";
import { shapeMovers } from "../lib/movers.js";
import { sanitizeBoard } from "../lib/sportsBoard.js";
import { BOOK_TERMS } from "../lib/bookTerms.js";
let fails = 0; const ok = (c, m, x = "") => { console.log(`${c ? "ok  " : "FAIL"} ${m} ${c ? "" : x}`); if (!c) fails++; };

const root = new URL("../", import.meta.url);
const files = dir => readdirSync(new URL(dir, root), { recursive: true, withFileTypes: true })
  .filter(f => f.isFile() && /\.(js|jsx|mjs|html|css|json|txt|xml|svg)$/.test(f.name)).map(f => `${f.parentPath ?? f.path}/${f.name}`);
// A state link is built ("https://www.${st}.betmgm.com"); www.w3.org only names the SVG format.
const linksIn = f => [...readFileSync(f, "utf8").replace(/\$\{st\}/g, "va").matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map(m => m[1].toLowerCase()).filter(h => h !== "www.w3.org");

// 1. Nothing we ship writes such a link. The data hosts (gamma-api., clob.) are
//    read by the server and are not pages.
const com = ["pages", "components", "lib", "public"].flatMap(files).filter(f => linksIn(f).some(h => /^(www\.)?polymarket\.com$/.test(h)));
ok(com.length === 0, "no shipped file links to polymarket.com", com.join(", "));

// 2. Every other host a page can link to. The helpline is the one exception:
//    Google asks for it, and it is not a gambling site.
const OWN = { draftkings: "draftkings.com", fanduel: "fanduel.com", betmgm: "betmgm.com", williamhill_us: "caesars.com", bet365: "bet365.com",
  fanatics: "fanatics.com", hardrockbet: "hardrock.bet", betrivers: "betrivers.com", ballybet: "ballybet.com" };
const on = (host, domain) => host === domain || host.endsWith(`.${domain}`);
const allowed = ["marketslap.com", "schema.org", "kalshi.com", "polymarket.us", "ncpgambling.org", ...Object.values(OWN)];
const drawn = [...files("pages").filter(f => !f.includes("/pages/api/")), ...files("components"), ...["lib/titles.js", "lib/legal.js", "lib/bookTerms.js", "lib/coverage.js", "public/sports-app/index.html"].map(f => new URL(f, root).pathname)];
const other = drawn.flatMap(f => linksIn(f).filter(h => !allowed.some(d => on(h, d))).map(h => `${h} in ${f}`));
ok(drawn.length > 20 && other.length === 0, "pages link only to sportsbooks, exchanges, and the helpline", other.join(", "));
ok(Object.entries(BOOK_TERMS).every(([v, b]) => b.sources.every(s => !s.url || on(new URL(s.url).hostname, OWN[v]))), "a guide's source links only to that sportsbook's own site");

// ... and every page carries the sentence itself: through the shared footer, or
// by name on the fees page, which draws its own.
const pagesWithout = files("pages").filter(f => !f.includes("/pages/api/") && !/\/_(app|document)\.js$/.test(f) && !/import (AccountShell|LegalPage)\b|<SiteFooter|\{LINKS_STATEMENT\}/.test(readFileSync(f, "utf8")));
ok(pagesWithout.length === 0 && /\{LINKS_STATEMENT\}/.test(readFileSync(new URL("components/SiteHeader.js", root), "utf8")), "every page's footer has the statement", pagesWithout.join(", "));

// The markets page draws several views; its footer sat inside one of them, and the
// other two (overview, search) had none. It has to be the page's last element.
ok(/<SiteFooter[^>]*\/>\s*<\/div>\s*\);\s*}\s*$/.test(readFileSync(new URL("pages/markets.js", root), "utf8")), "the markets page ends with the footer in every view");

// 3. A link that arrives as data: stored rows and the scanner's board.
ok(["https://polymarket.com/event/x", "https://www.polymarket.com/", "http://Polymarket.com/sports/nba/x", "nonsense", "", null, undefined].every(u => venueLink(u) === null), "polymarket.com and a broken url are no link");
ok(["https://polymarket.us/event/x?marketSlug=y", "https://kalshi.com/markets/kxa/b/kxa-1", "https://notpolymarket.com/x"].every(u => venueLink(u) === u), "every other venue's link is passed on unchanged");
const at = new Date().toISOString(), row = (venue, url, also) => ({ venue, market_id: venue, list: "traded", event_id: venue, title: `On ${venue}`, outcome: null, category: "sports", price: 0.6, prev: 0.55, volume_usd: 9e4, closes_at: null, url, also, updated_at: at });
const shaped = shapeMovers([row("polymarket", "https://polymarket.com/event/a", [{ venue: "kalshi", market_id: "k", price: 0.61, prev: null, url: "https://kalshi.com/markets/k" }]),
  row("kalshi", "https://kalshi.com/markets/k2", [{ venue: "polymarket", market_id: "1", price: 0.59, prev: null, url: "https://polymarket.com/event/b" }])]).traded.all;
const g = shaped.find(r => r.venue === "polymarket"), k = shaped.find(r => r.venue === "kalshi");
ok(g.url === null && g.price === 0.6 && g.title === "On polymarket" && g.also[0].url === "https://kalshi.com/markets/k", "a stored row loses its polymarket.com link and keeps its name and price", JSON.stringify(g));
ok(k.url === "https://kalshi.com/markets/k2" && k.also[0].url === null && k.also[0].price === 0.59, "so does the other venue named beside it", JSON.stringify(k));
const b = sanitizeBoard({ scannedAt: at, arbs: [], rows: ["https://polymarket.com/event/a", "https://polymarket.us/event/a"].map(link => ({ venue: "polymarket", sport: "basketball_nba", event: "e", game: "A @ B", market: "h2h", side: "A", label: "A", am: 110, dec: 2.1, decNet: 2.05, link })) });
ok(b.rows[0].link === null && b.rows[1].link === "https://polymarket.us/event/a", "the board drops it too", JSON.stringify(b.rows.map(r => r.link)));

console.log(fails ? `${fails} FAILING` : "all outbound link checks pass");
process.exit(fails ? 1 : 0);
