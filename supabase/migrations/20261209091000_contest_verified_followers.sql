-- DentistIn Contests security fix (9 Dec 2026): only followers WITH the
-- verification badge count toward the 100-follower prize rule (Ashish's
-- decision). Fake sign-ups can follow, so they must not push anyone to 100.
-- Run once in the Supabase SQL editor. Safe to run twice. Changes no data.
-- The website works before and after; until this runs it counts verified
-- followers a slower way.

drop function if exists public.contest_follower_counts(uuid);
create function public.contest_follower_counts(p_contest uuid)
returns table (dentist_id uuid, followers integer, verified_only boolean)
language sql stable security definer set search_path = public as $$
  select o.dentist_id, count(d.id)::integer, true
    from (select distinct dentist_id from public.contest_entries
           where contest_id = p_contest and status = 'active') o
    left join public.dentist_follows f on f.following_id = o.dentist_id
    left join public.dentists d on d.id = f.follower_id and d.verified_at is not null
   group by o.dentist_id
$$;
revoke all on function public.contest_follower_counts(uuid) from public, anon, authenticated;
grant execute on function public.contest_follower_counts(uuid) to service_role;

-- CHECK (should show: true)
select pg_get_function_result('public.contest_follower_counts(uuid)'::regprocedure) like '%verified_only%' as verified_only_ready;
