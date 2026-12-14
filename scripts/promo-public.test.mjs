// lib/promoPublic.js: the public promo pages get the books' own offers and
// COUNTS of the converter, never a line, price, hedge or link of ours.
import { promoOffersPublic, converterByBook, BOOK_SLUGS, bookName, slugOfVenue } from "../lib/promoPublic.js";
import { sanitizePromos } from "../lib/sportsBoard.js";

let fails = 0;
const ok = (c, msg, extra = "") => { console.log(`${c ? "  ok " : "FAIL"} ${msg} ${c ? "" : extra}`); if (!c) fails++; };
const soon = new Date(Date.now() + 3600e3).toISOString(), past = new Date(Date.now() - 3600e3).toISOString();
const line = (venue, dec, hv, decNet, extra = {}) => ({ sport: "basketball_nba", event: "e1", game: "A @ B", commence: soon, market: "h2h", family: "main",
  subject: "A", point: null, side: "A", p: [{ venue, am: 300, dec, link: "https://x.example/1" }], h: [{ venue: hv, am: -350, dec: 1.3, decNet, link: "https://x.example/2" }], ...extra });

const raw = { scannedAt: new Date().toISOString(), promos: [
  line("fanduel", 4, "novig", 1.28),          // kept 0.656
  line("fanduel", 3, "kalshi", 1.5),          // kept 0.667
  line("draftkings", 4, "fanduel", 1.25),     // kept 0.6
  line("draftkings", 4, "draftkings", 1.25),  // hedge at the same book: not counted
  line("betmgm", 4, "novig", 1.28, { family: "prop" }),   // props left out
  line("bet365", 4, "novig", 1.28, { commence: past }),   // started: left out
], offers: [{ id: "o1", book: "draftkings", type: "bonus", title: "Bet $5 get $150", link: "https://sportsbook.draftkings.com/promos", convert: { type: "bonus", amount: 150 }, states: ["nj"] }] };

const pub = promoOffersPublic(sanitizePromos(raw));
ok(Object.keys(pub).sort().join() === "ageSeconds,converter,offers,scannedAt", "the public shape carries offers and counts only", Object.keys(pub).join());
ok(JSON.stringify(pub).includes("A @ B") === false && !JSON.stringify(pub).includes("x.example"), "no game, line or hedge link of ours leaves");
ok(pub.converter.lines === 3 && pub.converter.byBook.fanduel.lines === 2 && pub.converter.byBook.draftkings.lines === 1 && !pub.converter.byBook.betmgm && !pub.converter.byBook.bet365,
  "counts by book follow promoSummary's rule: non-prop, not started, hedge at another venue", JSON.stringify(pub.converter));
ok(pub.converter.byBook.fanduel.bestBonus === 0.667 && pub.converter.bestBonus === 0.667, "the best bonus-bet conversion, per book and overall");
ok(pub.converter.byBook.fanduel.typicalBonus === 0.661 && pub.converter.typicalBonus === 0.656 && pub.converter.byBook.draftkings.typicalBonus === 0.6 && !("kept" in pub.converter.byBook.fanduel),
  "the typical (median) conversion is what the pages show, so one stale line cannot be the headline", JSON.stringify(pub.converter));
ok(pub.offers.length === 1 && pub.offers[0].convert.amount === 150 && pub.offers[0].link.startsWith("https://"), "the books' public offers pass through the whitelist");
ok(converterByBook([]).lines === 0 && converterByBook(undefined).bestBonus === null, "no promos reads as zero, not an error");
ok(Object.keys(BOOK_SLUGS).length === 9 && BOOK_SLUGS.caesars === "williamhill_us" && bookName("williamhill_us") === "Caesars" && slugOfVenue("hardrockbet") === "hard-rock-bet" && slugOfVenue("kalshi") === null,
  "nine bettable sportsbooks have guide slugs; exchanges do not");

if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log("all passed");
