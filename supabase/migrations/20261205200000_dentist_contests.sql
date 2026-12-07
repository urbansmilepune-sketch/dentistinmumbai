-- DentistIn Contests (Case of the Month, Dental Photo of the Month).
-- Rules: contests rules draft + mockup, agreed with Ashish 5 Dec 2026.
-- Run by hand in the Supabase SQL editor. Safe to run more than once.
-- Nothing shows to dentists until CONTESTS_ENABLED=true in Vercel.
--
--   - No judges. The entry with the most likes from verified dentists
--     (dentists.verified_at set) in the contest month wins; ties go to the
--     entry that reached its count first. Top 3 are recognised.
--   - To enter: verification badge + at least 100 followers.
--   - One like per dentist per entry, none on your own entry. Case entries
--     count the normal case likes (case_likes); photo entries use
--     contest_likes.
--   - Ask for likes: sharing on the dentist's own WhatsApp is not limited
--     or counted (we can't, and shouldn't, limit their own number). Asks
--     sent INSIDE DentistIn (an in-app alert to a colleague) are limited to
--     5 per entry per month, one per colleague (Ashish, 5 Dec 2026).
-- Everything is read and written through the service role (website + app
-- API routes), so RLS is on with no policies.

-- 1. Dentist fields the tracks need. verified_at also comes from the
--    verified-opinions SQL; adding it here again is harmless.
alter table public.dentists add column if not exists verified_at timestamptz;
-- gender already exists (profile: male, female, other, prefer not to say);
-- no check is added so those keep saving.
alter table public.dentists add column if not exists gender text;
alter table public.dentists drop constraint if exists dentists_gender_check;

-- 2. Contest types. Each type has its own submission form and tracks; the
--    rules are shared. More types can be added as rows later.
create table if not exists public.contest_types (
  slug        text primary key,
  name        text not null,
  submission  text not null check (submission in ('case', 'photo')),
  tracks      text[] not null,
  reward_text text,
  active      boolean not null default true,
  sort        smallint not null default 0
);
alter table public.contest_types enable row level security;

insert into public.contest_types (slug, name, submission, tracks, reward_text, sort) values
  ('case-of-the-month', 'Case of the Month', 'case',
   array['national', 'city', 'endo', 'prostho', 'ortho', 'implant', 'female', 'male', 'student'],
   'Winner: cash, dental materials or equipment. Top 3: named case, featured page and certificate.', 1),
  ('photo-of-the-month', 'Dental Photo of the Month', 'photo',
   array['national', 'city', 'female', 'male', 'student'],
   'Winner: cash, dental materials or equipment. Top 3: featured page and certificate.', 2)
on conflict (slug) do nothing;

-- 3. One contest per type per month. Times are India time.
create table if not exists public.contests (
  id               uuid primary key default gen_random_uuid(),
  type_slug        text not null references public.contest_types(slug),
  month            date not null,                 -- first day of the month
  opens_at         timestamptz not null,
  entries_close_at timestamptz not null,
  likes_close_at   timestamptz not null,          -- last moment a like counts
  status           text not null default 'open' check (status in ('open', 'checking', 'results')),
  created_at       timestamptz not null default now(),
  unique (type_slug, month)
);
alter table public.contests enable row level security;

-- 4. Entries. Track fields (city, gender, student, department) are copied
--    when the dentist enters, so the lists don't move if a profile changes.
create table if not exists public.contest_entries (
  id             uuid primary key default gen_random_uuid(),
  contest_id     uuid not null references public.contests(id) on delete cascade,
  dentist_id     uuid not null references public.dentists(id) on delete cascade,
  case_id        uuid references public.cases(id) on delete cascade,
  photo_url      text,
  caption        text check (char_length(caption) <= 200),
  department     text check (department in ('endo', 'prostho', 'ortho', 'implant')),
  city           text,
  gender         text,
  student        boolean not null default false,
  status         text not null default 'active' check (status in ('active', 'removed')),
  removed_reason text,
  created_at     timestamptz not null default now(),
  check (case_id is not null or photo_url is not null),
  unique (contest_id, case_id)
);
create index if not exists contest_entries_contest_idx on public.contest_entries (contest_id, status);
create index if not exists contest_entries_dentist_idx on public.contest_entries (dentist_id, created_at desc);
alter table public.contest_entries enable row level security;

