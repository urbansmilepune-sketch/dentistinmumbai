-- dentistIN Contests: Weekly Challenge (9 Dec 2026). Safe to run more than once.
-- The weekly challenge uses the same contests (Case of the Month, Dental
-- Photo of the Month) and the same lists. A week runs Sunday 8 PM to the next
-- Sunday 8 PM India time. Entries made in the week, ranked by likes from
-- verified dentists given in the week. The week's #1 gets a Week's Best badge
-- and 7 days on Home. One like counts for both the week and the month.

-- 1. Entries made after the 25th (monthly entries closed) count for their
--    week only. Monthly rankings leave them out.
alter table public.contest_entries add column if not exists weekly_only boolean not null default false;

-- 2. Week's Best winners: one per contest type per week. Server-only table.
create table if not exists public.contest_week_winners (
  id          uuid primary key default gen_random_uuid(),
  type_slug   text not null,
  week_start  timestamptz not null,
  week_end    timestamptz not null,
  entry_id    uuid not null references public.contest_entries(id) on delete cascade,
  dentist_id  uuid not null references public.dentists(id) on delete cascade,
  likes       integer not null default 0,
  entries     integer not null default 0,
  created_at  timestamptz not null default now(),
  unique (type_slug, week_start)
);
create index if not exists contest_week_winners_dentist_idx on public.contest_week_winners (dentist_id);
create index if not exists contest_week_winners_end_idx on public.contest_week_winners (week_end desc);
alter table public.contest_week_winners enable row level security;
revoke all on public.contest_week_winners from anon, authenticated;

-- 3. The week's board: entries of one contest type made in the week, with
--    likes from verified dentists (not the owner) given in the week.
create or replace function public.contest_week_standings(p_type text, p_from timestamptz, p_to timestamptz)
returns table (entry_id uuid, likes integer, reached_at timestamptz)
language sql stable security definer set search_path = public as $$
  with e as (
    select ce.id, ce.dentist_id, ce.case_id
      from public.contest_entries ce
      join public.contests c on c.id = ce.contest_id
     where c.type_slug = p_type and ce.status = 'active'
       and ce.created_at >= p_from and ce.created_at < p_to
  ),
  l as (
    select e.id as entry_id, e.dentist_id as owner_id, cl.dentist_id as liker_id, cl.created_at
      from e join public.case_likes cl on cl.case_id = e.case_id
    union all
    select e.id, e.dentist_id, xl.dentist_id, xl.created_at
      from e join public.contest_likes xl on xl.entry_id = e.id
  ),
  counted as (
    select l.entry_id, l.created_at
      from l
      join public.dentists d on d.id = l.liker_id and d.verified_at is not null
     where l.liker_id <> l.owner_id
       and l.created_at >= p_from and l.created_at < p_to
  )
  select e.id, count(counted.entry_id)::integer, max(counted.created_at)
    from e left join counted on counted.entry_id = e.id
   group by e.id
$$;
revoke all on function public.contest_week_standings(text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.contest_week_standings(text, timestamptz, timestamptz) to service_role;

-- Check: should show 3 rows (column, table, function).
select 'weekly_only column' as item, count(*) from information_schema.columns where table_schema = 'public' and table_name = 'contest_entries' and column_name = 'weekly_only'
union all select 'contest_week_winners table', count(*) from information_schema.tables where table_schema = 'public' and table_name = 'contest_week_winners'
union all select 'contest_week_standings function', count(*) from pg_proc where proname = 'contest_week_standings';
