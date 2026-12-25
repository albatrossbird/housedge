// The price refresh, driven end to end against a fake Supabase and fake venues.
//
// It reads the paired markets still open and nothing else (2026-12-25). What
// that must never cost is a card whose price stops moving with nothing to say
// so: each way a market can be lost is driven here, and so is the exit code
// the box and the workflow read.
//
// `node scripts/refresh-job.test.mjs --run` is the same fake world with the
// real script run inside it, once per scenario, in a child process.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

process.env.SUPABASE_URL = "http://db.test";
process.env.SUPABASE_ANON_KEY = "anon";

const DAY = 86400e3, now = Date.now(), iso = ms => new Date(ms).toISOString();
const OLD = Math.floor(now / 1000) - 9000;   // every stored price: 2.5 hours old

// A Kalshi market as /markets?tickers= returns it.
const live = (ticker, over = {}) => ({ ticker, status: "active", result: "", close_time: iso(now + 30 * DAY), volume_fp: "1200.00", volume_24h_fp: "30.00",
  yes_bid_dollars: "0.4100", yes_ask_dollars: "0.4300", no_bid_dollars: "0.5700", no_ask_dollars: "0.5900", yes_bid_size_fp: "120.00", yes_ask_size_fp: "85.00", ...over });

// `world` is what the venues say; `rows` is the markets table.
function makeWorld(over = {}) {
  const w = {
    pairs: [], rows: new Map(), kalshi: new Map(), com: new Map(), us: new Map(), calls: { kalshi: [], com: [], us: [], close: 0, write: [] },
    failKalshi: () => null, failClose: false, failPairsAfter: Infinity, failUs: false, ...over,
  };
  w.add = (kalshiId, polyId, { closeTime = iso(now + 30 * DAY), market = live(kalshiId) } = {}) => {
    w.pairs.push({ id: w.pairs.length + 1, kalshi_id: kalshiId, polymarket_id: polyId });
    if (!w.rows.has(kalshiId)) w.rows.set(kalshiId, { id: kalshiId, platform: "kalshi", title: kalshiId, yes_price: 0.2, bid: 0.19, ask: 0.2, close_time: closeTime, updated_at: OLD });
    if (market) w.kalshi.set(kalshiId, market);
    const us = /^[a-z]/.test(polyId);
    w.rows.set(polyId, { id: polyId, platform: us ? "polymarket_us" : "polymarket", title: polyId, yes_price: 0.2, bid: 0.19, ask: 0.21, updated_at: OLD });
    if (us) w.us.set(polyId, { bids: [[0.40, 900]], offers: [[0.42, 700]] });
    else w.com.set(polyId, { id: polyId, outcomePrices: '["0.41","0.59"]', bestBid: 0.40, bestAsk: 0.42, volumeNum: 5000, feesEnabled: true, feeSchedule: { rate: 0.05 } });
    return w;
  };
  return w;
}

