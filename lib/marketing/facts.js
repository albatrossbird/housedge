// The day's facts for the post drafts (lib/marketing/drafts.js): what the
// movers lists and the arb log say, each as one plain sentence with an id.
//
// EVERY NUMBER A DRAFT MAY USE COMES FROM HERE. The drafts are checked
// against these sentences (checkDraft), so a figure the model invents,
// rounds differently or carries over from somewhere else is flagged in the
// review email rather than posted.
// Named for a reader who has never seen the site: the global venue is
// polymarket.com, which a US account cannot trade.
const VENUE_LABEL = { kalshi: "Kalshi", polymarket_us: "Polymarket US", polymarket: "polymarket.com" };

const pct = p => `${Math.round(p * 100)}%`;
const usd = v => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `$${Math.round(v / 1e3)}k` : `$${Math.round(v)}`);
const name = r => (r.outcome ? `${r.title} (${r.outcome})` : r.title);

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
export function arbFacts(summary, label) {
  if (!summary || !summary.episodes) return [];
  const id = label.replace(/\W+/g, "");
  const out = [{ id: `arbs_${id}`, kind: "arbs",
    text: `In ${label}, the scanner found ${summary.episodes} arbitrage ${summary.episodes === 1 ? "pair" : "pairs"} across sportsbooks and exchanges, with a median return of ${summary.medianRetPct}% after fees and a median of about ${summary.medianOpenMin} minutes open.` }];
  if (summary.bestProfit) {
    const b = summary.bestProfit;
    out.push({ id: `arbbest_${id}`, kind: "arbs",
      text: `The largest in ${label} was ${b.retPct}% on ${b.game}: at most $${b.profit} profit on $${b.stake} staked, at the depth the scanner could see.` });
  }
  return out;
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
