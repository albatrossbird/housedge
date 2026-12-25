// lib/sportsBoard.js — what of the scanner's data.json a visitor may see.
import { sanitizeBoard, ROW_FIELDS, EV_GONE_FIELDS, venueName } from "../lib/sportsBoard.js";

let failed = 0;
const ok = (c, w, extra = "") => { if (c) console.log(`  ok  ${w}`); else { failed++; console.error(`FAIL ${w} ${extra}`); } };

// Shaped like ev/board.mjs boardRow / boardArb output.
const row = { venue: "kalshi", source: "owls", sport: "americanfootball_nfl", event: "e1", game: "NYJ @ BUF", home: "BUF", away: "NYJ",
  commence: "2026-11-08T18:00:00Z", market: "h2h", family: "main", subject: null, point: null, side: "BUF", dec: 1.4, decNet: 1.38,
  label: "Buffalo", am: -250, price: 0.714, p: 0.75, ev: 0.05, evNet: 0.035, n: 9, disp: 0.02, limit: 120, stake: 37.5,
  flags: ["small"], family2: "x", lead: "kalshi", link: "https://kalshi.com/markets/x", ageS: 12, raw: { secret: 1 } };
const arb = { source: "owls", sport: "baseball_mlb", event: "e2", game: "A @ B", commence: "2026-11-08T18:00:00Z", market: "h2h", margin: 0.01, ret: 0.0101,
  payout: 50, maxPayout: 80, maxStake: 79, maxProfit: 0.8,
  legs: [{ venue: "novig", side: "A", label: "A", am: 110, dec: 2.1, decNet: 2.05, limit: 30, link: "javascript:alert(1)", ageS: 3, key: "k" },
         { venue: "fanduel", side: "B", label: "B", am: -105, dec: 1.95, decNet: 1.95, limit: null, link: "http://x.com", ageS: 5 }] };
const now = Date.parse("2026-11-02T12:05:00Z");
const b = sanitizeBoard({ scannedAt: "2026-11-02T12:00:00.000Z", rows: [row], arbs: [arb], extra: "dropped" }, now);

ok(b.ageSeconds === 300 && b.scannedAt === "2026-11-02T12:00:00.000Z", "the scan's age is reported", JSON.stringify(b).slice(0, 80));
ok(Object.keys(b.rows[0]).sort().join() === [...ROW_FIELDS].sort().join(), "a row carries exactly the whitelisted fields");
ok(!("stake" in b.rows[0]) && !("lead" in b.rows[0]) && !("source" in b.rows[0]) && !("raw" in b.rows[0]), "the scanner's stake, research tag, source and anything unknown are dropped");
ok(!("source" in b.arbs[0]) && !("key" in b.arbs[0].legs[0]), "the same holds for arbs and their legs");
ok(b.rows[0].link === "https://kalshi.com/markets/x" && b.arbs[0].legs[0].link === null && b.arbs[0].legs[1].link === null, "only https links survive: javascript: and http: are nulled");
ok(!("extra" in b), "top-level extras are dropped");
ok(b.rows[0].evNet === 0.035 && b.rows[0].flags.join() === "small", "values pass through");
let threw = 0;
for (const bad of [null, {}, { rows: [], arbs: {} }, { scannedAt: "nope", rows: [], arbs: [] }]) { try { sanitizeBoard(bad); } catch { threw++; } }
ok(threw === 4, "a body that is not a board throws, never reads as an empty one");
ok(sanitizeBoard({ scannedAt: "2026-11-02T12:00:00Z", rows: [{ evNet: Infinity, label: { x: 1 } }], arbs: [] }).rows[0].evNet === null, "non-finite numbers and objects become null");
ok(venueName("williamhill_us") === "Caesars" && venueName("unknown_book") === "unknown_book", "venue names, with an unknown key shown as itself");

