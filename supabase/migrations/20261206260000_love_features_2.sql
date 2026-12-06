-- Features dentists will love, round 2 (6 Dec 2026):
--   1. Seniors: dentists the team invited as seniors (featured on home and /seniors)
--   2. Personal hello: which new dentists the team welcomed personally
--   3. Teachers: "this dentist trained me" tags (batchmates use the existing
--      dentists.college and dentists.graduation_year columns, no new columns)
--   4. Case Night: one scheduled case discussion a week, with reminders
--   5. One new alert kind: teacher_tag
--
-- Run by hand in the Supabase SQL editor. Safe to run more than once. All
-- tables are server-only (RLS on, no policies): the site reads and writes
-- them with the service key after checking who is signed in. Until this
-- runs, the new cards stay hidden and the pages say they open soon.

-- 1. Seniors
create table if not exists public.network_seniors (
  dentist_id  uuid primary key references public.dentists(id) on delete cascade,
  line        text check (line is null or char_length(line) <= 80),
  active      boolean not null default true,
  added_by    text,
  created_at  timestamptz not null default now()
);
alter table public.network_seniors enable row level security;

-- 2. Personal hello
create table if not exists public.personal_welcomes (
  dentist_id  uuid primary key references public.dentists(id) on delete cascade,
  channel     text not null default 'whatsapp' check (channel in ('whatsapp', 'call', 'skipped')),
  sent_by     text,
  created_at  timestamptz not null default now()
);
alter table public.personal_welcomes enable row level security;

-- 3. Teachers
create table if not exists public.dentist_teachers (
  id            uuid primary key default gen_random_uuid(),
  student_id    uuid not null references public.dentists(id) on delete cascade,
  teacher_id    uuid references public.dentists(id) on delete cascade,
  teacher_name  text check (teacher_name is null or char_length(teacher_name) <= 80),
  note          text check (note is null or char_length(note) <= 200),
  created_at    timestamptz not null default now(),
  constraint dentist_teachers_who check (teacher_id is not null or teacher_name is not null),
  constraint dentist_teachers_not_self check (teacher_id is null or teacher_id <> student_id)
);
create unique index if not exists dentist_teachers_pair on public.dentist_teachers (student_id, teacher_id) where teacher_id is not null;
create index if not exists dentist_teachers_teacher_idx on public.dentist_teachers (teacher_id);
alter table public.dentist_teachers enable row level security;

-- Batchmates are matched on college + passing-out year: an index helps.
create index if not exists dentists_college_year_idx on public.dentists (lower(college), graduation_year) where college is not null;

-- 4. Case Night
create table if not exists public.case_nights (
  id          uuid primary key default gen_random_uuid(),
  case_id     uuid not null references public.cases(id) on delete cascade,
  host_id     uuid not null references public.dentists(id) on delete cascade,
  starts_at   timestamptz not null,
  minutes     integer not null default 30 check (minutes between 10 and 120),
  note        text check (note is null or char_length(note) <= 300),
  status      text not null default 'scheduled' check (status in ('scheduled', 'cancelled')),
  reminded_at timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists case_nights_time_idx on public.case_nights (status, starts_at);
alter table public.case_nights enable row level security;

create table if not exists public.case_night_rsvps (
  night_id    uuid not null references public.case_nights(id) on delete cascade,
  dentist_id  uuid not null references public.dentists(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (night_id, dentist_id)
);
alter table public.case_night_rsvps enable row level security;

-- 5. Alert kind for "you trained me" tags. Adds 'teacher_tag' to whatever
-- kinds the constraint already allows (so other SQL files that add their own
-- kinds, e.g. milestones, are kept whichever runs first).
do $$
declare def text; kinds text[];
begin
  select pg_get_constraintdef(oid) into def from pg_constraint where conname = 'network_alerts_kind_check';
  if def is null or def like '%teacher_tag%' then return; end if;
  select array_agg(m[1]) into kinds from regexp_matches(def, '''([a-z_]+)''', 'g') as m;
  kinds := array_append(kinds, 'teacher_tag'::text);
  execute 'alter table public.network_alerts drop constraint network_alerts_kind_check';
  execute format('alter table public.network_alerts add constraint network_alerts_kind_check check (kind = any (%L::text[]))', kinds);
end $$;

-- Check: should list 6 tables.
select table_name from information_schema.tables
where table_schema = 'public'
  and table_name in ('network_seniors', 'personal_welcomes', 'dentist_teachers', 'case_nights', 'case_night_rsvps', 'network_alerts')
order by table_name;
select pg_get_constraintdef(oid) as alert_kinds from pg_constraint where conname = 'network_alerts_kind_check';