-- 5. Likes on photo entries (case entries use case_likes).
create table if not exists public.contest_likes (
  id         uuid primary key default gen_random_uuid(),
  entry_id   uuid not null references public.contest_entries(id) on delete cascade,
  dentist_id uuid not null references public.dentists(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (entry_id, dentist_id)
);
create index if not exists contest_likes_entry_idx on public.contest_likes (entry_id);
alter table public.contest_likes enable row level security;

-- 6. In-app "ask for likes": one row per colleague asked (max 5 per entry,
--    checked by the API). WhatsApp shares are not stored.
create table if not exists public.contest_asks (
  id           uuid primary key default gen_random_uuid(),
  entry_id     uuid not null references public.contest_entries(id) on delete cascade,
  dentist_id   uuid not null references public.dentists(id) on delete cascade,
  recipient_id uuid references public.dentists(id) on delete cascade,
  created_at   timestamptz not null default now()
);
-- First run of this file (5 Dec) made contest_asks without recipient_id.
alter table public.contest_asks add column if not exists recipient_id uuid references public.dentists(id) on delete cascade;
create unique index if not exists contest_asks_entry_recipient_idx on public.contest_asks (entry_id, recipient_id);
create index if not exists contest_asks_entry_idx on public.contest_asks (entry_id);
alter table public.contest_asks enable row level security;

-- The colleague gets a DentistIn alert ("asked you to like their entry").
alter table public.network_alerts drop constraint if exists network_alerts_kind_check;
alter table public.network_alerts add constraint network_alerts_kind_check
  check (kind in ('follow', 'case_like', 'case_comment', 'post_reply', 'helpful', 'opinion_request', 'recommended',
                  'thanks', 'welcome', 'mentor_request', 'mentor_accepted', 'corner_reply', 'help_offer', 'help_accepted',
                  'teacher_tag', 'milestone_congrats', 'contest_ask'));

-- Clinical Excellence (Ashish, 5 Dec 2026): picked by DentistIn (the
-- company) in Admin > Contests, per track, with a short public reason.
create table if not exists public.contest_awards (
  id              uuid primary key default gen_random_uuid(),
  contest_id      uuid not null references public.contests(id) on delete cascade,
  track           text not null default 'national',
  title           text not null check (title in ('excellence')),
  entry_id        uuid not null references public.contest_entries(id) on delete cascade,
  reason          text check (char_length(reason) <= 300),
  picked_by_email text,
  created_at      timestamptz not null default now(),
  unique (contest_id, track, title)
);
alter table public.contest_awards enable row level security;

-- 7. Counted likes per entry: only verified dentists, never the entrant,
--    only inside the contest month. reached_at = when the last counted like
--    came in (the earlier one wins a tie).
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
      join public.dentists d on d.id = l.liker_id and d.verified_at is not null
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

-- Follower counts of a contest's entrants in one grouped query (6 Dec 2026),
-- so the Race to 100 never hits the 1,000-row read limit. One row per entrant.
create or replace function public.contest_follower_counts(p_contest uuid)
returns table (dentist_id uuid, followers integer)
language sql stable security definer set search_path = public as $$
  select o.dentist_id, count(f.follower_id)::integer
    from (select distinct dentist_id from public.contest_entries
           where contest_id = p_contest and status = 'active') o
    left join public.dentist_follows f on f.following_id = o.dentist_id
   group by o.dentist_id
$$;
revoke all on function public.contest_follower_counts(uuid) from public, anon, authenticated;
grant execute on function public.contest_follower_counts(uuid) to service_role;
