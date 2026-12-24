// Tracked moneylines on a tied game, and any the settle job booked as a
// refund at an exchange that paid 50c a contract (lib/tracker.js
// legOutcome). Dry run unless WRITE=1. Prints counts, never who or how much.
import { db } from "../lib/serviceDb.js";
import { pageAll } from "../lib/restPage.js";
import { regradeTie } from "../lib/tracker.js";

const from = process.env.FROM, to = process.env.TO, write = process.env.WRITE === "1";
if (!Number.isFinite(Date.parse(from)) || !Number.isFinite(Date.parse(to))) { console.error("needs FROM and TO (ISO times)"); process.exit(2); }
const match = new RegExp(process.env.GAME || ".", "i");
const all = await pageAll(q => db(`/${q}`), "tracked_bets", "profile_id,id,commence,status,doc",
  `commence=gte.${encodeURIComponent(from)}&commence=lt.${encodeURIComponent(to)}`, { key: "commence", dedupeOn: "profile_id,id" });
const named = all.filter(r => match.test(`${r.doc.game} ${r.doc.event}`)), rows = named.filter(r => /^h2h(_[hqp]\d)?$/.test(r.doc.market));
console.log(`tracked bets in the window: ${all.length}; on this game: ${named.length}; on its moneyline: ${rows.length}`);
const n = new Map();
for (const { doc: d } of rows) {
  const k = `${d.kind}, ${d.legs.map((l, i) => `${l.venue}=${d.results?.[i]?.outcome ?? "-"}`).join(" + ")}, ${d.status}${d.settledBy ? ` (${d.settledBy})` : ""}`;
  n.set(k, (n.get(k) || 0) + 1);
}
for (const [k, c] of n) console.log(`  ${c} x ${k}`);
let fix = 0;
for (const r of rows) {
  const patch = regradeTie(r.doc);
  if (!patch) continue;
  fix++;
  if (write) await db(`/tracked_bets?profile_id=eq.${encodeURIComponent(r.profile_id)}&id=eq.${encodeURIComponent(r.id)}&status=eq.settled`,
    { method: "PATCH", body: { doc: { ...r.doc, ...patch }, updated_at: new Date().toISOString() }, prefer: "return=minimal" });
}
console.log(`${fix} booked as a refund and owed 50c a contract${write ? ": corrected" : " (dry run, nothing written)"}`);
