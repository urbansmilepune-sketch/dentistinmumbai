-- Admin Command centre (1 Dec 2026). Run once in the Supabase SQL Editor.
-- Safe to run more than once. The app works before this runs: the
-- "Nightly jobs" and "Searches that found nothing" cards just say
-- "not set up yet".

-- 1. Searches on a city site that found no area, treatment or dentist.
create table if not exists public.search_misses (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  city       text,
  q          text not null
);
create index if not exists search_misses_created_idx on public.search_misses (created_at desc);
alter table public.search_misses enable row level security;
-- No policies: only the server (service role) reads and writes it.

-- 2. One row per Vercel cron run (job name, ok, duration, short detail).
create table if not exists public.cron_runs (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  job        text not null,
  ok         boolean not null,
  ms         integer,
  detail     text
);
create index if not exists cron_runs_job_created_idx on public.cron_runs (job, created_at desc);
alter table public.cron_runs enable row level security;
-- No policies: only the server (service role) reads and writes it.

-- 3. Faster admin reads of dentist activity over the last few weeks.
create index if not exists analytics_events_type_created_idx on public.analytics_events (event_type, created_at desc);

-- Check: both tables exist (expect 2 rows).
select table_name from information_schema.tables
where table_schema = 'public' and table_name in ('search_misses', 'cron_runs');
