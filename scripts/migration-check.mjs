// Which hand-run migrations has the database had? Supabase keeps no record
// of SQL run in the dashboard editor, so this probes what each one made:
// a table, a column, or (0038) a widened check. Service role, writes
// nothing: the 0038 probe is an insert that fails either way, and which
// error it fails with is the answer (a CHECK runs before the foreign key).
// Indexes (0030) cannot be seen through PostgREST and are not checked.
//   node scripts/migration-check.mjs
const URL = String(process.env.SUPABASE_URL || "").replace(/\/+$/, ""), KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY) { console.error("needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"); process.exit(2); }
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const read = async path => { const r = await fetch(`${URL}/rest/v1${path}`, { headers: H }); return { ok: r.ok, status: r.status, body: (await r.text()).slice(0, 160) }; };
const has = async (table, col = "*") => (await read(`/${table}?select=${col}&limit=0`)).ok;

const checks = [
  ["0031", "paper_trades table", () => has("paper_trades")],
  ["0032", "m15_settlements table", () => has("m15_settlements")],
  ["0033", "profiles and affiliates tables", async () => (await has("profiles")) && (await has("affiliates"))],
  ["0034", "payments table", () => has("payments")],
  ["0035", "movers and mover_history tables", async () => (await has("movers")) && (await has("mover_history"))],
  ["0036", "arb_scans and arb_episodes tables", async () => (await has("arb_scans")) && (await has("arb_episodes"))],
  ["0037", "tracked_bets table", () => has("tracked_bets")],
  ["0038", "tracked_bets accepts promo- ids", async () => {
    const r = await fetch(`${URL}/rest/v1/tracked_bets`, { method: "POST", headers: { ...H, Prefer: "return=minimal" },
      body: JSON.stringify([{ profile_id: "00000000-0000-0000-0000-000000000000", id: "promo-migrationcheck", doc: {} }]) });
    const t = await r.text();
    if (r.ok) return "UNEXPECTED: the probe row was written";
    if (/23503/.test(t)) return true;          // got past the CHECK to the foreign key
    if (/23514/.test(t)) return false;         // the old check refused the promo- id
    return `unclear: HTTP ${r.status} ${t.slice(0, 120)}`;
  }],
  ["0039", "profiles.board_prefs column", () => has("profiles", "board_prefs")],
];

let last = null;
for (const [m, what, probe] of checks) {
  let v; try { v = await probe(); } catch (e) { v = `error: ${e.message}`; }
  console.log(`${m}  ${v === true ? "RUN    " : v === false ? "NOT RUN" : "?      "}  ${what}${typeof v === "string" ? `  (${v})` : ""}`);
  if (v === true) last = m;
}
console.log(`\nLatest migration whose effect is present: ${last ?? "none of these"}. 0030 (indexes only) cannot be checked here.`);
