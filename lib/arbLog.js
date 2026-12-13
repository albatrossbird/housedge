// The arb log (migration 0036): every arbitrage pair the sports scanner
// reports, kept as EPISODES — one row per arb per stretch of consecutive
// sightings — so "how many, how big, how long open" is a measurement.
//
// Pure functions here; /api/arb-record does the reading and writing.
//
// What an episode can and cannot say:
//   - first_seen / last_seen are the SCANNER's clock (scannedAt), three
//     minutes apart (five before 2026-12-07), so an arb seen in one scan was open for "under a scan",
//     not for zero minutes. Durations are reported as at least that.
//   - An arb that vanishes for more than GAP_MS and returns is a new
//     episode; a scan the recorder missed inside that window is not a gap.
//   - The scanner's pace is not fixed (2026-12-04): every 5 minutes while
//     someone is looking, every 30 otherwise. So the window also stretches
//     to cover the gap since the previous recorded scan (gapFor): an arb
//     still there after a 30-minute scan gap is the same episode, not a new
//     one. Capped at MAX_GAP_MS, so an hours-long outage still splits.
//   - max_profit is the scanner's own figure at its stated max_stake,
//     the depth it could see. Never a claim about what a reader would get.

import { SUSPECT_RET } from "./sportsBoard.js";

export const GAP_MS = 12 * 60 * 1000;
export const MAX_GAP_MS = 45 * 60 * 1000;

// The continuation window for a scan at `at`, given the previous scan the
// recorder saw: at least GAP_MS, at least that gap plus a minute of slack,
// never more than MAX_GAP_MS.
export function gapFor(at, prevAt) {
  const a = Date.parse(at), p = Date.parse(prevAt);
  if (!Number.isFinite(a) || !Number.isFinite(p) || p >= a) return GAP_MS;
  return Math.min(MAX_GAP_MS, Math.max(GAP_MS, a - p + 60 * 1000));
}

const maxOf = (...xs) => { const v = xs.filter(x => x != null); return v.length ? Math.max(...v) : null; };
// A commence time Postgres cannot parse would fail the whole batch.
const isoOrNull = v => (v != null && Number.isFinite(Date.parse(v)) ? new Date(Date.parse(v)).toISOString() : null);
const num = v => (typeof v === "number" && Number.isFinite(v) ? v : null);

// One arb's identity across scans: the same game, market, line and legs.
// Prices may move inside an episode; the legs may not.
export function arbKey(a) {
  const legs = (a.legs || []).map(l => `${l.venue}:${l.side ?? l.label ?? ""}`).sort().join(",");
  return [a.sport, a.event, a.market, a.family, a.subject, a.point, legs].map(x => (x == null ? "" : String(x))).join("|");
}

function legsOf(a) {
  return (a.legs || []).map(l => ({ venue: l.venue ?? null, side: l.side ?? null, label: l.label ?? null, am: num(l.am) }));
}

// One scan -> the episode rows to upsert (on arb_key, first_seen). Every
// row is a FULL row so inserts and updates go in one upsert with matching
// keys. `open` is the episodes last seen within gapMs before this scan.
export function planScan({ scannedAt, arbs, open = [], gapMs = GAP_MS }) {
  const at = Date.parse(scannedAt);
  if (!Number.isFinite(at)) throw new Error("planScan: bad scannedAt");
  const byKey = new Map();
  for (const a of arbs || []) {
    const k = arbKey(a);
    const prev = byKey.get(k);
    if (!prev || (num(a.ret) ?? -1) > (num(prev.ret) ?? -1)) byKey.set(k, a);
  }
  const openByKey = new Map();
  for (const e of open) {
    const last = Date.parse(e.last_seen);
    if (!(last < at && at - last <= gapMs)) continue;
    const cur = openByKey.get(e.arb_key);
    if (!cur || Date.parse(cur.last_seen) < last) openByKey.set(e.arb_key, e);
  }
  const iso = new Date(at).toISOString();
  const rows = [];
  let continued = 0;
  for (const [k, a] of byKey) {
    const ret = num(a.ret), profit = num(a.maxProfit), stake = num(a.maxStake);
    const legs = legsOf(a);
    const base = {
      arb_key: k, sport: a.sport ?? null, game: a.game ?? null, commence: isoOrNull(a.commence), market: a.market ?? null,
      legs, venues: [...new Set(legs.map(l => l.venue).filter(Boolean))].sort(),
    };
    const e = openByKey.get(k);
    if (e) {
      continued++;
      const better = profit != null && (e.max_profit == null || profit > e.max_profit);
      rows.push({
        ...base, first_seen: e.first_seen, last_seen: iso, scans: (e.scans || 1) + 1,
        ret_first: e.ret_first, ret_max: maxOf(e.ret_max, ret),
        ret_last: ret, max_profit: better ? profit : e.max_profit, max_stake: better ? stake : e.max_stake,
      });
    } else {
      rows.push({ ...base, first_seen: iso, last_seen: iso, scans: 1, ret_first: ret, ret_max: ret, ret_last: ret, max_profit: profit, max_stake: stake });
    }
  }
  return { rows, started: rows.length - continued, continued, duplicatesInScan: (arbs || []).length - byKey.size };
}

