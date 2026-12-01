-- Ask DentistIn v1 (1 Dec 2026): dentists ask a clinical question on
-- dentistinindia.in and get a short answer built only from PubMed sources.
-- Run once in the Supabase SQL Editor. Safe to run twice.

create table if not exists public.ask_questions (
  id           uuid primary key default gen_random_uuid(),
  dentist_id   uuid not null references public.dentists(id) on delete cascade,
  question     text not null,
  status       text not null default 'answered',   -- answered | no_evidence | failed | hidden
  answer       jsonb,                              -- { short, points[{text,refs[]}], caveat, sources[], cases[] }
  source_count int  not null default 0,
  helpful      boolean,                            -- the asker's thumbs up
  reported     boolean not null default false,
  report_note  text,
  created_at   timestamptz not null default now()
);
create index if not exists ask_questions_dentist_idx on public.ask_questions (dentist_id, created_at desc);
create index if not exists ask_questions_reported_idx on public.ask_questions (reported) where reported;

-- An answer attached to one of the dentist's own cases ("Evidence note").
create table if not exists public.case_evidence_notes (
  id          uuid primary key default gen_random_uuid(),
  case_id     uuid not null references public.cases(id) on delete cascade,
  question_id uuid not null references public.ask_questions(id) on delete cascade,
  dentist_id  uuid not null references public.dentists(id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (case_id, question_id)
);
create index if not exists case_evidence_notes_case_idx on public.case_evidence_notes (case_id);

-- Only the server (service role) reads and writes these tables.
alter table public.ask_questions enable row level security;
alter table public.case_evidence_notes enable row level security;

select 'ask_questions' as table_name, count(*) from public.ask_questions
union all select 'case_evidence_notes', count(*) from public.case_evidence_notes;
