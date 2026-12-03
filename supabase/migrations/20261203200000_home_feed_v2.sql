-- App Home v2 (3 Dec 2026, mockup approved by Ashish:
-- /mnt/project-files/app-home-feed/mockup.html).
--
-- Posts on any topic: a topic tag, up to 4 photos, an optional poll, and
-- likes. Run by hand in the Supabase SQL editor. Safe to run more than once.
-- Until it runs, the app and website keep working: posts go out without a
-- topic, photos or poll, and the Like button on posts stays hidden.
-- All new tables are server-only (RLS on, no policies).

-- 1. Topic, photos, poll and like count on posts.
alter table public.network_posts add column if not exists topic text;
alter table public.network_posts add column if not exists photos text[] not null default '{}';
alter table public.network_posts add column if not exists poll_options text[];
alter table public.network_posts add column if not exists like_count integer not null default 0;
do $$ begin
  alter table public.network_posts add constraint network_posts_topic_check
    check (topic is null or topic in ('case', 'lab', 'product', 'practice', 'job', 'other'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.network_posts add constraint network_posts_poll_check
    check (poll_options is null or array_length(poll_options, 1) between 2 and 4);
exception when duplicate_object then null; end $$;
create index if not exists network_posts_topic_idx on public.network_posts (topic, created_at desc) where status = 'live';

-- 2. One poll vote per dentist per post.
create table if not exists public.network_post_votes (
  post_id      uuid not null references public.network_posts(id) on delete cascade,
  dentist_id   uuid not null references public.dentists(id) on delete cascade,
  option_index smallint not null check (option_index between 0 and 3),
  created_at   timestamptz not null default now(),
  primary key (post_id, dentist_id)
);
alter table public.network_post_votes enable row level security;

-- 3. Likes on posts.
create table if not exists public.network_post_likes (
  post_id    uuid not null references public.network_posts(id) on delete cascade,
  dentist_id uuid not null references public.dentists(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, dentist_id)
);
create index if not exists network_post_likes_dentist_idx on public.network_post_likes (dentist_id);
alter table public.network_post_likes enable row level security;

-- Check: should show 4 columns and 2 tables.
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'network_posts' and column_name in ('topic', 'photos', 'poll_options', 'like_count')
union all
select table_name from information_schema.tables
where table_schema = 'public' and table_name in ('network_post_votes', 'network_post_likes');