const median = xs => {
  const s = xs.filter(x => x != null).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// Episodes that STARTED in [from, to) -> what can be said about them.
// `scanMs` is the scanner's interval: an episode seen once lasted under it.
// The scanner's pace: every 2 minutes since 2026-12-13 (3 from 2026-12-07,
// 5 while someone was looking before that), so older durations read short,
// never long.
export function summarize(episodes, { from, to, scans = null, scanMs = 2 * 60 * 1000 } = {}) {
  const f = Date.parse(from), t = Date.parse(to);
  // An episode whose return ever went over 10% is left out: the board hides
  // those by default (v46), and the ones that prompted it were stale legs.
  // The recorder stops logging them from 2026-12-10; this covers the days before.
  const inWindow = episodes.filter(e => { const s = Date.parse(e.first_seen); return s >= f && s < t; });
  const eps = inWindow.filter(e => !(Number(e.ret_max) > SUSPECT_RET));
  const mins = eps.map(e => (Date.parse(e.last_seen) - Date.parse(e.first_seen) + scanMs) / 60000);
  const venues = {};
  for (const e of eps) for (const v of e.venues || []) venues[v] = (venues[v] || 0) + 1;
  const best = eps.filter(e => e.max_profit != null).sort((a, b) => b.max_profit - a.max_profit)[0] || null;
  const bySport = {};
  for (const e of eps) bySport[e.sport || "other"] = (bySport[e.sport || "other"] || 0) + 1;
  return {
    from: new Date(f).toISOString(), to: new Date(t).toISOString(),
    episodes: eps.length,
    suspectExcluded: inWindow.length - eps.length,
    scans,
    medianRetPct: eps.length ? round(median(eps.map(e => e.ret_max)) * 100, 2) : null,
    maxRetPct: eps.length ? round(Math.max(...eps.map(e => e.ret_max ?? 0)) * 100, 2) : null,
    medianOpenMin: eps.length ? Math.round(median(mins)) : null,
    openAtLeast30Min: mins.filter(m => m >= 30).length,
    bestProfit: best ? { profit: round(best.max_profit, 2), stake: round(best.max_stake, 2), retPct: round((best.ret_max ?? 0) * 100, 2), game: best.game, sport: best.sport } : null,
    venues, bySport,
  };
}
const round = (v, d) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);

// What a DAY of the board's arbs would have paid at a stated bet size, for
// any "one day covers the month" claim (CLAUDE.md: such a claim needs a
// bankroll stated beside it and recorded daily totals behind it).
// Conservative on purpose:
//   - each arb earns the WORSE of its return when first seen and when last
//     seen, never its best;
//   - the stake is capped at the scanner's max_stake (the depth it saw);
//   - only arbs seen on `minScans` scans count (a one-scan arb may have
//     gone before anyone could place both legs), and never a suspect one;
//   - `firstN` is a realistic day: the first N arbs seen from `fromHour`
//     ET on, in the order they appeared, with no picking in hindsight;
//   - capital is locked from first sight until 4 hours after the game
//     starts, and `peakCapital` is the most locked at once that day: the
//     bankroll the day actually needed.
// Days are US Eastern calendar days, by when each arb was first seen.
const etDay = ms => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
const etHour = ms => Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(ms));
const SETTLE_MS = 4 * 3600 * 1000;
// The most stake held at once: each span holds `s` from `t` until `until`.
export function peakCapital(list) {
  let top = 0;
  for (const e of list) { const held = list.filter(o => o.t <= e.t && o.until > e.t).reduce((n, o) => n + o.s, 0); if (held > top) top = held; }
  return top;
}
const peak = peakCapital;

export function arbDays(episodes, { stake = 500, minScans = 2, firstN = 10, fromHour = 9 } = {}) {
  const eps = episodes
    .filter(e => !(Number(e.ret_max) > SUSPECT_RET) && (e.scans || 1) >= minScans)
    .map(e => {
      const t = Date.parse(e.first_seen);
      const rs = [e.ret_first, e.ret_last].filter(v => v != null && Number.isFinite(Number(v))).map(Number);
      const ms = Number(e.max_stake);
      const c = Date.parse(e.commence);
      return { t, day: etDay(t), hour: etHour(t), ret: rs.length ? Math.min(...rs) : 0,
        s: e.max_stake != null && ms > 0 ? Math.min(stake, ms) : stake,
        until: (Number.isFinite(c) ? Math.max(c, t) : t) + SETTLE_MS };
    })
    .sort((a, b) => a.t - b.t);
  const byDay = new Map();
  for (const e of eps) { if (!byDay.has(e.day)) byDay.set(e.day, []); byDay.get(e.day).push(e); }
  const money = v => Math.round(v * 100) / 100;
  return [...byDay].map(([day, list]) => {
    const picked = list.filter(e => e.hour >= fromHour).slice(0, firstN);
    return {
      day, arbs: list.length,
      profit: money(list.reduce((n, e) => n + e.ret * e.s, 0)), peakCapital: Math.round(peak(list)),
      firstN: picked.length, firstNProfit: money(picked.reduce((n, e) => n + e.ret * e.s, 0)), firstNPeakCapital: Math.round(peak(picked)),
      // The picked arbs' spans, so a caller can measure capital across DAYS:
      // an arb on a game days away holds its stake into later days.
      spans: picked.map(({ t, until, s }) => ({ t, until, s })),
    };
  });
}
