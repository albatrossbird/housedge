-- 0038: the Tracker keeps promo bets too (board v46, 2026-12-10).
--
-- The board's promo converter tracks a promo and its hedge as one bet, with
-- an id of "promo-<hash>". 0037 allowed only "arb-" and "ev-" ids, so a
-- tracked promo would fail the insert. lib/tracker.js's ID_RE says the same.
--
-- Idempotent: safe to run twice.

alter table public.tracked_bets drop constraint if exists tracked_bets_id_check;
alter table public.tracked_bets add constraint tracked_bets_id_check
  check (id ~ '^(arb|ev|promo)-[0-9a-z]{2,40}$');
