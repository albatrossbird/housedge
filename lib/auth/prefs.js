// A member's board preferences kept with their account (2026-12-07): for now
// only the state, so BetMGM, Caesars, bet365 and BetRivers links open that state's app
// on every device, not only in the browser that picked it. Stored in the
// user's own Supabase Auth metadata (no table, no migration), written as the
// user through /api/prefs.
//
// A state is two lowercase letters or nothing; anything else is refused
// rather than stored, since the board builds links from it.
export const STATE_RE = /^[a-z]{2}$/;

export function cleanState(v) {
  if (v == null || v === "") return "";
  const s = String(v).trim().toLowerCase();
  return STATE_RE.test(s) ? s : null;
}

export function stateOf(user) {
  const s = user?.user_metadata?.board_state;
  return typeof s === "string" && STATE_RE.test(s) ? s : null;
}

// The whole metadata object to write: everything already there (referral,
// age agreement), with the state set or removed.
export function withState(user, state) {
  const meta = { ...(user?.user_metadata || {}) };
  if (state) meta.board_state = state; else delete meta.board_state;
  return meta;
}
