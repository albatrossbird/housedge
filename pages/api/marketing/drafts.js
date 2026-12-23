// /api/marketing/drafts — the daily post drafts, emailed for review.
//
// Run once a day by Vercel's cron (vercel.json). Two sections, drafted
// separately (lib/marketing/drafts.js), checked, and emailed together to
// MARKETING_EMAIL_TO (default: the support address in lib/legal.js):
//   Prediction markets  the movers lists (moves, most traded, venue gaps)
//   Sports              the scanner's facts.json (SPORTS_FACTS_URL, same
//                       bearer token as the board) and our arb log's
//                       counts. Without the URL, Sports is our arb log alone.
// A section that cannot be read is named in the email, never silently left
// out.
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
import { moverFacts, arbFacts, sportsFacts, freshMoverRows, postableRows } from "../../../lib/marketing/facts.js";
import { draftPosts, draftsEmail, SECTIONS } from "../../../lib/marketing/drafts.js";
import { sendEmail } from "../../../lib/billing/notice.js";
import { LEGAL } from "../../../lib/legal.js";
import { db } from "../../../lib/serviceDb.js";
import { pageAll } from "../../../lib/restPage.js";

export const config = { maxDuration: 300 };

const DAY = 86400e3;

export async function gatherFacts({ env = process.env, now = Date.now(), fetchImpl = fetch } = {}) {
  const warnings = [];
  const prediction = [], sports = [];
  try {
    const r = await fetchImpl(`${env.SUPABASE_URL}/rest/v1/movers?select=*&limit=5000`, { headers: authHeaders(env.SUPABASE_ANON_KEY), signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const { rows, staleVenues } = freshMoverRows(await r.json(), now);
    for (const s of staleVenues) warnings.push(`movers: ${s.venue} last written ${s.hours}h ago, left out (the movers job on the box may have stopped)`);
    prediction.push(...moverFacts(shapeMovers(postableRows(rows, now), now)));
  } catch (e) { warnings.push(`movers: ${e.message}`); }
  if (env.SPORTS_FACTS_URL) {
    try {
      const headers = { accept: "application/json" };
      if (env.SPORTS_BOARD_TOKEN) headers.authorization = `Bearer ${env.SPORTS_BOARD_TOKEN}`;
      const r = await fetchImpl(env.SPORTS_FACTS_URL, { headers, signal: AbortSignal.timeout(10000), cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const got = sportsFacts(await r.json(), now);
      sports.push(...got.facts);
      if (got.dropped) warnings.push(`sports facts: ${got.dropped} dropped (unknown kind, bad id or text, or over the cap)`);
    } catch (e) { warnings.push(`sports facts: ${e.message}`); }
  }
  try {
    const since = new Date(now - 7 * DAY).toISOString();
    // PAGED: PostgREST caps a response at 1000 rows whatever `limit` asks
    // for, and this read is ordered oldest first, so the old `limit=20000`
    // returned the week's OLDEST 1000 episodes: the 7-day count read exactly
    // "1000" (drafts of 2026-12-19) and the 24-hour figure was built from
    // whatever of the last day fell inside them. Keyed on first_seen (its
    // index), deduped on id because one scan opens many episodes at once.
    const eps = await pageAll(q => db(`/${q}`, { env }), "arb_episodes",
      "id,first_seen,last_seen,ret_max,max_profit,max_stake,venues,sport,game",
      `first_seen=gte.${encodeURIComponent(since)}`, { key: "first_seen", dedupeOn: "id" });
    const scans = await db(`/arb_scans?scanned_at=gte.${encodeURIComponent(since)}&select=scanned_at&order=scanned_at&limit=1`, { env });
    const to = new Date(now).toISOString();
    sports.push(...arbFacts(summarize(eps, { from: new Date(now - DAY).toISOString(), to }), "the last 24 hours"));
    // A week's figure only once the log really covers a week, or "this
    // week" would describe however many days the recorder has run.
    if (scans?.[0] && Date.parse(scans[0].scanned_at) <= now - 6.5 * DAY) {
      sports.push(...arbFacts(summarize(eps, { from: since, to }), "the last 7 days"));
    }
  } catch (e) { warnings.push(`arbs: ${e.message}`); }
  return { sections: { sports, prediction }, facts: [...sports, ...prediction], warnings };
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
    const { sections: got, facts, warnings } = await gatherFacts();
    if (!facts.length) return res.status(502).json({ error: "no facts to draft from", warnings });
    // Sports first: it is the product. A section with no facts is still
    // listed, with why, so a quiet or broken day shows in the email.
    const sections = [];
    for (const key of ["sports", "prediction"]) {
      const f = got[key];
      const why = warnings.filter(w => (key === "sports" ? /^(sports facts|arbs)/ : /^movers/).test(w));
      const d = f.length ? await draftPosts(f, { today, section: key }) : { posts: [], usage: null, stopReason: "no facts" };
      sections.push({ key, name: SECTIONS[key].name, posts: d.posts, facts: f, stopReason: d.stopReason, usage: d.usage,
        note: why.length ? `Note: ${why.join("; ")}` : (f.length ? null : "No facts for this section today.") });
    }
    const site = `https://${LEGAL.site}`;
    const mail = draftsEmail({ sections, today, site });
    const out = { today, facts: facts.length, warnings,
      sections: sections.map(s => ({ section: s.key, facts: s.facts.length, posts: s.posts, stopReason: s.stopReason, usage: s.usage && { input: s.usage.input_tokens, output: s.usage.output_tokens } })) };
    if (dry) return res.status(200).json(out);
    if (!process.env.RESEND_API_KEY) return res.status(503).json({ ...out, error: "RESEND_API_KEY not set; nothing emailed" });
    const to = process.env.MARKETING_EMAIL_TO || LEGAL.email;
    await sendEmail({ to, ...mail, idempotencyKey: `drafts-${today}` });
    return res.status(200).json({ ...out, emailed: true });
  } catch (e) {
    return res.status(502).json({ error: e.message });
  }
}
