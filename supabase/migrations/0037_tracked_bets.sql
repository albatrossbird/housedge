-- 0037: tracked_bets — the sports board's Tracker, saved to the member's
-- account instead of one browser.
--
-- One row per tracked bet: `id` is the board app's own id for the bet
-- (arb-... or ev-...), so tracking the same bet twice is one row, and `doc`
-- is the app's document as it wrote it (legs, stakes, odds, status,
-- results). `status` and `commence` are copied out of the doc so the
-- nightly settle job (/api/tracker-settle) can find pending bets whose games
-- are over without reading every document.
--
-- Written and read only by the site's server (/api/tracker, signed in;
-- /api/tracker-settle, the cron) with the service-role key. PRIVATE BY
-- CONSTRUCTION like 0033/0034: RLS on, no policies, grants revoked. A
-- member's bets go when their profile does.
--
-- Idempotent: safe to run twice.

create table if not exists public.tracked_bets (
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  id          text not null check (id ~ '^(arb|ev)-[0-9a-z]{2,40}$'),
  doc         jsonb not null,
  status      text not null default 'pending' check (status in ('pending', 'settled')),
  commence    timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (profile_id, id)
);

create index if not exists tracked_bets_pending_idx on public.tracked_bets (commence) where status = 'pending';

alter table public.tracked_bets enable row level security;
revoke all on public.tracked_bets from anon, authenticated;
