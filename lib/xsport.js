// The games listed on BOTH Kalshi and Polymarket US, for the live two-book
// sports recorder (docs/research/sports-xarb-plan.md, "Live books").
//
// The board scans every 2 minutes and only before games start, so it cannot
// see a gap between the two exchanges that opens and closes in seconds, or
// any gap during a game. This module picks which games to hold. The Kalshi
// side is recorded by scripts/xsport-kalshi-stream.mjs; the .us side rides
// on the existing .us socket (scripts/pmus15-stream.mjs, PMUS_SPORTS=1),
// because the box's .us key is shared and holds ONE socket.
//
// WHICH GAMES. Paired moneylines from `pairs` whose .us slug carries today's
// or yesterday's UTC date. Polymarket dates a game by its UTC start, so a
// late game running past midnight is still held the next day; a finished
// game costs a quiet subscription and nothing else.

import { authHeaders } from "./supabaseHeaders.js";

export const XSPORT_TAGS = ["nfl", "nba", "nhl", "ncaaf", "ncaab", "mlb", "wnba", "soccer"];

// "aec-nba-lal-bos-2026-12-19" -> "2026-12-19". Reads the trailing date
// only, so the name-keyed college slugs (codes with digits) parse too.
// Since 2026-12-23 Polymarket US lists game winners under a new name ending
// in -v2 ("aec-nba-hou-lal-2026-12-29-v2"), so a version may follow the date.
export function usSlugDate(slug) {
  const m = /(\d{4}-\d\d-\d\d)(?:-v\d+)?$/.exec(String(slug || ""));
  return m ? m[1] : null;
}

export function heldDates(now) {
  const d = ms => new Date(ms).toISOString().slice(0, 10);
  return [d(now - 86400000), d(now)];
}

// rest(path) -> parsed JSON, throwing on failure. Returns
// [{ kalshi, slug, usId, tag, date }], one per paired Kalshi ticker.
// A failed read THROWS: an empty selection must mean no games, never a
// broken read (the recorder keeps its previous selection on a throw).
export async function selectXsportPairs(rest, now = Date.now(), { tags = XSPORT_TAGS } = {}) {
  const dates = heldDates(now);
  const or = `(${dates.flatMap(d => [`slug.like.*-${d}`, `slug.like.*-${d}-v*`]).join(",")})`;
  const us = await rest(`/markets?platform=eq.polymarket_us&sport_tag=in.(${tags.join(",")})&or=${encodeURIComponent(or)}&select=id,slug,sport_tag&limit=5000`);
  const byId = new Map();
  for (const m of us || []) if (m.slug && dates.includes(usSlugDate(m.slug))) byId.set(String(m.id), m);
  const ids = [...byId.keys()], out = [];
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const ps = await rest(`/pairs?polymarket_id=in.(${chunk.map(encodeURIComponent).join(",")})&select=kalshi_id,polymarket_id&limit=5000`);
    for (const p of ps || []) {
      const m = byId.get(String(p.polymarket_id));
      if (m && p.kalshi_id) out.push({ kalshi: p.kalshi_id, slug: m.slug, usId: String(m.id), tag: m.sport_tag, date: usSlugDate(m.slug) });
    }
  }
  out.sort((a, b) => (a.slug + a.kalshi).localeCompare(b.slug + b.kalshi));
  return out;
}

// A Supabase REST reader for the recorders (service key; markets and pairs
// are readable with it). Throws with the status on failure.
export function supabaseRest(url, key, { timeoutMs = 15000 } = {}) {
  const base = String(url || "").replace(/\/+$/, "");
  return async path => {
    const r = await fetch(`${base}/rest/v1${path}`, {
      headers: authHeaders(key, { Accept: "application/json" }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await r.text();
    if (!r.ok) throw new Error(`GET ${path.split("?")[0]}: HTTP ${r.status} ${text.slice(0, 200)}`);
    return text ? JSON.parse(text) : [];
  };
}
