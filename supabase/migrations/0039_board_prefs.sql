-- 0039: a member's board settings follow them across devices (board v49,
-- 2026-12-12): the books they turn off, their stake, their filters.
--
-- One jsonb column on the profile, written by /api/prefs through
-- lib/boardPrefs.js's whitelist (about 600 bytes; refused over 4KB there,
-- and over 8KB here). profiles is already service-role only (0033), so the
-- new column needs no grant or policy of its own.
--
-- Until this runs, /api/prefs answers 503 for board settings and the board
-- keeps them in the browser alone, as before.
--
-- Idempotent: safe to run twice.

alter table public.profiles add column if not exists board_prefs jsonb;

alter table public.profiles drop constraint if exists profiles_board_prefs_size;
alter table public.profiles add constraint profiles_board_prefs_size
  check (board_prefs is null or octet_length(board_prefs::text) <= 8192);
