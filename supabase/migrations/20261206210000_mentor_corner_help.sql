-- Features dentists will love, batch 3 (6 Dec 2026):
--   1. A senior to ask: mentor_profiles + mentorships
--   2. Difficult patient corner: corner_posts + corner_replies (dentists
--      only, can post anonymously, never shown to patients or Google)
--   3. Help in a crisis: help_requests + help_offers (lend equipment or
--      cover a day; phone numbers are shared only after the asker accepts)
--   4. Five new alert kinds.
--
-- Run by hand in the Supabase SQL editor, after dentists-love/1 and /2.
-- Safe to run more than once. All tables are server-only (RLS on, no
-- policies): the site reads and writes them with the service key after
-- checking who is signed in. Until this runs the three pages say they open
-- soon.

-- 1. Mentors
create table if not exists public.mentor_profiles (
  dentist_id   uuid primary key references public.dentists(id) on delete cascade,
  topics       text[] not null default '{}',
  note         text check (note is null or char_length(note) <= 300),
  open         boolean not null default true,
  max_mentees  integer not null default 5 check (max_mentees between 1 and 20),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.mentor_profiles enable row level security;

create table if not exists public.mentorships (
  id            uuid primary key default gen_random_uuid(),
  mentor_id     uuid not null references public.dentists(id) on delete cascade,
  mentee_id     uuid not null references public.dentists(id) on delete cascade,
  topic         text,
  intro         text not null check (char_length(intro) between 10 and 600),
  status        text not null default 'pending' check (status in ('pending', 'active', 'declined', 'ended')),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz,
  constraint mentorships_not_self check (mentor_id <> mentee_id),
  constraint mentorships_pair unique (mentor_id, mentee_id)
);
create index if not exists mentorships_mentor_idx on public.mentorships (mentor_id, status);
create index if not exists mentorships_mentee_idx on public.mentorships (mentee_id, status);
alter table public.mentorships enable row level security;

-- 2. Difficult patient corner
create table if not exists public.corner_posts (
  id           uuid primary key default gen_random_uuid(),
  dentist_id   uuid not null references public.dentists(id) on delete cascade,
  anonymous    boolean not null default true,
  body         text not null check (char_length(body) between 20 and 2000),
  status       text not null default 'live' check (status in ('live', 'hidden')),
  reply_count  integer not null default 0,
  created_at   timestamptz not null default now()
);
create index if not exists corner_posts_feed_idx on public.corner_posts (status, created_at desc);
alter table public.corner_posts enable row level security;

create table if not exists public.corner_replies (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references public.corner_posts(id) on delete cascade,
  dentist_id  uuid not null references public.dentists(id) on delete cascade,
  anonymous   boolean not null default false,
  body        text not null check (char_length(body) between 2 and 1000),
  created_at  timestamptz not null default now()
);
create index if not exists corner_replies_post_idx on public.corner_replies (post_id, created_at);
alter table public.corner_replies enable row level security;

create table if not exists public.corner_reports (
  post_id     uuid references public.corner_posts(id) on delete cascade,
  reply_id    uuid references public.corner_replies(id) on delete cascade,
  dentist_id  uuid not null references public.dentists(id) on delete cascade,
  reason      text,
  created_at  timestamptz not null default now()
);
alter table public.corner_reports enable row level security;

-- 3. Help in a crisis
create table if not exists public.help_requests (
  id           uuid primary key default gen_random_uuid(),
  dentist_id   uuid not null references public.dentists(id) on delete cascade,
  kind         text not null check (kind in ('equipment', 'cover', 'other')),
  body         text not null check (char_length(body) between 10 and 600),
  city         text,
  area         text check (area is null or char_length(area) <= 80),
  needed_by    date,
  status       text not null default 'open' check (status in ('open', 'resolved', 'closed')),
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz
);
create index if not exists help_requests_city_idx on public.help_requests (status, city, created_at desc);
alter table public.help_requests enable row level security;

create table if not exists public.help_offers (
  id          uuid primary key default gen_random_uuid(),
  request_id  uuid not null references public.help_requests(id) on delete cascade,
  dentist_id  uuid not null references public.dentists(id) on delete cascade,
  note        text check (note is null or char_length(note) <= 300),
  status      text not null default 'offered' check (status in ('offered', 'accepted')),
  created_at  timestamptz not null default now(),
  constraint help_offers_once unique (request_id, dentist_id)
);
create index if not exists help_offers_request_idx on public.help_offers (request_id);
alter table public.help_offers enable row level security;

-- 4. Alert kinds
alter table public.network_alerts drop constraint if exists network_alerts_kind_check;
alter table public.network_alerts add constraint network_alerts_kind_check
  check (kind in ('follow', 'case_like', 'case_comment', 'post_reply', 'helpful', 'opinion_request', 'recommended', 'thanks', 'welcome',
                  'mentor_request', 'mentor_accepted', 'corner_reply', 'help_offer', 'help_accepted'));

-- Check: should list 7 tables.
select table_name from information_schema.tables
where table_schema = 'public'
  and table_name in ('mentor_profiles', 'mentorships', 'corner_posts', 'corner_replies', 'corner_reports', 'help_requests', 'help_offers')
order by table_name;
