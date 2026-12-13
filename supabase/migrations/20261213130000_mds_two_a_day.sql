-- Daily MDS Question, round 2 (Ashish, 13 Dec 2026): 2 questions a day for
-- a year, written by dentistIN, plus one Weekly Case question, starting by
-- itself the day the app has 100 students.
-- Run once in the Supabase SQL editor BEFORE merging. Safe to run twice.
-- Needs mds-daily/1-run-in-supabase.sql first.

-- 1. Kind (daily or weekly), slot (1 or 2 on a day), order, and who wrote it.
alter table public.mds_questions add column if not exists kind text not null default 'daily';
alter table public.mds_questions drop constraint if exists mds_questions_kind_check;
alter table public.mds_questions add constraint mds_questions_kind_check check (kind in ('daily', 'weekly'));
alter table public.mds_questions add column if not exists slot smallint not null default 1;
alter table public.mds_questions drop constraint if exists mds_questions_slot_check;
alter table public.mds_questions add constraint mds_questions_slot_check check (slot between 1 and 2);
-- Order in the queue (lower goes first; the bank is loaded already mixed by subject).
alter table public.mds_questions add column if not exists seq integer;
-- 'team' = checked by 2 MDS dentists (names in checked_by); 'dentistin' = written and checked by dentistIN.
alter table public.mds_questions add column if not exists source text not null default 'team';
alter table public.mds_questions drop constraint if exists mds_questions_source_check;
alter table public.mds_questions add constraint mds_questions_source_check check (source in ('team', 'dentistin'));
-- A short title for weekly questions, e.g. "Week 12: The Swollen Cheek".
alter table public.mds_questions add column if not exists title text;

-- One question per kind, day and slot (was: one per day).
alter table public.mds_questions drop constraint if exists mds_questions_live_on_key;
drop index if exists mds_questions_live_on_key;
create unique index if not exists mds_questions_live_slot_idx on public.mds_questions (kind, live_on, slot) where live_on is not null;
create index if not exists mds_questions_seq_idx on public.mds_questions (kind, status, seq) where live_on is null;

-- 2. Launch date: set by the website the first day the app has 100 students.
create table if not exists public.mds_state (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);
alter table public.mds_state enable row level security;

-- CHECK: should show 3 rows, each 1.
select 'kind column' as item, count(*) from information_schema.columns where table_schema = 'public' and table_name = 'mds_questions' and column_name = 'kind'
union all select 'slot index', count(*) from pg_indexes where schemaname = 'public' and indexname = 'mds_questions_live_slot_idx'
union all select 'mds_state table', count(*) from information_schema.tables where table_schema = 'public' and table_name = 'mds_state';
