// A member's board settings, kept with their account (board v49, 2026-12-12)
// so the books they turn off, their stake and their filters follow them to
// any device. The board writes them through its db stand-in as
// collection("prefs").doc("board"); signed in, that is /api/prefs and the
// profile's board_prefs column (migration 0039); signed out, the browser.
//
// A whitelist, like everything else the board sends us: only the fields the
// board names, strings capped, arrays of strings only. `at` is when the
// board last changed them (ms); the newer copy wins, on the page and here.
import { STATE_RE } from "./auth/prefs.js";

export const PREF_STRINGS = ["sport", "evv", "pbook", "amode", "emode", "bank", "frac", "flat", "total", "tmax",
  "awin", "ewin", "pwin", "ptype", "pamt", "pboost", "pref", "pmin", "pmax", "phedge", "asize"];
export const PREF_LISTS = { off: 200, toff: 200 };
export const MAX_PREFS_BYTES = 4096;
const STR = 64;

// Returns the cleaned object, or null when `o` is not an object or the
// result is over MAX_PREFS_BYTES (the board's copy is about 600 bytes).
export function cleanBoardPrefs(o) {
  if (!o || typeof o !== "object" || Array.isArray(o)) return null;
  const out = {};
  const strs = v => v.filter(x => typeof x === "string").map(x => x.slice(0, STR));
  for (const [k, max] of Object.entries(PREF_LISTS)) if (Array.isArray(o[k])) out[k] = strs(o[k]).slice(0, max);
  if (Array.isArray(o.pair)) out.pair = strs(o.pair).slice(-2);
  if ([0, 1, 5].includes(o.round)) out.round = o.round;
  if (typeof o.state === "string" && (o.state === "" || STATE_RE.test(o.state))) out.state = o.state;
  for (const k of PREF_STRINGS) if (typeof o[k] === "string") out[k] = o[k].slice(0, STR);
  const at = Number(o.at);
  out.at = Number.isFinite(at) && at > 0 ? Math.round(at) : 0;
  return JSON.stringify(out).length <= MAX_PREFS_BYTES ? out : null;
}
