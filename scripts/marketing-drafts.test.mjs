// lib/marketing — the daily post drafts: facts, the checks, and the call.
// No API is called: Claude is a stand-in that returns what each case needs.
import { moverFacts, arbFacts, checkDraft, numbersIn, sportsFacts, freshMoverRows, postableRows, MOVERS_MAX_AGE_S } from "../lib/marketing/facts.js";
import { draftPosts, draftsEmail, MODEL, X_MAX, SYSTEM } from "../lib/marketing/drafts.js";
import { gatherFacts } from "../pages/api/marketing/drafts.js";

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
{
  // 2026-12-20: Green Bay 89% on Kalshi against Miami's 12% on .us, "a
  // 77-point gap". Over 15 points is a fault, never a fact; the next real
  // gap is used instead.
  const r = { ...shaped.moves.all[0], price: 0.89, also: [{ venue: "polymarket_us", price: 0.12 }] };
  const r2 = { ...shaped.moves.all[0], price: 0.5, also: [{ venue: "polymarket_us", price: 0.44 }] };
  ok(!moverFacts({ moves: { all: [r] } }).some(f => f.id === "gap1"), "a 77-point gap is not a fact (the card's 15-point rule)");
  const g = moverFacts({ moves: { all: [r, r2] } }).find(f => f.id === "gap1");
  ok(g && /6-point gap/.test(g.text), "the biggest plausible gap is used instead", JSON.stringify(g));
  ok(moverFacts({ moves: { all: [{ ...r2, price: 0.6, also: [{ venue: "polymarket_us", price: 0.45 }] }] } }).some(f => f.id === "gap1"), "exactly 15 points is still allowed, as on the card");
}
const sum = { episodes: 14, medianRetPct: 0.6, medianOpenMin: 15, bestProfit: { profit: 6.2, stake: 1000, retPct: 0.62, game: "Lakers @ Suns" } };
const af = arbFacts(sum, "the last 24 hours");
ok(af.length === 1 && af[0].text === "In the last 24 hours, the scanner found 14 arbitrage pairs across sportsbooks and exchanges, open a median of about 15 minutes.", "arb summary", af[0]?.text);
ok(!/return|0\.6|%/.test(af[0].text), "no return in the arb facts (owner, 2026-12-21)");
{
  // 2026-12-23: traded1 was a 15-minute Bitcoin market.
  const now = Date.parse("2026-12-23T12:07:00Z"), inH = h => new Date(now + h * 3600e3).toISOString();
  const row = (id, category, closes_at, list = "traded") => ({ list, category, closes_at, market_id: id, venue: "kalshi", title: id, price: 0.5, prev: 0.4, volume_usd: 9000, also: [], updated_at: inH(0) });
  const kept = postableRows([row("btc15", "crypto", inH(0.2)), row("cpi", "economics", inH(5)), row("fed", "economics", inH(24 * 30)), row("open-ended", "politics", null),
    row("tonight", "sports", inH(12)), row("finished", "sports", inH(-3)), row("move", "crypto", inH(2), "moves")], now).map(r => r.market_id);
  ok(kept.join() === "fed,open-ended,tonight,move", "most traded: nothing ending within a day but tonight's games", kept.join());
}
ok(!af.some(f => /Lakers|6\.2/.test(f.text)), "trends only: no fact names a single arb, its game or its profit");
ok(/Trends and line movement only/.test(SYSTEM) && /never name a price to take/.test(SYSTEM), "the drafting rules carry the trends-only rule");
{
  const big = arbFacts({ ...sum, episodes: 25278 }, "the last 7 days");
  ok(/found 25,278 arbitrage pairs/.test(big[0].text), "a count over 999 has its comma", big[0].text);
  const post = t => checkDraft({ kind: "x", text: t, facts: [big[0].id] }, big);
  ok(post("In the last 7 days: 25,278 arbitrage pairs.").length === 0, "a draft quoting it with the comma passes");
  ok(post("In the last 7 days: 25,279 arbitrage pairs.").some(f => /25279/.test(f)), "a changed count is still flagged");
  const m = moverFacts({ traded: { all: [{ ...shaped.traded.all[0], volumeUsd: 999700 }] } });
  ok(/\$1\.0M traded/.test(m[0].text), "just under a million is $1.0M, not $1000k", m[0].text);
}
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
const arbPost = { kind: "x", text: "14 arbitrage pairs, open a median of about 15 minutes.", facts: [af[0].id] };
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

