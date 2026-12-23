// lib/xsport.js: which games the live two-book sports recorder holds.
import assert from "node:assert/strict";
import { usSlugDate, heldDates, selectXsportPairs } from "../lib/xsport.js";

assert.equal(usSlugDate("aec-nba-lal-bos-2026-12-19"), "2026-12-19");
assert.equal(usSlugDate("aec-cfb-lcdbfc25-nwst-2026-08-27"), "2026-08-27");   // digits in a college code
assert.equal(usSlugDate("aec-nba-hou-lal-2026-12-29-v2"), "2026-12-29");   // re-listed
assert.equal(usSlugDate("aec-nba-lal-bos"), null);
assert.equal(usSlugDate(null), null);

const now = Date.parse("2026-12-19T03:00:00Z");
assert.deepEqual(heldDates(now), ["2026-12-18", "2026-12-19"]);

// A fake REST: 450 .us markets (forces three pair chunks), one off-date row
// the LIKE filter let through, and pairs for some of them.
const us = [];
for (let i = 0; i < 450; i++) us.push({ id: String(1000 + i), slug: `aec-nba-t${String.fromCharCode(97 + (i % 26))}-u-2026-12-${i % 2 ? "19" : "18"}`, sport_tag: "nba" });
us.push({ id: "9", slug: "aec-nba-old-new-2026-12-01", sport_tag: "nba" });
const calls = [];
const rest = async path => {
  calls.push(path);
  if (path.startsWith("/markets?")) {
    assert.match(decodeURIComponent(path), /slug\.like\.\*-2026-12-18,slug\.like\.\*-2026-12-18-v\*,slug\.like\.\*-2026-12-19,slug\.like\.\*-2026-12-19-v\*/);
    return us;
  }
  if (path.startsWith("/pairs?")) {
    const ids = decodeURIComponent(/polymarket_id=in\.\(([^)]*)\)/.exec(path)[1]).split(",");
    assert.ok(ids.length <= 200, "chunked at 200 ids");
    assert.ok(!ids.includes("9"), "an off-date row is never asked about");
    return ids.filter(id => Number(id) % 3 === 0).map(id => ({ kalshi_id: `KXNBAGAME-X${id}`, polymarket_id: id }));
  }
  throw new Error(`unexpected ${path}`);
};
const pairs = await selectXsportPairs(rest, now);
assert.equal(calls.filter(c => c.startsWith("/pairs?")).length, 3);
assert.equal(pairs.length, us.filter(m => m.id !== "9" && Number(m.id) % 3 === 0).length);
for (const p of pairs) { assert.ok(["2026-12-18", "2026-12-19"].includes(p.date)); assert.equal(p.tag, "nba"); assert.ok(p.kalshi.startsWith("KXNBAGAME-")); }

// A failed read throws, so the recorder keeps its previous selection rather
// than reading a broken database as "no games".
await assert.rejects(selectXsportPairs(async () => { throw new Error("HTTP 500"); }, now), /HTTP 500/);

console.log("xsport: ok");
