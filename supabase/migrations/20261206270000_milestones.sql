-- Milestones, part 1: special dates (6 Dec 2026, approved by Ashish).
--
-- 1. dentist_special_dates: birthday (opt-in), clinic opening date and the
--    date they started practising. Kept OUT of the dentists table on purpose:
--    dentists rows are readable by anyone, and a birthday must not be.
--    No RLS policies = only the server (service role) reads or writes it.
-- 2. dentist_milestones: one row per milestone a dentist shared (or chose
--    "Not This Year" for). Kinds for later parts (career firsts, numbers) are
--    already allowed so part 2 needs no constraint change.
-- 3. milestone_congrats: one Congratulate per colleague per milestone.
-- 4. Adds 'milestone_congrats' to the alert kinds WITHOUT dropping any kind
--    another update added (reads the current list first). Safe to run twice.

create table if not exists public.dentist_special_dates (
  dentist_id          uuid primary key references public.dentists(id) on delete cascade,
  birthday            date,
  birthday_show       boolean not null default false,
  clinic_opened_on    date,
  practice_started_on date,
  updated_at          timestamptz not null default now()
);
alter table public.dentist_special_dates enable row level security;

create table if not exists public.dentist_milestones (
  id           uuid primary key default gen_random_uuid(),
  dentist_id   uuid not null references public.dentists(id) on delete cascade,
  kind         text not null check (kind in ('birthday', 'clinic_anniversary', 'practice_anniversary', 'dentistin_anniversary', 'career_first', 'number')),
  title        text not null,
  years        int,
  occurred_on  date not null,
  audience     text not null default 'everyone' check (audience in ('everyone', 'dentists')),
  proof        text not null default 'auto' check (proof in ('auto', 'self', 'verified')),
  note         text,
  status       text not null default 'shared' check (status in ('shared', 'skipped')),
  created_at   timestamptz not null default now(),
  unique (dentist_id, kind, occurred_on)
);
create index if not exists dentist_milestones_recent_idx on public.dentist_milestones (created_at desc) where status = 'shared';
create index if not exists dentist_milestones_dentist_idx on public.dentist_milestones (dentist_id, occurred_on desc);
alter table public.dentist_milestones enable row level security;

create table if not exists public.milestone_congrats (
  milestone_id uuid not null references public.dentist_milestones(id) on delete cascade,
  dentist_id   uuid not null references public.dentists(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (milestone_id, dentist_id)
);
alter table public.milestone_congrats enable row level security;

do $$
declare
  def text;
  kinds text[];
begin
  select pg_get_constraintdef(oid) into def from pg_constraint where conname = 'network_alerts_kind_check';
  if def is null or def like '%milestone_congrats%' then return; end if;
  -- Works for both ways Postgres writes the list: ARRAY['a'::text, ...] and
  -- '{a,b,...}'::text[]. Every lower-case word in the definition is a kind,
  -- except the words kind and text. Kinds already used by alert rows are
  -- always kept too.
  select array_agg(distinct w) into kinds from (
    select m[1] as w from regexp_matches(def, '([a-z][a-z_]*)', 'g') as m
    union
    select distinct kind from public.network_alerts
  ) x where w not in ('kind', 'text');
  if coalesce(array_length(kinds, 1), 0) < 5 then
    raise exception 'Could not read the alert kinds list (%). Nothing was changed.', def;
  end if;
  kinds := array_append(kinds, 'milestone_congrats'::text);
  execute 'alter table public.network_alerts drop constraint network_alerts_kind_check';
  execute format('alter table public.network_alerts add constraint network_alerts_kind_check check (kind = any (%L::text[]))', kinds);
end $$;

-- Check: should list 3 tables, and the alert kinds should end with milestone_congrats.
select table_name from information_schema.tables
 where table_schema = 'public' and table_name in ('dentist_special_dates', 'dentist_milestones', 'milestone_congrats');
select pg_get_constraintdef(oid) as alert_kinds from pg_constraint where conname = 'network_alerts_kind_check';