console.log("sports facts (the scanner's facts.json)");
const NOW = Date.parse("2026-12-05T11:30:00Z");
const fj = { generatedAt: "2026-12-05T10:40:00Z", period: { from: "2026-12-04T05:00:00Z", to: "2026-12-05T05:00:00Z" }, facts: [
  { id: "sl1", kind: "slate", sport: "NFL", text: "Sunday's 12 NFL games: the US sportsbooks disagree most on Detroit Lions @ Atlanta Falcons, where the spread ran from Detroit Lions -6.5 at FanDuel to Detroit Lions -5.5 at bet365 this afternoon.", url: null },
  { id: "mt1", kind: "move_timing", sport: "NFL", text: "Of the movement in the US sportsbooks' median spreads on Sunday's 4 NFL games from 2 days out to kickoff, 67% came\nin the last 3 hours.", url: "javascript:alert(1)" },
  { id: "x1", kind: "best_arb", sport: "NFL", text: "The best arb yesterday was 3.1% on some game at two books.", url: null },
  { id: "../bad", kind: "line_move", sport: "NFL", text: "A fact with an id that is not an id at all, so it goes.", url: null },
  { id: "sl1", kind: "slate", sport: "NFL", text: "A second fact reusing the id sl1, which would make citations ambiguous.", url: null },
  { id: "bb1", kind: "promo_value", sport: "NBA", text: "On the 11 NBA games on Monday, a $100 bonus bet converts to about $72 in cash at FanDuel, $70 at Bally Bet and $62 at bet365 this morning: for each sportsbook, the median across games of each game's best game line priced between 2-to-1 and 5-to-1, hedged on the other side.", url: null },
] };
const sf = sportsFacts(fj, NOW);
ok(sf.facts.length === 3 && sf.facts[0].id === "s_sl1" && sf.facts[0].kind === "sports:slate", "known kinds pass, ids prefixed", JSON.stringify(sf.facts.map(f => f.id)));
ok(sf.facts[2].id === "s_bb1" && sf.facts[2].kind === "sports:promo_value" && sf.facts[2].url === "https://marketslap.com/bonus-bet-calculator", "promo_value (Thursdays) passes and links the free calculator when the scanner sends no url", JSON.stringify(sf.facts[2]));
ok(sf.dropped === 3, "unknown kind, bad id and duplicate id are dropped and counted", String(sf.dropped));
ok(!sf.facts.some(f => /best arb/.test(f.text)), "a kind not on the list (e.g. a specific arb) never reaches a draft");
ok(sf.facts[1].url === null && !/\n/.test(sf.facts[1].text), "non-https links dropped, text kept to one line");
let threw2 = null; try { sportsFacts({ ...fj, generatedAt: "2026-12-03T10:40:00Z" }, NOW); } catch (e) { threw2 = e.message; }
ok(/stale/.test(threw2 || ""), "a file built over 30 hours ago is refused, not drafted again");
threw2 = null; try { sportsFacts({ rows: [] }, NOW); } catch (e) { threw2 = e.message; }
ok(/not a facts file/.test(threw2 || ""), "a body that is not a facts file is an error, not a quiet day");
const spPost = { kind: "x", text: "Sunday's 12 NFL games: the books disagree most on Lions @ Falcons, from -6.5 at FanDuel to -5.5 at bet365.", facts: ["s_sl1"] };
ok(checkDraft(spPost, sf.facts).length === 0, "a sports draft quoting the fact's numbers passes");
ok(checkDraft({ ...spPost, text: spPost.text.replace("-5.5", "-4.5") }, sf.facts).some(f => /4\.5/.test(f)), "a sports number not in the fact is flagged");

console.log("gatherFacts: two sections, and a broken scanner file is named");
const env2 = { SUPABASE_URL: "https://db.test", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "sb_secret_x", SPORTS_FACTS_URL: "https://board.test/facts.json", SPORTS_BOARD_TOKEN: "tok" };
let factsAuth = null;
const routeFetch = body => async (url, init = {}) => {
  const u = String(url);
  if (u.includes("facts.json")) { factsAuth = init.headers?.authorization; return body; }
  if (u.includes("/movers")) return new Response(JSON.stringify([]), { status: 200 });
  return new Response(JSON.stringify([]), { status: 200 });
};
globalThis.fetch = routeFetch(null);
let g = await gatherFacts({ env: env2, now: NOW, fetchImpl: routeFetch(new Response(JSON.stringify(fj), { status: 200 })) });
ok(g.sections.sports.some(f => f.id === "s_sl1") && g.sections.prediction.every(f => !f.id.startsWith("s_")), "scanner facts go to Sports, movers to Prediction markets");
ok(factsAuth === "Bearer tok", "facts.json is read with the board's bearer token");
g = await gatherFacts({ env: env2, now: NOW, fetchImpl: routeFetch(new Response("nope", { status: 401 })) });
ok(g.sections.sports.length === 0 && g.warnings.some(w => /sports facts: HTTP 401/.test(w)), "a failed read is a named warning, not a silent empty section");
g = await gatherFacts({ env: { ...env2, SPORTS_FACTS_URL: "" }, now: NOW, fetchImpl: routeFetch(null) });
ok(!g.warnings.some(w => /sports facts/.test(w)), "without SPORTS_FACTS_URL the scanner is not asked at all");

