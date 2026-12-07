-- Dentist communities (mockup approved by Ashish 6 Dec 2026,
-- https://claude.ai/artifact/Q3kj5moqGjbsg8J9AA11wQ). Run by hand in the
-- Supabase SQL editor. Safe to run more than once.
--
-- Any verified dentist can start up to 2 communities (study club, college
-- batch, city group, specialty group) and invite colleagues with a link.
-- Members share cases, questions, polls and posts; the admin posts events.
-- Everything stays inside the community: these posts never show in the
-- public feed, /cases or Google. Read and written only through the service
-- role (website and app API routes), so RLS is on with no policies.

-- 1. Communities.
create table if not exists public.communities (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  name          text not null check (char_length(name) between 4 and 60),
  about         text check (char_length(about) <= 600),
  rules         text check (char_length(rules) <= 600),
  kind          text not null default 'study_club' check (kind in ('study_club', 'college_batch', 'city', 'specialty', 'other')),
  privacy       text not null default 'ask' check (privacy in ('open', 'ask', 'private')),
  city          text,                          -- city slug, for suggestions
  college       text,                          -- college name, for suggestions
  created_by    uuid not null references public.dentists(id) on delete cascade,
  invite_code   text not null unique,          -- ?i= on the invite link
  member_count  integer not null default 1,
  post_count    integer not null default 0,
  last_post_at  timestamptz,
  status        text not null default 'live' check (status in ('live', 'hidden')),
  price_inr     integer,                       -- paid study clubs later; unused now
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists communities_created_by_idx on public.communities (created_by);
create index if not exists communities_suggest_idx on public.communities (status, privacy, member_count desc);
alter table public.communities enable row level security;

-- 2. Members. role 'pending' = asked to join, waiting for the admin.
create table if not exists public.community_members (
  community_id uuid not null references public.communities(id) on delete cascade,
  dentist_id   uuid not null references public.dentists(id) on delete cascade,
  role         text not null default 'member' check (role in ('admin', 'moderator', 'member', 'pending')),
  via_link     boolean not null default false, -- came in through the invite link
  last_seen_at timestamptz not null default now(),
  joined_at    timestamptz not null default now(),
  primary key (community_id, dentist_id)
);
create index if not exists community_members_dentist_idx on public.community_members (dentist_id);
create index if not exists community_members_role_idx on public.community_members (community_id, role);
alter table public.community_members enable row level security;

-- 3. Posts: post, case, question, poll, event.
create table if not exists public.community_posts (
  id             uuid primary key default gen_random_uuid(),
  community_id   uuid not null references public.communities(id) on delete cascade,
  dentist_id     uuid not null references public.dentists(id) on delete cascade,
  kind           text not null default 'post' check (kind in ('post', 'case', 'question', 'poll', 'event')),
  title          text check (char_length(title) <= 120),
  body           text not null check (char_length(body) between 1 and 3000),
  photos         text[] not null default '{}',
  poll_options   text[],
  tags           text[] not null default '{}',
  patient_consent boolean not null default false,
  solved         boolean not null default false,
  pinned         boolean not null default false,
  event_at       timestamptz,
  event_place    text check (char_length(event_place) <= 120),
  status         text not null default 'live' check (status in ('live', 'hidden', 'removed')),
  report_count   integer not null default 0,
  reply_count    integer not null default 0,
  helpful_count  integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists community_posts_feed_idx on public.community_posts (community_id, status, created_at desc);
create index if not exists community_posts_dentist_idx on public.community_posts (dentist_id, created_at desc);
alter table public.community_posts enable row level security;

-- 4. Replies (opinions). helpful = the post's author marked it helpful.
create table if not exists public.community_replies (
  id            uuid primary key default gen_random_uuid(),
  post_id       uuid not null references public.community_posts(id) on delete cascade,
  community_id  uuid not null references public.communities(id) on delete cascade,
  dentist_id    uuid not null references public.dentists(id) on delete cascade,
  body          text not null check (char_length(body) between 1 and 2000),
  helpful       boolean not null default false,
  status        text not null default 'live' check (status in ('live', 'hidden', 'removed')),
  report_count  integer not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists community_replies_post_idx on public.community_replies (post_id, created_at);
create index if not exists community_replies_dentist_idx on public.community_replies (dentist_id, helpful);
alter table public.community_replies enable row level security;

-- 5. Poll votes, one per dentist per poll.
create table if not exists public.community_poll_votes (
  post_id      uuid not null references public.community_posts(id) on delete cascade,
  dentist_id   uuid not null references public.dentists(id) on delete cascade,
  option_index smallint not null check (option_index between 0 and 3),
  created_at   timestamptz not null default now(),
  primary key (post_id, dentist_id)
);
alter table public.community_poll_votes enable row level security;

-- 6. Reports. 3 reports hide a post or reply until the admin decides.
create table if not exists public.community_reports (
  id            uuid primary key default gen_random_uuid(),
  community_id  uuid not null references public.communities(id) on delete cascade,
  post_id       uuid references public.community_posts(id) on delete cascade,
  reply_id      uuid references public.community_replies(id) on delete cascade,
  reporter_id   uuid not null references public.dentists(id) on delete cascade,
  reason        text not null check (char_length(reason) <= 300),
  resolved_at   timestamptz,
  resolution    text check (resolution in ('removed', 'kept', 'member_removed')),
  created_at    timestamptz not null default now(),
  check (post_id is not null or reply_id is not null)
);
create unique index if not exists community_reports_once_idx on public.community_reports (reporter_id, coalesce(post_id, reply_id));
create index if not exists community_reports_open_idx on public.community_reports (community_id, resolved_at);
alter table public.community_reports enable row level security;

-- 7. Weekly WhatsApp/phone nudge log (one a week per dentist).
create table if not exists public.community_nudges (
  id          uuid primary key default gen_random_uuid(),
  dentist_id  uuid not null references public.dentists(id) on delete cascade,
  channel     text not null default 'none',
  summary     text,
  sent_at     timestamptz not null default now()
);
create index if not exists community_nudges_dentist_idx on public.community_nudges (dentist_id, sent_at desc);
alter table public.community_nudges enable row level security;

-- Check: should list 7 tables.
select table_name from information_schema.tables
where table_schema = 'public' and table_name in
  ('communities', 'community_members', 'community_posts', 'community_replies', 'community_poll_votes', 'community_reports', 'community_nudges')
order by table_name;
