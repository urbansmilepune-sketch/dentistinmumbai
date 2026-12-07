-- "Say Thanks" (6 Dec 2026, features dentists will love, batch 1).
--
-- A dentist thanks a colleague for a reply that helped them: one tap, with
-- an optional short note. Their profile then shows "Helped N colleagues"
-- and the latest thank-you notes. One thanks per dentist per reply.
--
-- Run by hand in the Supabase SQL editor. Safe to run more than once.
-- Server-only table (RLS on, no policies): the site reads and writes it with
-- the service key after checking who is signed in. The site keeps working
-- before this runs; the Say Thanks button just says it is switched on soon.

create table if not exists public.dentist_thanks (
  id              uuid primary key default gen_random_uuid(),
  from_id         uuid not null references public.dentists(id) on delete cascade,
  to_id           uuid not null references public.dentists(id) on delete cascade,
  -- Exactly one of these: a reply on a case, or a reply on a post.
  case_comment_id uuid references public.case_comments(id) on delete cascade,
  post_reply_id   uuid references public.network_post_replies(id) on delete cascade,
  case_id         uuid references public.cases(id) on delete cascade,
  post_id         uuid references public.network_posts(id) on delete cascade,
  note            text check (note is null or char_length(note) <= 140),
  hidden          boolean not null default false,
  created_at      timestamptz not null default now(),
  constraint dentist_thanks_not_self check (from_id <> to_id),
  constraint dentist_thanks_one_target check ((case_comment_id is null) <> (post_reply_id is null))
);
create unique index if not exists dentist_thanks_comment_uniq on public.dentist_thanks (from_id, case_comment_id) where case_comment_id is not null;
create unique index if not exists dentist_thanks_reply_uniq on public.dentist_thanks (from_id, post_reply_id) where post_reply_id is not null;
create index if not exists dentist_thanks_to_idx on public.dentist_thanks (to_id, created_at desc);
create index if not exists dentist_thanks_from_idx on public.dentist_thanks (from_id, created_at desc);
alter table public.dentist_thanks enable row level security;

-- New alert kind: "Dr X thanked you".
alter table public.network_alerts drop constraint if exists network_alerts_kind_check;
alter table public.network_alerts add constraint network_alerts_kind_check
  check (kind in ('follow', 'case_like', 'case_comment', 'post_reply', 'helpful', 'opinion_request', 'recommended', 'thanks'));

-- Check: should say dentist_thanks.
select table_name from information_schema.tables
where table_schema = 'public' and table_name = 'dentist_thanks';
