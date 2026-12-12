-- Daily MDS Question (approved by Ashish 12 Dec 2026,
-- /mnt/project-files/student-engagement/mockup.html). Run by hand in the
-- Supabase SQL editor BEFORE merging the code. Safe to run more than once.
-- Needs student-verification/1-run-in-supabase.sql first (college ranking
-- reads dentists.college_id and student_verified_at).
--
-- Our own questions only (never copied exam papers). Admin writes or pastes
-- a question; it goes live only after 2 MDS dentists are named as checkers.
-- Each day the oldest checked question that has not run yet becomes the
-- day's question (live_on = that IST date).

create table if not exists public.mds_questions (
  id          uuid primary key default gen_random_uuid(),
  subject     text not null,
  question    text not null check (char_length(question) between 10 and 600),
  options     text[] not null check (array_length(options, 1) = 4),
  correct     smallint not null check (correct between 0 and 3),
  explanation text not null check (char_length(explanation) between 10 and 1500),
  reference   text,
  checked_by  text[] not null default '{}',             -- names of the MDS dentists who checked it
  status      text not null default 'draft' check (status in ('draft', 'checked', 'retired')),
  live_on     date unique,                              -- the IST day it is (or was) the Daily Question
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists mds_questions_queue_idx on public.mds_questions (status, created_at) where live_on is null;
alter table public.mds_questions enable row level security;

create table if not exists public.mds_answers (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.mds_questions(id) on delete cascade,
  dentist_id  uuid not null references public.dentists(id) on delete cascade,
  choice      smallint not null check (choice between 0 and 3),
  correct     boolean not null,
  day         date not null,                            -- IST day answered (= the question's live_on)
  created_at  timestamptz not null default now(),
  unique (question_id, dentist_id)
);
create index if not exists mds_answers_dentist_idx on public.mds_answers (dentist_id, day desc);
create index if not exists mds_answers_day_idx on public.mds_answers (day);
alter table public.mds_answers enable row level security;

create table if not exists public.mds_reports (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.mds_questions(id) on delete cascade,
  dentist_id  uuid references public.dentists(id) on delete set null,
  note        text check (char_length(note) <= 500),
  status      text not null default 'open' check (status in ('open', 'fixed', 'dismissed')),
  created_at  timestamptz not null default now(),
  unique (question_id, dentist_id)
);
alter table public.mds_reports enable row level security;

-- Who sees it: students, interns and No Clinic Yet dentists by default;
-- practising dentists switch it on. null = the default for their type.
alter table public.dentists add column if not exists mds_daily boolean;
-- Daily reminder hour (IST, 6-21), chosen by the person. null = no reminder.
alter table public.dentists add column if not exists mds_reminder_hour smallint;
alter table public.dentists drop constraint if exists dentists_mds_reminder_hour_check;
alter table public.dentists add constraint dentists_mds_reminder_hour_check check (mds_reminder_hour is null or mds_reminder_hour between 6 and 21);
create index if not exists dentists_mds_reminder_idx on public.dentists (mds_reminder_hour) where mds_reminder_hour is not null;
