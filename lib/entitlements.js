// What a plan unlocks on the sports board, and the board a plan may see.
//
// The free view is CUT ON THE SERVER. Blurring in the browser would still
// send every hidden price to anyone who opens the network tab.
//
// Plans: free | ev | arb | pro, each held until plan_until (null = no end).
// A day pass (pass_until) unlocks everything beside whatever plan is held,
// so buying one never overwrites a subscription.
import { isCountedArb, promoHedge } from "./sportsBoard.js";

// What a FREE account sees in full (decided 2026-12-02). Everything at or
// above a cap arrives only as a locked count.
//   +EV under 2%: the board's own record says under +2% is no real edge,
//     so every price the board treats as an edge is Pro.
//   Arbs under 0.5%: about a third of arbs (18 of 53 on the scan it was set
//     against, median 0.7%), a real taste while the 0.5%+ ones stay Pro.
//     A 2% cap would have given away ~90% of them.
export const FREE_EV_CAP = 0.02;
export const FREE_ARB_CAP = 0.005;
export const PLAN_NAMES = { free: "Free", ev: "+EV", arb: "Arbs", pro: "Pro" };

const live = (until, now) => until == null || Date.parse(until) > now;

export function entitlementsOf(profile, now = Date.now()) {
  const plan = profile?.plan || "free";
  const held = plan !== "free" && live(profile?.plan_until, now) ? plan : "free";
  const pass = profile?.pass_until != null && Date.parse(profile.pass_until) > now;
  return {
    plan: held,
    pass,
    ev: pass || held === "ev" || held === "pro",
    arb: pass || held === "arb" || held === "pro",
    // The promo converter is Pro only (owner, 2026-12-11): Pro or a day
    // pass. The retired arbs-only and +EV-only plans do not carry it.
    promo: pass || held === "pro",
  };
}

const countBy = (xs, f) => xs.reduce((m, x) => { const k = f(x) ?? "other"; m[k] = (m[k] || 0) + 1; return m; }, {});

// A sanitized board (lib/sportsBoard.js) -> what these entitlements may see.
// Locked rows and arbs are COUNTED, by sport, and never sent.
export function limitBoard(board, ent = { ev: false, arb: false }) {
  const out = { ...board, locked: null };
  const locked = {};
  if (!ent.ev) {
    const ev = r => r.evNet ?? r.ev ?? 0;
    const hidden = board.rows.filter(r => ev(r) >= FREE_EV_CAP);
    out.rows = board.rows.filter(r => ev(r) < FREE_EV_CAP);
    // Ended +EV prices (board v61) are prices that WERE on the board in the
    // last hour, including ones at or above the cap: a reader without +EV
    // gets none of them, as with ended arbs. Their open sheet then says "Not
    // in the latest scan" instead of "No longer +EV".
    out.evEnded = [];
    locked.ev = { cap: FREE_EV_CAP, count: hidden.length, bySport: countBy(hidden, r => r.sport) };
  }
  if (!ent.arb) {
    const free = a => (a.ret ?? Infinity) < FREE_ARB_CAP;
    // The locked count leaves out what the board hides by default: arbs over
    // 10% (v46) and arbs with under $100 of room (v56). "N arbs locked" must
    // not count ones the reader would not see after paying.
    const hidden = board.arbs.filter(a => !free(a) && isCountedArb(a));
    out.arbs = board.arbs.filter(free);
    // Ended arbs are lines that WERE arbs in the last hour, whatever their
    // return: a reader without arbs gets none of them.
    out.ended = [];
    locked.arb = { cap: FREE_ARB_CAP, count: hidden.length, bySport: countBy(hidden, a => a.sport) };
  }
  if (Object.keys(locked).length) out.locked = locked;
  return out;
}

// The promo converter's data (lib/sportsBoard.js sanitizePromos) -> what
// these entitlements may see. Pro gets every line. Anyone else gets NO line,
// only a count of the lines on the board now, by sport, and the best share
// of a bonus bet one keeps, computed here, plus the "Running now" offers,
// which are the books' own public promos.
//
// The count is the one a Pro reader sees on opening the tab with its
// defaults (board v46 renderPromos): a line per promo price whose game has
// not started, props left out, promo odds +500 or shorter, with a hedge at
// another venue that can take a $100 bonus bet's hedge (promoHedge, v57). The best conversion is a
// bonus bet's, as the page works it out (promoMath): kept = (promo odds - 1)
// x (1 - 1 / hedge odds after fees).
export function promoSummary(promos, now = Date.now()) {
  let count = 0, best = null;
  const bySport = {};
  for (const e of promos || []) {
    if (e.family === "prop" || !(Date.parse(e.commence) > now)) continue;
    for (const x of e.p || []) {
      const h = promoHedge(e, x);
      if (!h || !(x.dec > 1) || !(h.decNet > 1)) continue;
      count++;
      bySport[e.sport ?? "other"] = (bySport[e.sport ?? "other"] || 0) + 1;
      const kept = (x.dec - 1) * (1 - 1 / h.decNet);
      if (best == null || kept > best) best = kept;
    }
  }
  return { count, bySport, bestBonus: best == null ? null : Math.round(best * 1000) / 1000 };
}
export function limitPromos(data, ent = { promo: false }, now = Date.now()) {
  if (ent.promo) return { ...data, locked: null };
  return { ...data, promos: [], locked: { promo: promoSummary(data.promos, now) } };
}
