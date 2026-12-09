-- Tag Colleagues (9 Dec 2026, approved mockup
-- https://claude.ai/artifact/6QnYEom9LnaoKkDwWZXrA9). Run once in the
-- Supabase SQL editor. Safe to run twice. Deletes nothing.
--
-- A dentist can tag up to 10 colleagues on a case or post, or @mention them
-- in a reply. The tagged dentist gets an alert, can remove themselves, hide
-- the case from their profile, or stop that person tagging them.
-- Tag settings (who can tag me, tag alerts, review tags first) live in the
-- existing dentists.network_alert_prefs jsonb, so no new dentists column.

-- 1. One row per tagged dentist per case / post / reply.
create table if not exists public.dentist_tags (
  id                uuid primary key default gen_random_uuid(),
  tagger_id         uuid not null references public.dentists(id) on delete cascade,
  tagged_id         uuid not null references public.dentists(id) on delete cascade,
  -- what the tag is on: a case, a Home post, a case reply or a post reply
  target            text not null check (target in ('case', 'post', 'case_comment', 'post_reply')),
  target_id         uuid not null,
  -- the case or post it belongs to (a reply's parent), for links and cleanup
  case_id           uuid references public.cases(id) on delete cascade,
  post_id           uuid references public.network_posts(id) on delete cascade,
  -- live = shown; pending = waiting for the tagged dentist's OK (Review Tags First);
  -- removed = the tagged dentist removed themselves
  status            text not null default 'live' check (status in ('live', 'pending', 'removed')),
  hidden_on_profile boolean not null default false,
  created_at        timestamptz not null default now(),
  constraint dentist_tags_unique unique (target, target_id, tagged_id),
  constraint dentist_tags_no_self check (tagger_id <> tagged_id)
);
create index if not exists dentist_tags_tagged_idx on public.dentist_tags (tagged_id, created_at desc);
create index if not exists dentist_tags_target_idx on public.dentist_tags (target, target_id);
create index if not exists dentist_tags_tagger_idx on public.dentist_tags (tagger_id, created_at desc);
-- Server only (service role). No policies = nobody else can read or write.
alter table public.dentist_tags enable row level security;

-- 2. "Stop Dr X Tagging Me".
create table if not exists public.dentist_tag_blocks (
  dentist_id  uuid not null references public.dentists(id) on delete cascade,
  tagger_id   uuid not null references public.dentists(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (dentist_id, tagger_id)
);
alter table public.dentist_tag_blocks enable row level security;

-- 3. Two new alert kinds: 'tag' (on a case or post) and 'mention' (in a reply).
-- Keeps every kind that exists today.
alter table public.network_alerts drop constraint if exists network_alerts_kind_check;
alter table public.network_alerts add constraint network_alerts_kind_check
  check (kind in ('follow', 'case_like', 'case_comment', 'post_reply', 'helpful', 'opinion_request', 'recommended',
                  'thanks', 'welcome', 'mentor_request', 'mentor_accepted', 'corner_reply', 'help_offer', 'help_accepted',
                  'teacher_tag', 'milestone_congrats', 'contest_ask', 'tag', 'mention'));

-- CHECK (should show: tags_table true, blocks_table true, kinds_ok true)
select to_regclass('public.dentist_tags') is not null as tags_table,
       to_regclass('public.dentist_tag_blocks') is not null as blocks_table,
       pg_get_constraintdef(oid) like '%mention%' as kinds_ok
  from pg_constraint where conname = 'network_alerts_kind_check';