console.log("stale movers rows are left out, by venue, and named");
{
  const fresh = new Date(NOW - 20 * 60e3).toISOString(), old = new Date(NOW - 5 * 86400e3).toISOString();
  const rows = [{ venue: "kalshi", updated_at: fresh, id: "a" }, { venue: "polymarket", updated_at: old, id: "b" }, { venue: "polymarket", updated_at: old, id: "c" }];
  const fr = freshMoverRows(rows, NOW);
  ok(fr.rows.map(r => r.id).join() === "a" && fr.staleVenues.length === 1 && fr.staleVenues[0].venue === "polymarket" && fr.staleVenues[0].hours === 120,
    "a venue whose newest write is past the budget is dropped whole and named with its age", JSON.stringify(fr));
  ok(freshMoverRows([{ venue: "kalshi", updated_at: new Date(NOW - (MOVERS_MAX_AGE_S - 60) * 1000).toISOString() }], NOW).rows.length === 1, "just inside the budget is kept");
  const moverFetch = async url => (String(url).includes("/movers") ? new Response(JSON.stringify(rows), { status: 200 }) : new Response("[]", { status: 200 }));
  const gm = await gatherFacts({ env: { ...env2, SPORTS_FACTS_URL: "" }, now: NOW, fetchImpl: moverFetch });
  ok(gm.warnings.some(w => /movers: polymarket last written 120h ago, left out/.test(w)), "gatherFacts names the stale venue in the email's warnings", JSON.stringify(gm.warnings));
}

console.log("the arb log is paged past PostgREST's 1000-row cap");
{
  // A fake that behaves like PostgREST: at most 1000 rows whatever `limit`
  // says, ordered, every first_seen filter ANDed. 2,500 episodes over the
  // week, 25 per scan (one scan opens many episodes at the same first_seen).
  const eps = [];
  for (let i = 0; i < 2500; i++) {
    const t = new Date(NOW - 6.9 * 86400e3 + Math.floor(i / 25) * (6.8 * 86400e3 / 100)).toISOString();
    eps.push({ id: i + 1, first_seen: t, last_seen: t, ret_max: 0.005 + (i % 10) / 1000, max_profit: 1, max_stake: 200, venues: ["kalshi"], sport: "nba", game: "g" });
  }
  const capped = async url => {
    const u = new URL(String(url));
    if (u.pathname.endsWith("/arb_scans")) return new Response(JSON.stringify([{ scanned_at: new Date(NOW - 7 * 86400e3).toISOString() }]), { status: 200 });
    if (!u.pathname.endsWith("/arb_episodes")) return new Response("[]", { status: 200 });
    let rows = eps.slice();
    for (const c of u.searchParams.getAll("first_seen")) {
      const [op, v] = [c.slice(0, c.indexOf(".")), c.slice(c.indexOf(".") + 1)];
      rows = rows.filter(r => (op === "gte" ? r.first_seen >= v : op === "gt" ? r.first_seen > v : true));
    }
    rows.sort((a, b) => (a.first_seen < b.first_seen ? -1 : a.first_seen > b.first_seen ? 1 : a.id - b.id));
    return new Response(JSON.stringify(rows.slice(0, Math.min(Number(u.searchParams.get("limit") || 1000), 1000))), { status: 200 });
  };
  globalThis.fetch = capped;
  const ga = await gatherFacts({ env: { ...env2, SPORTS_FACTS_URL: "" }, now: NOW, fetchImpl: capped });
  const week = ga.sections.sports.find(x => x.id === "arbs_thelast7days"), day = ga.sections.sports.find(x => x.id === "arbs_thelast24hours");
  ok(week && /found 2,500 arbitrage pairs/.test(week.text), "the week counts all 2,500 episodes, not the first 1000", JSON.stringify({ week, w: ga.warnings }));
  const dayN = eps.filter(e => Date.parse(e.first_seen) >= NOW - 86400e3).length;
  ok(day && new RegExp(`found ${dayN} arbitrage`).test(day.text), `the last 24 hours counts its ${dayN} episodes (the newest, which an oldest-first capped read cut)`, JSON.stringify(day));
}

console.log("two-section email");
const m2 = draftsEmail({ sections: [
  { name: "Sports", posts: [{ ...spPost, angle: "a", flags: [] }], facts: sf.facts, note: null },
  { name: "Prediction markets", posts: [], facts: [], note: "Note: movers: HTTP 500" },
], today: "2026-12-05", site: "https://marketslap.com" });
ok(/===== SPORTS =====[\s\S]*===== PREDICTION MARKETS =====/.test(m2.text), "Sports first, then Prediction markets");
ok(/No prediction markets drafts today/.test(m2.text) && /movers: HTTP 500/.test(m2.text), "an empty section says so, with why");
ok(m2.subject === "Post drafts 2026-12-05: 1 ready", "subject counts every section", m2.subject);
let sent2 = null;
await draftPosts(sf.facts, { section: "sports", client: { beta: { messages: { create: async p => { sent2 = p; return { stop_reason: "end_turn", content: [{ type: "text", text: "{\"posts\":[]}" }] }; } } } } });
ok(/SPORTS section/.test(sent2.messages[0].content), "each section is drafted with its own brief");

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log("\nall passed");
