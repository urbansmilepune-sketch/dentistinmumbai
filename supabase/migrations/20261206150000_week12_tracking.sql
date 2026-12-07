-- Week-12 active dentists (6 Dec 2026). Safe to run more than once.
--
-- Monetisation gate (Ashish, 6 Dec 2026): start monetisation only after
-- 20,000 dentists across India (students, practising and non-practising)
-- still use the app about 10 minutes a day, 12 weeks after installing.
--
-- What this adds:
--   1. dentist_app_installs: one row per dentist, the first time they opened
--      the app (their "install date").
--   2. dentist_app_days: ONE row per dentist per day (India time) with the
--      seconds spent in the app and how many times it was opened. Writes add
--      to that one row, so the table grows by at most one row per dentist per
--      day, never one row per tap (the database is on the free plan).
--   3. app_activity_ping(): the only way the website writes those two tables.
--   4. admin_week12_report(): everything the Admin "Week-12 Dentists" screen
--      shows, counted inside the database in one call.
-- All four are service-role only (the website server). Nobody can read or
-- write them from a browser or the app directly.

-- 1. Install date ---------------------------------------------------------
create table if not exists public.dentist_app_installs (
  dentist_id    uuid primary key references public.dentists(id) on delete cascade,
  installed_at  timestamptz not null default now(),
  platform      text,
  last_seen_at  timestamptz not null default now()
);
alter table public.dentist_app_installs enable row level security;
create index if not exists dentist_app_installs_installed_idx on public.dentist_app_installs (installed_at);

-- Dentists who already allowed phone alerts in the app (Dec 2026) opened it
-- before today: use that first alert sign-up as their install date.
insert into public.dentist_app_installs (dentist_id, installed_at, platform, last_seen_at)
select dentist_id, min(created_at), min(platform), max(last_seen_at)
from public.dentist_app_tokens
where coalesce(is_owner, true)
group by dentist_id
on conflict (dentist_id) do nothing;

-- 2. One row per dentist per day ------------------------------------------
create table if not exists public.dentist_app_days (
  dentist_id  uuid not null references public.dentists(id) on delete cascade,
  day         date not null,              -- India date
  seconds     integer not null default 0, -- time with the app on screen
  opens       integer not null default 0, -- times the Home screen loaded
  first_at    timestamptz not null default now(),
  last_at     timestamptz not null default now(),
  primary key (dentist_id, day)
);
alter table public.dentist_app_days enable row level security;
create index if not exists dentist_app_days_day_idx on public.dentist_app_days (day);

