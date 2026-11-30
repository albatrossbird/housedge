// lib/marketing — the daily post drafts: facts, the checks, and the call.
// No API is called: Claude is a stand-in that returns what each case needs.
import { moverFacts, arbFacts, checkDraft, numbersIn } from "../lib/marketing/facts.js";
import { draftPosts, draftsEmail, MODEL, X_MAX } from "../lib/marketing/drafts.js";

let failed = 0;
const ok = (c, w, extra = "") => { if (c) console.log(`  ok  ${w}`); else { failed++; console.error(`FAIL ${w} ${extra}`); } };

const shaped = {
  moves: { all: [
    { venue: "kalshi", title: "Fed cuts in December?", outcome: null, price: 0.62, prev: 0.41, change: 0.21, volumeUsd: 184000, url: "https://k/1",
      also: [{ venue: "polymarket_us", price: 0.55, change: 0.12 }] },
    { venue: "polymarket", title: "Who wins the Heisman?", outcome: "A. Player", price: 0.3, prev: 0.45, change: -0.15, volumeUsd: 2400, url: "https://p/2", also: [] },
  ] },
  traded: { all: [{ venue: "polymarket_us", title: "Chiefs vs Bills", outcome: "Chiefs", price: 0.58, volumeUsd: 1250000, url: "https://u/3", also: [] }] },
};

console.log("facts");
const mf = moverFacts(shaped);
ok(mf.find(f => f.id === "move1").text === "Fed cuts in December? rose from 41% to 62% over about a day on Kalshi, with $184k traded.", "a move, in plain words", mf[0].text);
ok(/fell from 45% to 30% .* on polymarket.com, with \$2k traded/.test(mf.find(f => f.id === "move2").text), "a fall, venue named for a US reader");
ok(/\$1\.3M traded .* Polymarket US, now at 58%/.test(mf.find(f => f.id === "traded1").text), "most traded", mf.find(f => f.id === "traded1").text);
ok(/62% on Kalshi and 55% on Polymarket US, a 7-point gap/.test(mf.find(f => f.id === "gap1").text), "the cross-venue gap, the product's point");
ok(!moverFacts({ moves: { all: [{ ...shaped.moves.all[0], also: [{ venue: "polymarket_us", price: 0.61 }] }] } }).some(f => f.id === "gap1"), "a 1-point gap is not a fact worth posting");
const sum = { episodes: 14, medianRetPct: 0.6, medianOpenMin: 15, bestProfit: { profit: 6.2, stake: 1000, retPct: 0.62, game: "Lakers @ Suns" } };
const af = arbFacts(sum, "the last 24 hours");
ok(af.length === 2 && /14 arbitrage pairs .* median return of 0\.6% after fees .* about 15 minutes open/.test(af[0].text), "arb summary");
ok(/at most \$6\.2 profit on \$1000 staked/.test(af[1].text), "the best arb carries its stake");
ok(arbFacts({ episodes: 0 }, "x").length === 0, "no arbs: no fact, not a zero post");
ok(numbersIn("$1,250 and 0.6% at 15").join() === "1250,0.6,15", "numbers read as written");

console.log("checkDraft");
const facts = [...mf, ...af];
const clean = { kind: "x", text: "Fed cuts in December? went from 41% to 62% on Kalshi in about a day. Polymarket US has it at 55%.", facts: ["move1", "gap1"] };
ok(checkDraft(clean, facts).length === 0, "a draft that only uses the facts passes");
ok(checkDraft({ ...clean, text: clean.text.replace("62%", "63%") }, facts).some(f => /numbers not in the facts: 63/.test(f)), "a changed number is flagged");
ok(checkDraft({ ...clean, text: "Easy money: 62% on Kalshi" }, facts).some(f => /banned/.test(f)), "a profit promise is flagged");
ok(checkDraft({ ...clean, text: "Risk-free 62%" }, facts).some(f => /banned/.test(f)), "risk-free is flagged");
ok(checkDraft({ ...clean, text: "x".repeat(X_MAX + 1) }, facts, { maxChars: X_MAX }).some(f => /over 280/.test(f)), "too long for X is flagged");
ok(checkDraft({ ...clean, facts: ["move9"] }, facts).some(f => /do not exist: move9/.test(f)), "citing a fact that does not exist is flagged");
const arbPost = { kind: "x", text: "14 arbitrage pairs, median 0.6% after fees, about 15 minutes open.", facts: [af[0].id] };
ok(checkDraft(arbPost, facts).some(f => /past results/.test(f)), "arb figures not framed as past are flagged");
ok(checkDraft({ ...arbPost, text: `In the last 24 hours: ${arbPost.text}` }, facts).length === 0, "framed as the last 24 hours, it passes");

console.log("draftPosts");
let sent = null;
const fake = reply => ({ beta: { messages: { create: async params => { sent = params; return reply; } } } });
const reply = posts => ({ stop_reason: "end_turn", usage: { input_tokens: 900, output_tokens: 300 }, content: [{ type: "thinking", thinking: "" }, { type: "text", text: JSON.stringify({ posts }) }] });
let out = await draftPosts(facts, { client: fake(reply([clean, { ...clean, text: "Free money: 99% on Kalshi", facts: ["move1"] }])), today: "2026-11-30" });
ok(sent.model === MODEL && sent.fallbacks === "default" && sent.output_config.format.type === "json_schema" && sent.output_config.effort === "medium", "asks the current model, with fallbacks and a schema");
ok(sent.messages[0].content.includes("move1: Fed cuts in December? rose from 41% to 62%"), "the facts go in as id: sentence");
ok(out.posts.length === 2 && out.posts[0].flags.length === 0 && out.posts[1].flags.length >= 2, "each draft carries its own flags", JSON.stringify(out.posts[1].flags));
ok(checkDraft({ ...clean, facts: ["move1"] }, mf.filter(f => f.id === "move1")).some(f => /55/.test(f)), "a number from an UNCITED fact is flagged");
out = await draftPosts(facts, { client: fake({ stop_reason: "refusal", content: [], usage: {} }) });
ok(out.posts.length === 0 && out.stopReason === "refusal", "a refusal is reported, not parsed");
out = await draftPosts([], { client: fake(reply([])) });
ok(out.posts.length === 0 && out.stopReason === "no facts", "no facts: no call");

console.log("email");
const mail = draftsEmail({ posts: [{ ...clean, angle: "a", flags: [] }, { ...clean, angle: "b", flags: ["banned phrase: x"] }], facts, today: "2026-11-30", site: "https://marketslap.com" });
ok(mail.subject === "Post drafts 2026-11-30: 2 ready, 1 flagged", "subject counts the flagged ones", mail.subject);
ok(/Nothing has been posted/.test(mail.text) && /CHECK: banned phrase/.test(mail.text) && /move1: Fed cuts/.test(mail.text), "says nothing was posted, shows flags and the facts");
ok(!/<script/.test(draftsEmail({ posts: [{ ...clean, text: "<script>x</script>", angle: "", flags: [] }], facts, today: "t", site: "s" }).html), "html is escaped");

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log("\nall passed");
