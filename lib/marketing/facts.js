// The day's facts for the post drafts (lib/marketing/drafts.js): what the
// movers lists and the arb log say, each as one plain sentence with an id.
//
// EVERY NUMBER A DRAFT MAY USE COMES FROM HERE. The drafts are checked
// against these sentences (checkDraft), so a figure the model invents,
// rounds differently or carries over from somewhere else is flagged in the
// review email rather than posted.
// Named for a reader who has never seen the site: the global venue is
// polymarket.com, which a US account cannot trade.
import { IMPLAUSIBLE_SPREAD_PTS } from "../fees.js";
const VENUE_LABEL = { kalshi: "Kalshi", polymarket_us: "Polymarket US", polymarket: "polymarket.com" };

const pct = p => `${Math.round(p * 100)}%`;
const count = n => Number(n).toLocaleString("en-US"); // 25278 -> "25,278"; numbersIn reads both the same
const usd = v => (v >= 999500 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `$${Math.round(v / 1e3)}k` : `$${Math.round(v)}`);
const name = r => (r.outcome ? `${r.title} (${r.outcome})` : r.title);

// Movers rows older than this are left out of the facts (2026-12-18). Every
// mover fact says "over about a day", and the movers job writes every 15
// minutes, so six hours of silence means the job has stopped, not that the
// markets are quiet. The recorder box went silent on 2026-12-13 and the
// drafts quoted the same five-day-old moves four mornings running, the
// same failure sportsFacts' 30-hour rule exists to stop. Applied per
// VENUE, before shaping: the movers job keeps a failed venue's last rows,
// so one venue can be stale while the others are fresh.
export const MOVERS_MAX_AGE_S = 6 * 3600;
export function freshMoverRows(rows, now = Date.now()) {
  const newest = {};
  for (const r of rows || []) {
    const t = Date.parse(r.updated_at);
    if (Number.isFinite(t) && t > (newest[r.venue] ?? 0)) newest[r.venue] = t;
  }
  const staleVenues = Object.entries(newest)
    .filter(([, t]) => (now - t) / 1000 > MOVERS_MAX_AGE_S)
    .map(([venue, t]) => ({ venue, hours: Math.round((now - t) / 360e3) / 10 }));
  const stale = new Set(staleVenues.map(s => s.venue));
  return { rows: (rows || []).filter(r => newest[r.venue] && !stale.has(r.venue)), staleVenues };
}

// Most-traded rows a post can still use (2026-12-23). "BTC 15 min" led the
// list, and "now at 89%" was over hours before anyone could post it. So a
// market ending within a day is left out, the rule rankVenue already applies
// to moves. Rows carry no opening time, so this reads the END: a long-running
// question that settles today goes too, and its price would be out of date by
// the time a post goes out just the same.
// Sports are the exception: a game is listed days ahead and tonight's is worth
// a post, so a game goes only once it has ended.
// Applied to the stored rows BEFORE shaping, so the next market down takes the
// place, and so the venue-gap fact, which reads this list, is covered too.
export function postableRows(rows, now = Date.now()) {
  return (rows || []).filter(r => {
    if (r.list !== "traded") return true;
    const end = Date.parse(r.closes_at);
    if (!Number.isFinite(end)) return true;
    return end > now + (r.category === "sports" ? 0 : 86400e3);
  });
}

// shapeMovers output -> facts.
export function moverFacts(shaped, { moves = 4, traded = 3 } = {}) {
  const out = [];
  (shaped?.moves?.all || []).slice(0, moves).forEach((r, i) => {
    const dir = r.change > 0 ? "rose" : "fell";
    out.push({ id: `move${i + 1}`, kind: "move", url: r.url,
      text: `${name(r)} ${dir} from ${pct(r.prev)} to ${pct(r.price)} over about a day on ${VENUE_LABEL[r.venue]}${r.volumeUsd ? `, with ${usd(r.volumeUsd)} traded` : ""}.` });
  });
  (shaped?.traded?.all || []).slice(0, traded).forEach((r, i) => {
    out.push({ id: `traded${i + 1}`, kind: "traded", url: r.url,
      text: `${name(r)} had about ${usd(r.volumeUsd)} traded over about a day on ${VENUE_LABEL[r.venue]}, now at ${pct(r.price)}.` });
  });
  // The product's point: one question, two prices. The biggest gap between
  // venues among the rows that carry their twin.
  const gaps = [];
  for (const list of ["moves", "traded"]) {
    for (const r of shaped?.[list]?.all || []) {
      for (const a of r.also || []) if (r.price != null && a.price != null) gaps.push({ r, a, gap: Math.abs(r.price - a.price) });
    }
  }
  // Over IMPLAUSIBLE_SPREAD_PTS the two prices are not the same claim (the
  // card hides such a pair): never a fact. 2026-12-20's gap1 was Green Bay
  // on Kalshi against Miami on Polymarket US, "a 77-point gap".
  for (let i = gaps.length - 1; i >= 0; i--) if (gaps[i].gap * 100 > IMPLAUSIBLE_SPREAD_PTS) gaps.splice(i, 1);
  gaps.sort((x, y) => y.gap - x.gap);
  if (gaps[0] && Math.round(gaps[0].gap * 100) >= 3) {
    const { r, a, gap } = gaps[0];
    out.push({ id: "gap1", kind: "gap", url: r.url,
      text: `Same question, two prices: ${name(r)} is ${pct(r.price)} on ${VENUE_LABEL[r.venue]} and ${pct(a.price)} on ${VENUE_LABEL[a.venue]}, a ${Math.round(gap * 100)}-point gap.` });
  }
  return out;
}