-- 3. The write ------------------------------------------------------------
-- p_open: the app's Home screen loaded (every app build does this).
-- p_seconds: time on screen since the last report (new app builds only).
create or replace function public.app_activity_ping(p_dentist uuid, p_seconds integer, p_open boolean, p_platform text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_day date := (now() at time zone 'Asia/Kolkata')::date;
  v_secs integer := least(greatest(coalesce(p_seconds, 0), 0), 900); -- one report covers at most 15 minutes
begin
  insert into dentist_app_installs (dentist_id, platform) values (p_dentist, p_platform)
  on conflict (dentist_id) do update set last_seen_at = now(),
    platform = coalesce(dentist_app_installs.platform, excluded.platform);

  insert into dentist_app_days (dentist_id, day, seconds, opens)
  values (p_dentist, v_day, v_secs, case when p_open then 1 else 0 end)
  on conflict (dentist_id, day) do update set
    seconds = least(dentist_app_days.seconds + excluded.seconds, 86400),
    opens = dentist_app_days.opens + excluded.opens,
    last_at = now();
end $$;

-- 4. The Admin report -----------------------------------------------------
-- "Week-12 active" (suggested 6 Dec 2026, change the defaults if Ashish picks
-- another rule): installed 12 weeks (84 days) ago or more, and in the last 7
-- complete India days opened the app on 4+ days and spent 70+ minutes in all
-- (10 minutes a day on average).
create or replace function public.admin_week12_report(p_min_minutes integer default 10, p_min_days integer default 4)
returns jsonb language sql stable security definer set search_path = public as $$
  with today as (select (now() at time zone 'Asia/Kolkata')::date as d),
  last7 as (
    select a.dentist_id,
           count(*) filter (where a.opens > 0 or a.seconds > 0) as days_opened,
           sum(a.seconds) as secs
    from dentist_app_days a, today
    where a.day between today.d - 7 and today.d - 1
    group by a.dentist_id
  ),
  people as (
    select d.id, coalesce(d.account_type, 'dentist') as account_type, d.city, d.council_state, i.installed_at,
           coalesce(u.days_opened, 0) as days_opened, coalesce(u.secs, 0) as secs
    from dentists d
    left join dentist_app_installs i on i.dentist_id = d.id
    left join last7 u on u.dentist_id = d.id
  ),
  w1_cohort as (
    select i.dentist_id, i.installed_at
    from dentist_app_installs i
    where i.installed_at <= now() - interval '7 days' and i.installed_at > now() - interval '91 days'
  ),
  w1 as (
    select c.dentist_id,
      coalesce((select d.verified_at <= c.installed_at + interval '7 days' from dentists d where d.id = c.dentist_id), false) as verified,
      (select count(*) from dentist_follows f where f.follower_id = c.dentist_id and f.created_at < c.installed_at + interval '7 days') as follows,
      (exists (select 1 from case_likes l where l.dentist_id = c.dentist_id and l.created_at >= c.installed_at and l.created_at < c.installed_at + interval '7 days')
        or exists (select 1 from network_post_likes l where l.dentist_id = c.dentist_id and l.created_at >= c.installed_at and l.created_at < c.installed_at + interval '7 days')) as liked,
      (exists (select 1 from case_comments x where x.dentist_id = c.dentist_id and x.created_at >= c.installed_at and x.created_at < c.installed_at + interval '7 days')
        or exists (select 1 from network_post_replies x where x.dentist_id = c.dentist_id and x.created_at >= c.installed_at and x.created_at < c.installed_at + interval '7 days')) as commented,
      (exists (select 1 from cases x where x.dentist_id = c.dentist_id and x.created_at >= c.installed_at and x.created_at < c.installed_at + interval '7 days')
        or exists (select 1 from network_posts x where x.dentist_id = c.dentist_id and x.created_at >= c.installed_at and x.created_at < c.installed_at + interval '7 days')) as posted
    from w1_cohort c
  ),
  reply_items as (
    select 'case'::text as kind, c.created_at,
           (select min(cc.created_at) from case_comments cc where cc.case_id = c.id and cc.dentist_id <> c.dentist_id) as first_reply
    from cases c where c.status = 'approved' and c.created_at > now() - interval '30 days'
    union all
    select 'question', p.created_at,
           (select min(r.created_at) from network_post_replies r where r.post_id = p.id and r.dentist_id <> p.dentist_id)
    from network_posts p where p.kind = 'question' and p.status = 'live' and p.created_at > now() - interval '30 days'
  ),
  feed_items as (
    select (created_at at time zone 'Asia/Kolkata')::date as day, 'cases' as src from cases where status = 'approved' and created_at > now() - interval '15 days'
    union all
    select (created_at at time zone 'Asia/Kolkata')::date, 'posts' from network_posts where status = 'live' and created_at > now() - interval '15 days'
    union all
    select (created_at at time zone 'Asia/Kolkata')::date, 'recs' from recommendations where status = 'live' and created_at > now() - interval '15 days'
  ),
  app_30 as (
    select count(distinct a.dentist_id) as n from dentist_app_days a, today where a.day >= today.d - 30
  )
  select jsonb_build_object(
    'generated_at', now(),
    'rule', jsonb_build_object('min_minutes', p_min_minutes, 'min_days', p_min_days, 'weeks', 12),
    -- Gate, split by profile type + city + council state (the website maps these to a state).
    'gate', coalesce((
      select jsonb_agg(g) from (
        select account_type, city, council_state,
               count(*) as profiles,
               count(installed_at) as installed,
               count(*) filter (where installed_at <= now() - interval '84 days') as past_12_weeks,
               count(*) filter (where installed_at <= now() - interval '84 days'
                                  and days_opened >= p_min_days and secs >= p_min_minutes * 60 * 7) as week12_active,
               count(*) filter (where installed_at is not null
                                  and days_opened >= p_min_days and secs >= p_min_minutes * 60 * 7) as active_now
        from people group by 1, 2, 3
      ) g), '[]'::jsonb),
    -- Minutes and days, last 7 complete days, dentists who opened the app.
    'usage', (
      select jsonb_build_object(
        'opened', count(*),
        'with_minutes', count(*) filter (where secs > 0),
        'avg_minutes_per_day', round(coalesce(sum(secs)::numeric / nullif(sum(days_opened), 0), 0) / 60, 1),
        'days_1', count(*) filter (where days_opened = 1),
        'days_2_3', count(*) filter (where days_opened between 2 and 3),
        'days_4_6', count(*) filter (where days_opened between 4 and 6),
        'days_7', count(*) filter (where days_opened >= 7)
      ) from people where days_opened > 0),
    'daily', coalesce((
      select jsonb_agg(x order by x.day) from (
        select a.day, count(*) as dentists, round(sum(a.seconds)::numeric / 60) as minutes
        from dentist_app_days a, today where a.day >= today.d - 13 group by a.day
      ) x), '[]'::jsonb),
    'installs_by_week', coalesce((
      select jsonb_agg(x order by x.week) from (
        select date_trunc('week', installed_at at time zone 'Asia/Kolkata')::date as week, count(*) as installs
        from dentist_app_installs where installed_at > now() - interval '84 days' group by 1
      ) x), '[]'::jsonb),
    'week1', (
      select jsonb_build_object(
        'cohort', count(*),
        'verified', count(*) filter (where verified),
        'followed_any', count(*) filter (where follows >= 1),
        'followed_3', count(*) filter (where follows >= 3),
        'avg_follows', round(coalesce(avg(follows), 0), 1),
        'liked', count(*) filter (where liked),
        'commented', count(*) filter (where commented),
        'posted', count(*) filter (where posted),
        'activated', count(*) filter (where follows >= 3 and (liked or commented or posted))
      ) from w1),
    'replies', coalesce((
      select jsonb_agg(x) from (
        select kind, count(*) as items, count(first_reply) as replied,
               count(*) filter (where first_reply <= created_at + interval '2 hours') as within_2h,
               round((percentile_cont(0.5) within group (order by extract(epoch from first_reply - created_at) / 60)
                      filter (where first_reply is not null))::numeric) as median_minutes
        from reply_items group by kind
      ) x), '[]'::jsonb),
    'feed', coalesce((
      select jsonb_agg(x order by x.day) from (
        select day, count(*) as items,
               count(*) filter (where src = 'cases') as cases,
               count(*) filter (where src = 'posts') as posts,
               count(*) filter (where src = 'recs') as recs
        from feed_items, today where day between today.d - 13 and today.d group by day
      ) x), '[]'::jsonb),
    'invites', (
      select jsonb_build_object(
        'sent', (select count(*) from analytics_events where event_type = 'invite_share' and created_at > now() - interval '30 days'),
        'senders', (select count(distinct dentist_id) from analytics_events where event_type = 'invite_share' and created_at > now() - interval '30 days'),
        'accepted', (select count(*) from dentists n where n.created_at > now() - interval '30 days' and n.ref is not null
                       and exists (select 1 from dentists m where m.id <> n.id and upper(m.invite_code) = upper(btrim(n.ref)))),
        'app_dentists_30d', (select n from app_30)
      ))
  )
$$;

revoke all on table public.dentist_app_installs, public.dentist_app_days from anon, authenticated;
revoke all on function public.app_activity_ping(uuid, integer, boolean, text) from public, anon, authenticated;
revoke all on function public.admin_week12_report(integer, integer) from public, anon, authenticated;
grant execute on function public.app_activity_ping(uuid, integer, boolean, text) to service_role;
grant execute on function public.admin_week12_report(integer, integer) to service_role;

-- Check: install rows copied from phone alerts, and the report runs.
select count(*) as installs_so_far from public.dentist_app_installs;
select public.admin_week12_report() -> 'usage' as usage_check;
