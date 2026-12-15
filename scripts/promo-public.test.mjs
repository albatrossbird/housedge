// lib/promoPublic.js: the public promo pages get the books' own offers and
// COUNTS of the converter, never a line, price, hedge or link of ours.
import { promoOffersPublic, converterByBook, BOOK_SLUGS, bookName, slugOfVenue, bookBonusLine } from "../lib/promoPublic.js";
import { sanitizePromos } from "../lib/sportsBoard.js";

let fails = 0;
const ok = (c, msg, extra = "") => { console.log(`${c ? "  ok " : "FAIL"} ${msg} ${c ? "" : extra}`); if (!c) fails++; };
const r = x => Math.round(x * 1000) / 1000;
const soon = new Date(Date.now() + 3600e3).toISOString(), past = new Date(Date.now() - 3600e3).toISOString();
const line = (venue, dec, hv, decNet, extra = {}) => ({ sport: "basketball_nba", event: "e1", game: "A @ B", commence: soon, market: "h2h", family: "main",
  subject: "A", point: null, side: "A", p: [{ venue, am: 300, dec, link: "https://x.example/1" }], h: [{ venue: hv, am: -350, dec: 1.3, decNet, link: "https://x.example/2" }], ...extra });

const raw = { scannedAt: new Date().toISOString(), offersAt: "2026-12-14T12:00:00Z", promos: [
  line("fanduel", 4, "novig", 1.28),          // kept 0.656 (game e1)
  line("fanduel", 3, "kalshi", 1.5),          // kept 0.667 (game e1: the game's best)
  line("fanduel", 5, "novig", 1.25, { event: "e2" }),   // kept 0.8  (game e2)
  line("fanduel", 8, "novig", 1.25, { event: "e3" }),   // +700: past the +500 cap, not counted at all (its hedge is ~$560 on a $100 bonus bet)
  line("draftkings", 4, "fanduel", 1.25),     // kept 0.6
  line("draftkings", 4, "draftkings", 1.25),  // hedge at the same book: not counted
  line("betmgm", 4, "novig", 1.28, { family: "prop" }),   // props left out
  line("bet365", 4, "novig", 1.28, { commence: past }),   // started: left out
], offers: [{ id: "o1", book: "draftkings", type: "bonus", title: "Bet $5 get $150", link: "https://sportsbook.draftkings.com/promos", convert: { type: "bonus", amount: 150 }, states: ["nj"] }] };

const pub = promoOffersPublic(sanitizePromos(raw));
ok(Object.keys(pub).sort().join() === "ageSeconds,bonusValue,converter,offers,offersAt,scannedAt" && pub.offersAt === "2026-12-14T12:00:00.000Z" && pub.bonusValue === null, "the public shape carries offers, when they were read, the scanner's bonusValue and counts only", Object.keys(pub).join());
const withBv = promoOffersPublic(sanitizePromos({ ...raw, bonusValue: { builtAt: "2026-12-14T12:00:00Z", amount: 100, overall: { games: 18, byBook: { fanduel: { cash: 71, games: 18 } } }, bySport: {} } }));
ok(withBv.bonusValue.overall.byBook.fanduel.cash === 71 && JSON.stringify(bookBonusLine(withBv, "fanduel")) === JSON.stringify({ kind: "scanner", cash: 71, games: 18, amount: 100 }) && bookBonusLine(withBv, "draftkings").kind === "ours" && bookBonusLine(pub, "fanduel").kind === "ours" && bookBonusLine(pub, "nope") === null,
  "a page quotes the scanner's figure for a book it has, ours where it is under the bar or absent, nothing for an unknown book", JSON.stringify(bookBonusLine(withBv, "fanduel")));
ok(JSON.stringify(pub).includes("A @ B") === false && !JSON.stringify(pub).includes("x.example"), "no game, line or hedge link of ours leaves");
ok(pub.converter.lines === 4 && pub.converter.byBook.fanduel.lines === 3 && pub.converter.byBook.draftkings.lines === 1 && !pub.converter.byBook.betmgm && !pub.converter.byBook.bet365,
  "counts by book follow promoSummary's rule: non-prop, not started, hedge at another venue", JSON.stringify(pub.converter));
ok(pub.converter.byBook.fanduel.bestBonus === 0.8 && pub.converter.bestBonus === 0.8, "the best bonus-bet conversion, per book and overall, never from a line past +500");
ok(pub.converter.byBook.fanduel.typicalBonus === 0.733 && pub.converter.byBook.fanduel.typicalGames === 2 && pub.converter.byBook.draftkings.typicalBonus === 0.6 && !("games" in pub.converter.byBook.fanduel),
  "typicalBonus is the median across GAMES of each game's best conversion at +200..+500: e1's best (0.667) and e2's (0.8)", JSON.stringify(pub.converter));
ok(pub.converter.typicalBonus === 0.733 && pub.converter.typicalGames === 2 && pub.converter.typicalBand === "+200 to +500", "overall: a game's best at any book, same band, and the band is named");
ok(converterByBook([line("fanduel", 8, "novig", 1.25)]).typicalBonus === null, "no line in the band reads as no typical figure, not as zero");
// v57: an exchange hedge is used only if its size covers a $100 bonus bet's hedge (100 x (dec - 1) / decNet).
const thin = line("fanduel", 5, "novig", 1.1, { h: [{ venue: "novig", am: -1000, dec: 1.1, decNet: 1.1, limit: 200 }, { venue: "kalshi", am: -1000, dec: 1.1, decNet: 1.08, limit: 2000 }] });
const thinOnly = line("fanduel", 5, "novig", 1.1, { h: [{ venue: "novig", am: -1000, dec: 1.1, decNet: 1.1, limit: 200 }] });
const bookLim = line("fanduel", 5, "betmgm", 1.1, { h: [{ venue: "betmgm", am: -1000, dec: 1.1, decNet: 1.1, limit: 200 }] });
ok(converterByBook([thin]).bestBonus === r(4 * (1 - 1 / 1.08)) && converterByBook([thinOnly]).lines === 0 && converterByBook([bookLim]).lines === 1,
  "a $100 bonus bet at +400 needs ~$364 hedged: Novig's $200 is skipped for Kalshi's $2,000, a line with only the thin hedge is not counted, a sportsbook's limit never blocks", JSON.stringify([converterByBook([thin]), converterByBook([thinOnly]).lines]));
ok(converterByBook([line("fanduel", 6, "novig", 1.25, { event: "e9" })]).lines === 1 && converterByBook([line("fanduel", 6.01, "novig", 1.25, { event: "e9" })]).lines === 0,
  "+500 (decimal 6.00) is counted; anything longer is not (PROMO_MAX_DEC)");
ok(pub.offers.length === 1 && pub.offers[0].convert.amount === 150 && pub.offers[0].link.startsWith("https://"), "the books' public offers pass through the whitelist");
ok(converterByBook([]).lines === 0 && converterByBook(undefined).bestBonus === null, "no promos reads as zero, not an error");
ok(Object.keys(BOOK_SLUGS).length === 9 && BOOK_SLUGS.caesars === "williamhill_us" && bookName("williamhill_us") === "Caesars" && slugOfVenue("hardrockbet") === "hard-rock-bet" && slugOfVenue("kalshi") === null,
  "nine bettable sportsbooks have guide slugs; exchanges do not");

if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log("all passed");