// lib/arbLog.js summarize() -> facts. Nothing when there were none: "zero
// arbs" is true and worth knowing, but it is not a post.
//
// Trends only (the owner's rule, 2026-12-04): posts are about trends and
// line movement, never a specific arb or +EV bet. So the count and the time
// open are facts; the single best arb, with its game and profit, is not.
// Nor is the median return (owner, 2026-12-21): not wanted in posts, and a
// draft uses whatever is here, so it is left out rather than discouraged.
export function arbFacts(summary, label) {
  if (!summary || !summary.episodes) return [];
  const id = label.replace(/\W+/g, "");
  return [{ id: `arbs_${id}`, kind: "arbs",
    text: `In ${label}, the scanner found ${count(summary.episodes)} arbitrage ${summary.episodes === 1 ? "pair" : "pairs"} across sportsbooks and exchanges, open a median of about ${summary.medianOpenMin} minutes.` }];
}

// The sports scanner's facts.json (SPORTS_FACTS_URL, 2026-12-04): one
// sentence per fact about yesterday's lines (moves, timing, key numbers,
// props, prediction markets against the books, closing lines, the next
// slate). The scanner writes the sentences; this is the gate they pass.
//   - known kinds only, so a new kind reaches a draft only once named here
//   - one line of plain text, capped; ids prefixed "s_" so they cannot
//     collide with ours; links https or nothing
//   - a file built more than 30 hours ago is refused: yesterday's facts
//     drafted again would describe the wrong day
// Throws on a body that is not a facts file: a broken read must look
// broken, never like a quiet day.
// promo_value (scanner, Thursdays only from 2026-12-17; ids bb1, bb2...): what a
// $100 bonus bet converts to in cash at each sportsbook on the next 5 days'
// games, per book the median across games of each game's best game line at
// 2-to-1 to 5-to-1 hedged elsewhere, a book needing 4 games and a sport 3
// books. Names no bet and no price; its url is null, so it links the free
// calculator, the one page that explains the figure.
export const SPORTS_KINDS = new Set(["slate_move", "move_timing", "key_number", "line_move", "prop_move", "prediction_vs_books", "closing_lines", "slate", "promo_value"]);
const PROMO_VALUE_URL = "https://marketslap.com/bonus-bet-calculator";
const MAX_SPORTS_FACTS = 30;
export function sportsFacts(body, now = Date.now()) {
  if (!body || typeof body !== "object" || !Array.isArray(body.facts)) throw new Error("not a facts file: expected { generatedAt, period, facts }");
  const made = Date.parse(body.generatedAt);
  if (!Number.isFinite(made)) throw new Error("facts file has no generatedAt");
  if (now - made > 30 * 3600e3) throw new Error(`facts file is stale (built ${body.generatedAt})`);
  const out = [];
  let dropped = 0;
  for (const f of body.facts) {
    const text = typeof f?.text === "string" ? f.text.replace(/\s+/g, " ").trim() : "";
    const ok = f && SPORTS_KINDS.has(f.kind) && typeof f.id === "string" && /^[A-Za-z0-9_]{1,24}$/.test(f.id) && text.length >= 10 && text.length <= 500;
    if (!ok || out.length >= MAX_SPORTS_FACTS || out.some(x => x.id === `s_${f.id}`)) { dropped++; continue; }
    let url = null;
    try { if (typeof f.url === "string" && new URL(f.url).protocol === "https:") url = f.url; } catch {}
    if (!url && f.kind === "promo_value") url = PROMO_VALUE_URL;
    out.push({ id: `s_${f.id}`, kind: `sports:${f.kind}`, sport: typeof f.sport === "string" ? f.sport.slice(0, 40) : null, text, url });
  }
  return { facts: out, dropped, period: body.period || null };
}

// Numbers as written: "62%" -> 62, "$1.2M" -> 1.2, "1,000" -> 1000.
export function numbersIn(text) {
  return (String(text).match(/\d[\d,]*(?:\.\d+)?/g) || []).map(n => n.replace(/,/g, ""));
}

// Phrases a post must never carry: promises of profit, and the hype that
// a betting-adjacent ad review (and a reader) reads as one.
export const BANNED = [
  /guarantee/i, /risk[- ]?free/i, /free money/i, /easy money/i, /can'?t lose/i, /sure thing/i, /\block\b/i,
  /get rich/i, /passive income/i, /quit your job/i, /every day.*profit|profit.*every day/i, /never lose/i,
];

// One draft against the facts it may use. Flags, never edits: the person
// reviewing decides.
export function checkDraft(draft, facts, { maxChars = null } = {}) {
  const allowed = new Set(facts.flatMap(f => numbersIn(f.text)));
  const flags = [];
  const stray = [...new Set(numbersIn(draft.text).filter(n => !allowed.has(n)))];
  if (stray.length) flags.push(`numbers not in the facts: ${stray.join(", ")}`);
  for (const re of BANNED) if (re.test(draft.text)) flags.push(`banned phrase: ${re.source}`);
  if (maxChars && draft.text.length > maxChars) flags.push(`${draft.text.length} characters, over ${maxChars}`);
  const unknown = (draft.facts || []).filter(id => !facts.some(f => f.id === id));
  if (unknown.length) flags.push(`cites facts that do not exist: ${unknown.join(", ")}`);
  if (facts.filter(f => (draft.facts || []).includes(f.id)).some(f => f.kind === "arbs") && !/past|yesterday|this week|last week|over the|in the last|so far/i.test(draft.text)) {
    flags.push("arb post does not say the figures are past results");
  }
  return flags;
}