const reply = (status, body, headers = {}) => new Response(body === undefined ? "" : JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
function fakeFetch(w) {
  return async (url, opts = {}) => {
    const u = new URL(String(url)), q = u.searchParams;
    if (u.host === "db.test") {
      const table = u.pathname.split("/").pop();
      if (table === "pairs") {
        const after = Number((q.get("id") || "gt.0").slice(3));
        if (after >= w.failPairsAfter) return reply(500, { message: "statement timeout" });
        return reply(200, w.pairs.filter(p => p.id > after).slice(0, Number(q.get("limit"))));
      }
      if (opts.method === "POST") {
        for (const r of JSON.parse(opts.body)) { w.calls.write.push(r.id); w.rows.set(r.id, { ...w.rows.get(r.id), ...r }); }
        return reply(201);
      }
      if (q.get("order") === "updated_at.desc") return reply(200, [{ updated_at: Math.max(...[...w.rows.values()].map(r => r.updated_at)) }]);
      const ids = q.get("id").slice(4, -1).split(",");
      if (q.get("select") === "id,close_time") { w.calls.close++; if (w.failClose) return reply(500, { message: "statement timeout" }); }
      const cols = q.get("select").split(",");
      return reply(200, ids.filter(i => w.rows.has(i)).map(i => Object.fromEntries(cols.map(c => [c, w.rows.get(i)[c] ?? null]))));
    }
    if (u.host === "api.elections.kalshi.com") {
      if (!q.has("tickers")) throw new Error(`a Kalshi read that names no ticker: ${u.search}`);
      const t = q.get("tickers").split(","); w.calls.kalshi.push(t);
      const bad = w.failKalshi(t); if (bad) return reply(bad, {}, { "retry-after": "0" });
      return reply(200, { cursor: "", markets: t.filter(x => w.kalshi.has(x)).slice(0, Number(q.get("limit"))).map(x => w.kalshi.get(x)) });
    }
    if (u.host === "gamma-api.polymarket.com") {
      const ids = q.getAll("id"); w.calls.com.push(...ids);
      return reply(200, ids.filter(i => w.com.has(i)).slice(0, Number(q.get("limit") || 20)).map(i => w.com.get(i)));
    }
    if (u.host === "gateway.polymarket.us") {
      const slug = decodeURIComponent(u.pathname.match(/\/markets\/([^/]+)\/book$/)[1]); w.calls.us.push(slug);
      if (w.failUs) return reply(400, {});
      const b = w.us.get(slug), lv = ([p, s]) => ({ px: { value: String(p), currency: "USD" }, qty: String(s) });
      return b ? reply(200, { marketData: { bids: b.bids.map(lv), offers: b.offers.map(lv), state: "MARKET_STATE_OPEN" } }) : reply(404, {});
    }
    throw new Error(`unexpected request: ${u.host}`);
  };
}
// Waits are the job's own back-off: keep their order, not their length.
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (f, ms, ...a) => realTimeout(f, Math.min(ms ?? 0, 1), ...a);

// ── the scenarios the exit code is read for ──
const SCENARIOS = {
  healthy: { exit: 0, make: () => makeWorld().add("KXA-26DEC-1", "111").add("KXB-26DEC-1", "aec-nfl-a-b-2026-12-28") },
  "a market closed since the last run": { exit: 0, say: /closed on Kalshi, hidden from the site: KXA-26DEC-1 finalized\/yes/,
    make: () => makeWorld().add("KXA-26DEC-1", "111", { market: live("KXA-26DEC-1", { status: "finalized", result: "yes", close_time: iso(now - DAY) }) }).add("KXB-26DEC-1", "222") },
  "a paused market": { exit: 0, say: /::warning::paired market not trading and not closed: KXA-26DEC-1 inactive/,
    make: () => makeWorld().add("KXA-26DEC-1", "111", { market: live("KXA-26DEC-1", { status: "inactive" }) }).add("KXB-26DEC-1", "222") },
  "a ticker Kalshi does not know": { exit: 0, say: /::warning::paired ticker unknown to Kalshi: KXA-26DEC-1/,
    make: () => makeWorld().add("KXA-26DEC-1", "111", { market: null }).add("KXB-26DEC-1", "222") },
  "Kalshi never answers": { exit: 1, say: /::error::Kalshi never answered for 2 markets \(.*HTTP 503.*\): KXA-26DEC-1, KXB-26DEC-1/,
    make: () => makeWorld({ failKalshi: () => 503 }).add("KXA-26DEC-1", "111").add("KXB-26DEC-1", "222") },
  "a trading market with no price": { exit: 1, say: /::error::trading on Kalshi, but the answer had no price: KXA-26DEC-1/,
    make: () => makeWorld().add("KXA-26DEC-1", "111", { market: live("KXA-26DEC-1", { yes_ask_dollars: undefined }) }).add("KXB-26DEC-1", "222") },
  "Kalshi renames its trading status": { exit: 1, say: /^(?=[^]*::error::asked Kalshi about 1 markets, priced 0 and wrote 0)(?=[^]*not trading and not closed: KXA-26DEC-1 trading)/,
    make: () => makeWorld().add("KXA-26DEC-1", "111", { market: live("KXA-26DEC-1", { status: "trading" }) }) },
  "polymarket.com answers with nothing": { exit: 1, say: /::error::asked polymarket\.com about 1 markets, priced 0 and wrote 0/,
    make: () => { const w = makeWorld().add("KXA-26DEC-1", "111"); w.com.clear(); return w; } },
  "every US book read fails": { exit: 1, say: /::error::asked Polymarket US about 1 markets, priced 0 and wrote 1/,
    make: () => makeWorld({ failUs: true }).add("KXA-26DEC-1", "aec-nfl-a-b-2026-12-28") },
  "nothing open at all": { exit: 1, say: /::error::no open pair to read a price for/,
    make: () => makeWorld().add("KXA-26DEC-1", "111", { closeTime: iso(now - DAY) }) },
  "the pairs read stops partway": { exit: 1, say: /::error::the pairs read stopped partway/,
    make: () => { const w = makeWorld({ failPairsAfter: 1000 }); for (let i = 0; i < 1001; i++) w.add(`KXA-${i}-1`, String(1000 + i), { closeTime: i < 3 ? undefined : iso(now - DAY) }); return w; } },
  "the pairs read fails": { exit: 1, say: /::error::refresh threw: could not read pairs/, make: () => makeWorld({ failPairsAfter: 0 }).add("KXA-26DEC-1", "111") },
};
if (process.argv[2] === "--run") {
  globalThis.fetch = fakeFetch(SCENARIOS[process.argv[3]].make());
  await import("./refresh-prices.mjs");   // exits by itself
}

const { runRefresh } = await import("../lib/refreshPrices.js");
let bad = 0;
const ok = (c, w, x = "") => { if (c) console.log(`  ok  ${w}`); else { bad++; console.error(`FAIL ${w}  ${x}`); } };
const run = async (w, opts = {}) => { globalThis.fetch = fakeFetch(w); return runRefresh({ ifStale: 0, ...opts }); };

console.log("only the pairs a card can show are read");
{
  const w = makeWorld()
    .add("KXA-26DEC-1", "111").add("KXA-26DEC-1", "tec-a-2026-12-31")         // one market, both Polymarket venues
    .add("SENATEAR-28-R", "222")                                              // an old series with no KX prefix
    .add("KXTRUMPRESIGN", "333")                                              // a market whose ticker is its series
    .add("KXDONE-26SEP-1", "444", { closeTime: iso(now - 90 * DAY) }).add("KXDONE-26SEP-1", "tec-done-2026-09-16", { closeTime: iso(now - 90 * DAY) })
    .add("KXNOCLOSE-1", "555", { closeTime: null });                          // stored without a close time
  const r = await run(w);
  ok(w.calls.kalshi.flat().sort().join() === "KXA-26DEC-1,KXNOCLOSE-1,KXTRUMPRESIGN,SENATEAR-28-R", "Kalshi is asked for the open ones by ticker, each once", w.calls.kalshi.flat().join());
  ok(w.calls.com.sort().join() === "111,222,333,555" && w.calls.us.join() === "tec-a-2026-12-31", "...and the Polymarket side of those, not of the closed one", `${w.calls.com} | ${w.calls.us}`);
  ok(r.kalshiAsked === 4 && r.kalshiUpdated === 4 && r.kalshiAlreadyClosed === 1 && r.polyAsked === 4 && r.polyUpdated === 4 && r.polyUsUpdated === 1, "the counts say so", JSON.stringify(r));
  const k = w.rows.get("KXA-26DEC-1");
  ok(k.bid === 0.41 && k.ask === 0.43 && k.no_bid === 0.57 && k.no_ask === 0.59 && k.bid_size === 120 && k.ask_size === 85 && k.yes_price === 0.43 && k.volume === 1200, "a price is both books, the sizes, and the total volume", JSON.stringify(k));
  ok(k.updated_at > OLD + 8000 && k.title === "KXA-26DEC-1" && k.platform === "kalshi", "with a fresh age, and the rest of the row kept");
  ok(w.rows.get("KXDONE-26SEP-1").updated_at === OLD && w.rows.get("444").updated_at === OLD, "a closed pair is left exactly as it was");
  ok(w.rows.get("tec-a-2026-12-31").bid_size === 900 && w.rows.get("tec-a-2026-12-31").ask === 0.42, "the US book still writes its sizes");
}

console.log("\na market that stopped trading since the last run");
{
  const w = makeWorld().add("FEDHIKE-26DEC31", "111", { closeTime: iso(now + 7 * DAY), market: live("FEDHIKE-26DEC31", { status: "finalized", result: "yes", close_time: iso(now - DAY), yes_ask_dollars: "1.0000" }) }).add("KXB-1", "222");
  const r = await run(w), k = w.rows.get("FEDHIKE-26DEC31");
  ok(Date.parse(k.close_time) === Math.floor((now - DAY) / 1000) * 1000 || Date.parse(k.close_time) === now - DAY, "its real close time is written, which takes it off the site", k.close_time);
  ok(k.ask === 0.2 && k.updated_at === OLD, "never its settled price, and never a fresh age", JSON.stringify(k));
  ok(r.kalshiClosed === 1 && /^FEDHIKE-26DEC31 finalized\/yes closed /.test(r.kalshiClosedIds[0]) && r.kalshiClosedWritten === 1, "named");
  w.calls.kalshi.length = 0; await run(w);
  ok(!w.calls.kalshi.flat().includes("FEDHIKE-26DEC31"), "the next run does not ask again");
}

console.log("\nevery market asked about has a reason, whatever Kalshi says");
{
  const w = makeWorld()
    .add("KXPRICED-1", "1").add("KXCLOSED-1", "2", { market: live("KXCLOSED-1", { status: "closed" }) }).add("KXPAUSED-1", "3", { market: live("KXPAUSED-1", { status: "inactive" }) })
    .add("KXSOON-1", "4", { market: live("KXSOON-1", { status: "initialized" }) }).add("KXGONE-1", "5", { market: null }).add("KXBARE-1", "6", { market: live("KXBARE-1", { yes_ask_dollars: "" }) });
  const r = await run(w);
  ok(r.kalshiUpdated === 1 && r.kalshiClosed === 1 && r.kalshiNotTrading.join() === "KXPAUSED-1 inactive,KXSOON-1 initialized" && r.kalshiUnknown.join() === "KXGONE-1" && r.kalshiNoPrice.join() === "KXBARE-1" && r.kalshiFailed === 0, "one of each, named", JSON.stringify(r));
  ok(r.kalshiAsked === r.kalshiUpdated + r.kalshiClosed + r.kalshiNotTrading.length + r.kalshiUnknown.length + r.kalshiNoPrice.length + r.kalshiFailed + r.kalshiNotStored, "and they add up to what was asked");
  ok(["KXPAUSED-1", "KXSOON-1", "KXGONE-1", "KXBARE-1"].every(id => w.rows.get(id).ask === 0.2 && w.rows.get(id).updated_at === OLD), "none of those four looks freshly priced");
}
{
  // The only Kalshi read there is, so a word it does not know must not empty the site.
  const w = makeWorld(), end = iso(now + 9 * DAY);
  for (let i = 0; i < 5; i++) w.add(`KX${i}-1`, String(i + 1), { closeTime: end, market: live(`KX${i}-1`, { status: "trading" }) });
  const r = await run(w);
  ok(r.kalshiClosed === 0 && r.kalshiNotTrading.length === 5 && [0, 1, 2, 3, 4].every(i => w.rows.get(`KX${i}-1`).close_time === end), "a renamed status closes nothing", JSON.stringify(r.kalshiClosedIds));
}

console.log("\nwhen a read fails");
{
  const w = makeWorld({ failKalshi: t => (t.includes("KX150-1") ? 429 : null) });
  for (let i = 0; i < 230; i++) w.add(`KX${i}-1`, String(5000 + i));
  const r = await run(w);
  ok(w.calls.kalshi.every(t => t.length <= 100) && new Set(w.calls.kalshi.flat()).size === 230, "Kalshi is asked 100 at a time, for all of them");
  ok(w.calls.kalshi.filter(t => t.includes("KX150-1")).length === 5, "a throttled hundred is tried five times", w.calls.kalshi.filter(t => t.includes("KX150-1")).length);
  ok(r.kalshiFailed === 100 && r.kalshiFailedIds.includes("KX100-1") && /HTTP 429/.test(r.kalshiErrors[0]) && !r.kalshiUnknown.length, "then named as not answered, never as unknown", JSON.stringify(r.kalshiErrors));
  ok(r.kalshiUpdated === 130 && r.polyUpdated === 230, "and everything else is still written", `${r.kalshiUpdated} ${r.polyUpdated}`);
}
{
  const w = makeWorld({ failClose: true }).add("KXA-1", "111").add("KXDONE-1", "222", { closeTime: iso(now - DAY), market: live("KXDONE-1", { status: "finalized", close_time: iso(now - DAY) }) });
  const r = await run(w);
  ok(w.calls.kalshi.flat().length === 2 && r.closeTimeErrors.length === 1 && r.kalshiUpdated === 1, "close times that cannot be read: ask about everything, and say so", JSON.stringify(r));
}
{
  const w = makeWorld(); for (let i = 0; i < 450; i++) w.add(`KX${i}-1`, String(5000 + i), { closeTime: i < 449 ? iso(now - DAY) : undefined });
  await run(w);
  ok(w.calls.close === 3 && w.calls.kalshi.flat().join() === "KX449-1", "close times are read 200 at a time, and the last one counts", `${w.calls.close} ${w.calls.kalshi.flat()}`);
}

console.log("\nthe cooldown");
{
  const w = makeWorld().add("KXA-1", "111"); w.rows.get("111").updated_at = Math.floor(now / 1000) - 60;
  const r = await run(w, { ifStale: 180 });
  ok(r.skipped === true && !w.calls.kalshi.length && !w.calls.write.length, "prices a minute old: nothing is read");
  ok(!(await run(w, { ifStale: 30 })).skipped && w.calls.write.length > 0, "older than asked for: read");
}

console.log("\nthe script's exit code, which is all the box and the workflow see");
const self = fileURLToPath(import.meta.url);
for (const [name, s] of Object.entries(SCENARIOS)) {
  const c = spawnSync(process.execPath, [self, "--run", name], { encoding: "utf8", env: { ...process.env, NODE_NO_WARNINGS: "1" } }), out = c.stdout + c.stderr;
  ok(c.status === s.exit && (!s.say || s.say.test(out)), `${name}: exit ${s.exit}`, `got ${c.status}\n${out.slice(-600)}`);
}

if (bad) { console.error(`\n${bad} failed`); process.exit(1); }
console.log("\nall ok");
