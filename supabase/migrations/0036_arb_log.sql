-- 0036: arb_log — every arbitrage pair the sports scanner reports, recorded
-- as EPISODES, so the site can say what arbitrage has actually looked like
-- ("N pairs this week, median X%, open about Y minutes") from measurement
-- rather than from a promise.
--
-- Written by /api/arb-record (a Vercel cron, every 2 minutes) with the
-- service-role key. It reads the scanner's data.json through the same
-- whitelist the page uses (lib/sportsBoard.js), so only DERIVED results
-- are stored, never the raw odds feed.
--
--   arb_scans     one row per scan the recorder saw (scannedAt is the
--                 scanner's own clock). A scan seen twice is recorded once,
--                 and the gaps say when the recorder or the scanner missed.
--   arb_episodes  one row per arb per stretch of consecutive sightings. An
--                 arb that disappears for more than 12 minutes and comes
--                 back is a new episode.
--
-- Both service-role only: RLS on, no policies, grants revoked (see 0028:
-- the grant matters as much as the policy). These are Pro's results; the
-- public sees only what a page chooses to summarise.
--
-- Idempotent: safe to run twice.

create table if not exists public.arb_scans (
  scanned_at   timestamptz primary key,
  arbs         int not null,
  rows         int not null,
  recorded_at  timestamptz not null default now()
);

create table if not exists public.arb_episodes (
  id           bigserial primary key,
  arb_key      text not null,
  first_seen   timestamptz not null,
  last_seen    timestamptz not null,
  scans        int not null default 1,
  sport        text,
  game         text,
  commence     timestamptz,
  market       text,
  ret_first    real,
  ret_max      real,
  ret_last     real,
  max_stake    real,        -- at the scan with the best max_profit
  max_profit   real,
  legs         jsonb not null default '[]'::jsonb,   -- [{venue, side, label, am}]
  venues       text[] not null default '{}',
  unique (arb_key, first_seen)
);

create index if not exists arb_episodes_last_seen_idx on public.arb_episodes (last_seen);
create index if not exists arb_episodes_first_seen_idx on public.arb_episodes (first_seen);

alter table public.arb_scans enable row level security;
alter table public.arb_episodes enable row level security;
revoke all on public.arb_scans from anon, authenticated;
revoke all on public.arb_episodes from anon, authenticated;
revoke all on sequence public.arb_episodes_id_seq from anon, authenticated;