// ---- ended (2026-12-12): arbs from the last hour that are no longer arbs
{
  const endedArb = { ...arb, ret: -0.004, margin: -0.004, ended: true, extra: 1,
    legs: [{ venue: "novig", side: "A", gone: true, key: "k" }, { ...arb.legs[1], gone: "yes" }] };
  const e = sanitizeBoard({ scannedAt: "2026-11-02T12:00:00Z", rows: [], arbs: [arb], ended: [endedArb, null, { legs: "x" }] }, now);
  ok(e.ended.length === 1 && e.arbs.length === 1, "ended passes through beside arbs; malformed entries are dropped");
  ok(e.ended[0].ended === true && e.ended[0].ret === -0.004 && !("extra" in e.ended[0]) && !("source" in e.ended[0]), "an ended entry carries the arb fields plus ended: true, nothing unknown");
  ok(e.ended[0].legs[0].gone === true && e.ended[0].legs[0].am === null && !("key" in e.ended[0].legs[0]), "a gone leg says gone, with no price");
  ok(!("gone" in e.ended[0].legs[1]) && !("gone" in e.arbs[0].legs[0]), "gone only as true, and only on ended entries");
  ok(sanitizeBoard({ scannedAt: "2026-11-02T12:00:00Z", rows: [], arbs: [] }).ended.length === 0, "no ended list reads as an empty one");
  const many = Array.from({ length: 3005 }, () => endedArb);
  const capped = sanitizeBoard({ scannedAt: "2026-11-02T12:00:00Z", rows: [], arbs: [], ended: many });
  ok(capped.ended.length <= 3000 && capped.endedTruncated === true && JSON.stringify(capped.ended).length <= 1_500_000 + 5000, "ended is capped by count and bytes, and says so", String(capped.ended.length));
}

// ---- evEnded (board v61, 2026-12-17): +EV prices from the last hour that left the board
{
  const priced = { ...row, evNet: -0.012, ev: -0.01, ended: true };
  const gone = { market: "h2h", subject: null, point: null, side: "BUF", venue: "kalshi", event: "e1", commence: "2026-11-08T18:00:00Z",
    ended: true, gone: true, am: -250, link: "https://kalshi.com/x", stake: 9, lead: "kalshi" };
  const e = sanitizeBoard({ scannedAt: "2026-11-02T12:00:00Z", rows: [row], arbs: [], evEnded: [priced, gone, null, "x"] }, now);
  ok(e.evEnded.length === 2 && e.rows.length === 1, "evEnded passes through beside rows; malformed entries are dropped");
  ok(Object.keys(e.evEnded[0]).sort().join() === [...ROW_FIELDS, "ended"].sort().join() && e.evEnded[0].evNet === -0.012,
    "a priced entry carries exactly the row fields plus ended: true, with its latest EV");
  ok(!("stake" in e.evEnded[0]) && !("lead" in e.evEnded[0]) && !("raw" in e.evEnded[0]) && !("source" in e.evEnded[0]), "the scanner's stake, research tag and extras are dropped from it");
  ok(Object.keys(e.evEnded[1]).sort().join() === [...EV_GONE_FIELDS, "ended", "gone"].sort().join(),
    "a gone entry carries only its identity, ended and gone: no price, no link");
  ok(!("ended" in e.rows[0]), "rows themselves never carry ended");
  ok(sanitizeBoard({ scannedAt: "2026-11-02T12:00:00Z", rows: [], arbs: [] }).evEnded.length === 0, "no evEnded list reads as an empty one");
  const capped = sanitizeBoard({ scannedAt: "2026-11-02T12:00:00Z", rows: [], arbs: [], evEnded: Array.from({ length: 2005 }, () => priced) });
  ok(capped.evEnded.length <= 2000 && capped.evEndedTruncated === true && JSON.stringify(capped.evEnded).length <= 1_000_000 + 2000,
    "evEnded is capped by count and bytes, and says so", String(capped.evEnded.length));
}

// ---- tie (board v67, 2026-12-24): the chance a line ends level, where the venue pays 50c for it
{
  const at = tie => (tie === undefined ? row : { ...row, tie });
  const s = list => sanitizeBoard({ scannedAt: "2026-11-02T12:00:00Z", rows: list, arbs: [], evEnded: list.map(r => ({ ...r, ended: true })) }, now);
  for (const [name, list] of Object.entries({ rows: s([at(0.0886), at(0), at(1)]).rows, evEnded: s([at(0.0886), at(0), at(1)]).evEnded })) ok(list.map(r => r.tie).join() === "0.0886,0,1", `${name}: a chance passes through`);
  const both = s([at(null), at(undefined)]);
  for (const name of ["rows", "evEnded"]) ok(both[name][0].tie === null && "tie" in both[name][0] && !("tie" in both[name][1]), `${name}: "not known" stays null, and a line that is not one of these carries no tie at all`);
  ok(["0.08", 1.2, -0.1, NaN, Infinity, true, { x: 1 }].every(v => !("tie" in s([at(v)]).rows[0])), "anything that is not a chance is left out");
  const other = sanitizeBoard({ scannedAt: "2026-11-02T12:00:00Z", rows: [], arbs: [{ ...arb, tie: 0.1, legs: arb.legs.map(l => ({ ...l, tie: 0.1 })) }], evEnded: [{ ...row, tie: 0.1, gone: true }] }, now);
  ok(!/"tie"/.test(JSON.stringify(other)), "arbs, their legs and a gone price carry none");
}

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
