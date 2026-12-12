-- Contests for students (12 Dec 2026, student plan step 4).
-- Run AFTER student-verification/1-run-in-supabase.sql (it adds
-- dentists.student_verified_at, dentists.college_id and the colleges table).
-- Run once in the Supabase SQL editor. Safe to run twice. Changes no likes.
--
--   1. contest_entries.college_id: the student's college at entry time, for
--      the "My College" track and its monthly Mr Dentist / Miss Dentist.
--   2. Likes and followers from VERIFIED STUDENTS (college ID approved)
--      count like likes and followers from dentists with the badge.
--      Before this, only dentists.verified_at counted.

-- 1. College on each entry
alter table public.contest_entries add column if not exists college_id uuid references public.colleges(id) on delete set null;
create index if not exists contest_entries_college_idx on public.contest_entries (contest_id, college_id) where college_id is not null;

-- Fill it in for student entries already made.
update public.contest_entries ce
   set college_id = d.college_id
  from public.dentists d
 where d.id = ce.dentist_id and ce.student = true and ce.college_id is null and d.college_id is not null;

-- 2a. Month standings: verified dentists + verified students
create or replace function public.contest_standings(p_contest uuid)
returns table (entry_id uuid, likes integer, reached_at timestamptz)
language sql stable security definer set search_path = public as $$
  with c as (
    select opens_at, likes_close_at from public.contests where id = p_contest
  ),
  e as (
    select id, dentist_id, case_id from public.contest_entries
    where contest_id = p_contest and status = 'active'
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
      join public.dentists d on d.id = l.liker_id and (d.verified_at is not null or d.student_verified_at is not null)
      cross join c
     where l.liker_id <> l.owner_id
       and l.created_at >= c.opens_at and l.created_at <= c.likes_close_at
  )
  select e.id, count(counted.entry_id)::integer, max(counted.created_at)
    from e left join counted on counted.entry_id = e.id
   group by e.id
$$;
revoke all on function public.contest_standings(uuid) from public, anon, authenticated;
grant execute on function public.contest_standings(uuid) to service_role;

-- 2b. Week standings (weekly challenge), same rule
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
      join public.dentists d on d.id = l.liker_id and (d.verified_at is not null or d.student_verified_at is not null)
     where l.liker_id <> l.owner_id
       and l.created_at >= p_from and l.created_at < p_to
  )
  select e.id, count(counted.entry_id)::integer, max(counted.created_at)
    from e left join counted on counted.entry_id = e.id
   group by e.id
$$;
revoke all on function public.contest_week_standings(text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.contest_week_standings(text, timestamptz, timestamptz) to service_role;

-- 2c. Follower counts for the Race (100 for dentists, 25 for students)
drop function if exists public.contest_follower_counts(uuid);
create function public.contest_follower_counts(p_contest uuid)
returns table (dentist_id uuid, followers integer, verified_only boolean)
language sql stable security definer set search_path = public as $$
  select o.dentist_id, count(d.id)::integer, true
    from (select distinct dentist_id from public.contest_entries
           where contest_id = p_contest and status = 'active') o
    left join public.dentist_follows f on f.following_id = o.dentist_id
    left join public.dentists d on d.id = f.follower_id and (d.verified_at is not null or d.student_verified_at is not null)
   group by o.dentist_id
$$;
revoke all on function public.contest_follower_counts(uuid) from public, anon, authenticated;
grant execute on function public.contest_follower_counts(uuid) to service_role;

-- CHECK: should show 2 rows, both 1.
select 'college_id column' as item, count(*) from information_schema.columns where table_schema = 'public' and table_name = 'contest_entries' and column_name = 'college_id'
union all select 'standings count students', count(*) from pg_proc where proname = 'contest_standings' and prosrc like '%student_verified_at%';
