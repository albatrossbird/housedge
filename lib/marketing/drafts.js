// Daily social post drafts, written by Claude from the day's facts
// (lib/marketing/facts.js) and checked before anyone sees them.
//
// DRAFTS, NOT POSTS. Nothing here publishes anything: the drafts are
// emailed to a person who approves, edits or skips each one. Every draft
// carries the ids of the facts it used, and checkDraft flags any number
// that is not in those facts, any promise of profit, and any arb figure
// not framed as a past result. A flag is shown, never silently fixed.
import Anthropic from "@anthropic-ai/sdk";
import { checkDraft } from "./facts.js";

export const MODEL = "claude-opus-5-5";
export const X_MAX = 280;

export const SYSTEM = `You write social posts for MarketSlap (marketslap.com), a site that compares prices for the same question across prediction markets (Kalshi, Polymarket US, polymarket.com) and sportsbooks, and shows sports arbitrage and +EV prices to Pro members.

Voice: plain, specific, a little dry. Lead with the number or the surprise. No hype, no exclamation marks, at most one emoji and one hashtag per post, and usually none. Write like a sharp friend who reads markets, not like an ad.

Hard rules. A post that breaks one is useless, however good it reads:
1. Use ONLY the facts given. Every number you write must appear in the fact you cite, written the same way. Do not round, convert, add up, or bring in any number, date, odds or claim that is not in the facts.
2. Never promise or imply profit for the reader: no "guaranteed", "risk-free", "free money", "easy money", "lock", "can't lose", no income claims. Arbitrage figures are past results at the stated stake, and prices move; say "this week" or "yesterday" or similar, and keep the stake beside any dollar profit.
3. MarketSlap shows prices and calculations. It takes no bets, holds no money, and is not affiliated with any venue. Never say or imply otherwise.
4. No advice to bet, no urgency ("act now", "before it's gone"), nothing aimed at young people.
5. Name the venue for every price, or say it is the median of the US sportsbooks when the fact does.
6. Trends and line movement only. Never point a reader at a specific arb or +EV bet, and never name a price to take. Describe what the market did, not what anyone should do.

Write:
- three short posts for X, each under ${X_MAX} characters, each built on a different fact, and
- one longer post (up to about 900 characters) for a newsletter or a Reddit or Discord community that welcomes data posts, which may use several facts and should read as useful on its own, not as an ad. End it with the site name only, no call to action beyond that.

If the facts give too little for a post, write fewer posts. Never pad.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["posts"],
  properties: {
    posts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "text", "facts", "angle"],
        properties: {
          kind: { type: "string", enum: ["x", "long"] },
          text: { type: "string" },
          facts: { type: "array", items: { type: "string" } },
          angle: { type: "string" },
        },
      },
    },
  },
};

// The two sections of the morning email, each drafted on its own so a post
// never mixes a ball game with a Fed decision.
export const SECTIONS = {
  sports: { name: "Sports", brief: "This batch is the SPORTS section: posts about how the sportsbooks' lines moved, what the books and the prediction markets disagreed on, and how many arbitrage pairs the scanner found, as trends." },
  prediction: { name: "Prediction markets", brief: "This batch is the PREDICTION MARKETS section: posts about what moved, what traded, and where the same question was priced differently on two venues." },
};

export function factsPrompt(facts, today, section = null) {
  const brief = section && SECTIONS[section] ? `${SECTIONS[section].brief}\n\n` : "";
  return `${brief}Today is ${today}. The facts, one per line as "id: sentence":\n\n${facts.map(f => `${f.id}: ${f.text}`).join("\n")}\n\nWrite the posts. In each post's "facts", list the ids it uses. "angle" is a few words on why someone would stop scrolling.`;
}

// facts -> { posts: [{ kind, text, facts, angle, flags }], usage, stopReason }.
// `client` is injectable so the test can stand in for the API.
export async function draftPosts(facts, { client = new Anthropic(), today = new Date().toISOString().slice(0, 10), section = null } = {}) {
  if (!facts.length) return { posts: [], usage: null, stopReason: "no facts" };
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: "user", content: factsPrompt(facts, today, section) }],
  });
  if (res.stop_reason === "refusal") return { posts: [], usage: res.usage, stopReason: "refusal" };
  const text = res.content.find(b => b.type === "text")?.text;
  if (!text) return { posts: [], usage: res.usage, stopReason: res.stop_reason };
  let parsed;
  try { parsed = JSON.parse(text); } catch { return { posts: [], usage: res.usage, stopReason: `unparseable (${res.stop_reason})` }; }
  // Checked against the facts the post CITES, so a number borrowed from an
  // uncited fact is flagged too; a post citing nothing is checked against all.
  const posts = (parsed.posts || []).map(p => {
    const used = facts.filter(f => (p.facts || []).includes(f.id));
    return { ...p, flags: checkDraft(p, used.length ? used : facts, { maxChars: p.kind === "x" ? X_MAX : 1200 }) };
  });
  return { posts, usage: res.usage, stopReason: res.stop_reason };
}

// The review email: every draft with its flags, then the facts it rests
// on, section by section. `sections` is [{ name, posts, facts, note }];
// the older single-list call ({ posts, facts }) is one unnamed section.
export function draftsEmail({ posts, facts, sections, today, site }) {
  const secs = sections || [{ name: null, posts: posts || [], facts: facts || [] }];
  const lines = [`Post drafts for ${today}. Nothing has been posted: approve, edit or skip each one.`, ""];
  let n = 0;
  for (const sec of secs) {
    if (sec.name) lines.push(`===== ${sec.name.toUpperCase()} =====`, "");
    if (sec.note) lines.push(sec.note, "");
    for (const p of sec.posts) {
      n++;
      lines.push(`--- ${n}. ${p.kind === "x" ? "X post" : "Longer post"} (${p.text.length} chars) · ${p.angle}`);
      lines.push(p.text);
      lines.push(p.flags.length ? `CHECK: ${p.flags.join("; ")}` : "Checks passed: every number is in the facts.");
      lines.push(`Facts used: ${(p.facts || []).join(", ") || "none listed"}`);
      lines.push("");
    }
    if (!sec.posts.length) lines.push(sec.name ? `No ${sec.name.toLowerCase()} drafts today.` : "No drafts today.", "");
    if (sec.facts.length) lines.push(`--- The facts${sec.name ? ` (${sec.name})` : ""}`, ...sec.facts.map(f => `${f.id}: ${f.text}${f.url ? ` (${f.url})` : ""}`), "");
  }
  lines.push(`Site: ${site}`);
  const text = lines.join("\n");
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:15px;line-height:1.5;color:#0e1220;white-space:pre-wrap">${esc(text)}</div>`;
  const all = secs.flatMap(s => s.posts);
  const flagged = all.filter(p => p.flags.length).length;
  return { subject: `Post drafts ${today}: ${all.length} ready${flagged ? `, ${flagged} flagged` : ""}`, text, html };
}
