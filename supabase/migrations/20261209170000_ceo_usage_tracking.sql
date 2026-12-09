-- CEO admin: live users, minutes on the website, and which pages/screens
-- dentists use (9 Dec 2026). Run once in Supabase SQL editor. Safe to re-run.
--
--   dentist_presence     one row per dentist: when they were last seen and where
--   dentist_web_days     one row per dentist per India day per surface: seconds on screen
--   dentist_feature_days one row per dentist per India day per page: times opened
--   web_activity_ping()  the only write, called by /api/me/ping (service role)
--
-- No patient data. Nothing here is readable by dentists or the public.

create table if not exists public.dentist_presence (
  dentist_id   uuid primary key references public.dentists(id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  surface      text not null default 'clinic',  -- clinic | india | app
  page         text
);
alter table public.dentist_presence enable row level security;
create index if not exists dentist_presence_seen_idx on public.dentist_presence (last_seen_at desc);

create table if not exists public.dentist_web_days (
  dentist_id uuid not null references public.dentists(id) on delete cascade,
  day        date not null,
  surface    text not null,
  seconds    integer not null default 0,
  first_at   timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  primary key (dentist_id, day, surface)
);
alter table public.dentist_web_days enable row level security;
create index if not exists dentist_web_days_day_idx on public.dentist_web_days (day);

create table if not exists public.dentist_feature_days (
  dentist_id uuid not null references public.dentists(id) on delete cascade,
  day        date not null,
  feature    text not null,   -- '<surface>:<page>', e.g. india:cases, app:patients
  opens      integer not null default 0,
  primary key (dentist_id, day, feature)
);
alter table public.dentist_feature_days enable row level security;
create index if not exists dentist_feature_days_day_idx on public.dentist_feature_days (day);

create or replace function public.web_activity_ping(
  p_dentist uuid, p_surface text, p_page text, p_seconds integer, p_new_page boolean
) returns void language plpgsql security definer set search_path = public as $$
declare
  v_day date := (now() at time zone 'Asia/Kolkata')::date;
  v_surface text := case when p_surface in ('clinic', 'india', 'app') then p_surface else 'clinic' end;
  v_page text := left(regexp_replace(lower(coalesce(p_page, 'home')), '[^a-z0-9-]', '', 'g'), 40);
  v_secs integer := least(greatest(coalesce(p_seconds, 0), 0), 120); -- one ping covers at most 2 minutes
begin
  if v_page = '' then v_page := 'home'; end if;

  insert into dentist_presence (dentist_id, last_seen_at, surface, page)
  values (p_dentist, now(), v_surface, v_page)
  on conflict (dentist_id) do update set last_seen_at = now(), surface = excluded.surface, page = excluded.page;

  if v_secs > 0 then
    insert into dentist_web_days (dentist_id, day, surface, seconds)
    values (p_dentist, v_day, v_surface, v_secs)
    on conflict (dentist_id, day, surface) do update set
      seconds = least(dentist_web_days.seconds + excluded.seconds, 86400), last_at = now();
  end if;

  if p_new_page then
    insert into dentist_feature_days (dentist_id, day, feature, opens)
    values (p_dentist, v_day, v_surface || ':' || v_page, 1)
    on conflict (dentist_id, day, feature) do update set opens = dentist_feature_days.opens + 1;
  end if;
end $$;

revoke all on function public.web_activity_ping(uuid, text, text, integer, boolean) from public, anon, authenticated;
grant execute on function public.web_activity_ping(uuid, text, text, integer, boolean) to service_role;
