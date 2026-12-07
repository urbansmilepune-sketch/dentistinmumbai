-- DentistIn Contests, last fix-up (7 Dec 2026). Run once in the Supabase SQL
-- editor. Safe to run twice. Deletes nothing.
--
-- File 2 stopped at its alert step: other features have since added alert
-- kinds (thanks, welcome, mentor, help, milestone ...), and file 2's list
-- didn't have them. This keeps every current kind and adds contest_ask,
-- then creates the Clinical Excellence table that file 2 never reached.

alter table public.network_alerts drop constraint if exists network_alerts_kind_check;
alter table public.network_alerts add constraint network_alerts_kind_check
  check (kind in ('follow', 'case_like', 'case_comment', 'post_reply', 'helpful', 'opinion_request', 'recommended',
                  'thanks', 'welcome', 'mentor_request', 'mentor_accepted', 'corner_reply', 'help_offer', 'help_accepted',
                  'teacher_tag', 'milestone_congrats', 'contest_ask'));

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
