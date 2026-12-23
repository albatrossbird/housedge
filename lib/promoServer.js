// Server only: what the public promo pages (/promos, /convert, /convert/<book>,
// /bonus-bet-value) are rendered with, so a crawler reads the offers and
// figures and not an empty page. Same data as /api/promo-offers: counts and
// the books' own offers, never a line of ours (lib/promoPublic.js).
//
// Pages are rebuilt at most every REVALIDATE seconds (Next ISR), then refresh
// themselves in the browser from the API. promo.json is ~4MB, so one read is
// shared by every page an instance rebuilds within MEMO_MS.
import { fetchPromos } from "./sportsBoard.js";
import { promoOffersPublic } from "./promoPublic.js";

export const REVALIDATE = 900;
const MEMO_MS = 5 * 60_000;
let memo = null;

export async function readPromos(env = process.env, now = Date.now()) {
  if (memo && now - memo.at < MEMO_MS) return memo.reading;
  const reading = fetchPromos(env);
  memo = { at: now, reading };
  const r = await reading;
  if (!r.promos) memo = null; // never hold on to a failure
  return r;
}

// getStaticProps' return value. A failed read during a rebuild THROWS: Next
// then keeps serving the last good page, whose figures carry their own date.
// At build time (or with no feed configured, as in local dev) there is no last
// good page and throwing would fail the deploy, so the page is built without
// data, tried again in a minute, and filled in by the browser until then.
export async function promoProps(extra = {}, env = process.env) {
  const r = await readPromos(env);
  if (r.promos) return { props: { ...extra, initial: JSON.parse(JSON.stringify(promoOffersPublic(r.promos))) }, revalidate: REVALIDATE };
  if (env.NEXT_PHASE === "phase-production-build" || !env.SPORTS_PROMO_URL) return { props: { ...extra, initial: null }, revalidate: 60 };
  throw new Error(`promo pages: ${r.error}`);
}
export const forgetPromos = () => { memo = null; };
