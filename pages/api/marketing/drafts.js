// /api/marketing/drafts — the daily post drafts, emailed for review.
//
// Run once a day by Vercel's cron (vercel.json). Gathers the day's facts
// from the movers lists and the arb log, has Claude draft posts from them
// (lib/marketing/drafts.js), checks every draft, and emails the lot to
// MARKETING_EMAIL_TO (default: the support address in lib/legal.js).
//
// It POSTS NOTHING ANYWHERE. A person reads the email and decides.
//
//   ?dry=1   build and return the drafts as JSON, send no email
//
// Needs CRON_SECRET (refuses to run without it): it spends Anthropic
// credits, a few cents a run, and sends email. By hand:
//   /api/marketing/drafts?dry=1&key=<CRON_SECRET>
import { cronAuthorized } from "../../../lib/cronAuth.js";
import { authHeaders } from "../../../lib/supabaseHeaders.js";
import { shapeMovers } from "../../../lib/movers.js";
import { summarize } from "../../../lib/arbLog.js";
import { moverFacts, arbFacts } from "../../../lib/marketing/facts.js";
import { draftPosts, draftsEmail } from "../../../lib/marketing/drafts.js";
import { sendEmail } from "../../../lib/billing/notice.js";
import { LEGAL } from "../../../lib/legal.js";
import { db } from "../../../lib/serviceDb.js";

export const config = { maxDuration: 300 };

const DAY = 86400e3;

export async function gatherFacts({ env = process.env, now = Date.now() } = {}) {
  const warnings = [];
  let facts = [];
  try {
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/movers?select=*&limit=5000`, { headers: authHeaders(env.SUPABASE_ANON_KEY), signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    facts = facts.concat(moverFacts(shapeMovers(await r.json(), now)));
  } catch (e) { warnings.push(`movers: ${e.message}`); }
  try {
    const since = new Date(now - 7 * DAY).toISOString();
    const eps = await db(`/arb_episodes?first_seen=gte.${encodeURIComponent(since)}&select=first_seen,last_seen,ret_max,max_profit,max_stake,venues,sport,game&order=first_seen&limit=20000`, { env });
    const scans = await db(`/arb_scans?scanned_at=gte.${encodeURIComponent(since)}&select=scanned_at&order=scanned_at&limit=1`, { env });
    const to = new Date(now).toISOString();
    facts = facts.concat(arbFacts(summarize(eps, { from: new Date(now - DAY).toISOString(), to }), "the last 24 hours"));
    // A week's figure only once the log really covers a week, or "this
    // week" would describe however many days the recorder has run.
    if (scans?.[0] && Date.parse(scans[0].scanned_at) <= now - 6.5 * DAY) {
      facts = facts.concat(arbFacts(summarize(eps, { from: since, to }), "the last 7 days"));
    }
  } catch (e) { warnings.push(`arbs: ${e.message}`); }
  return { facts, warnings };
}

export default async function handler(req, res) {
  // Closed until CRON_SECRET exists, unlike the permissive job routes:
  // every call spends Anthropic credits, so an open URL is a bill anyone
  // can run up.
  const auth = cronAuthorized(req);
  if (!auth.enforced) return res.status(503).json({ error: "set CRON_SECRET in Vercel first; this route spends API credits" });
  if (!auth.ok) return res.status(401).json({ error: "unauthorized" });
  res.setHeader("Cache-Control", "no-store");
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: "ANTHROPIC_API_KEY not set" });
  const dry = req.query.dry === "1";
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  try {
    const { facts, warnings } = await gatherFacts();
    if (!facts.length) return res.status(502).json({ error: "no facts to draft from", warnings });
    const { posts, usage, stopReason } = await draftPosts(facts, { today });
    const site = `https://${LEGAL.site}`;
    const mail = draftsEmail({ posts, facts, today, site });
    const out = { today, facts: facts.length, posts, stopReason, warnings, usage: usage && { input: usage.input_tokens, output: usage.output_tokens } };
    if (dry) return res.status(200).json(out);
    if (!process.env.RESEND_API_KEY) return res.status(503).json({ ...out, error: "RESEND_API_KEY not set; nothing emailed" });
    const to = process.env.MARKETING_EMAIL_TO || LEGAL.email;
    await sendEmail({ to, ...mail, idempotencyKey: `drafts-${today}` });
    return res.status(200).json({ ...out, emailed: true });
  } catch (e) {
    return res.status(502).json({ error: e.message });
  }
}
