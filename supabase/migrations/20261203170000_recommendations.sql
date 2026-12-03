-- Dentist recommendations, step 1 (approved 3 Dec 2026,
-- recommendations/mockup.html). Run by hand in the Supabase SQL editor.
-- Safe to run more than once.
--
-- A verified dentist recommends a course, an event or a visiting consultant
-- they have used, with one real reason and any connection disclosed.
-- One recommendation per dentist per item; they can change or withdraw it.
-- Companies and organisers can never add, edit, hide or reorder these.
-- 'product' is reserved for step 2 (product list).
--
-- Later (Ashish, 3 Dec 2026): dentists may earn from recommendations.
-- Payouts will hang off recommendations.id in their own table, so nothing
-- here has to change. Anything that earns must set connection = 'paid'
-- (shown next to the name and not counted in "Recommended by").
--
-- Everything is read and written through the service role (API routes), so
-- RLS is on with no public policies.

create table if not exists public.recommendations (
  id           uuid primary key default gen_random_uuid(),
  dentist_id   uuid not null references public.dentists(id) on delete cascade,
  item_type    text not null check (item_type in ('event', 'consultant', 'product')),
  item_id      uuid not null,
  used_how     text not null check (used_how in ('attended', 'attended_earlier', 'worked_with', 'sent_patients', 'used_6m', 'used_under_6m')),
  reason       text not null check (char_length(reason) between 20 and 200),
  connection   text not null default 'none' check (connection in ('none', 'samples', 'speaker', 'paid')),
  status       text not null default 'live' check (status in ('live', 'withdrawn', 'hidden')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (dentist_id, item_type, item_id)
);
create index if not exists recommendations_item_idx on public.recommendations (item_type, item_id, status);
create index if not exists recommendations_dentist_idx on public.recommendations (dentist_id, status);
create index if not exists recommendations_recent_idx on public.recommendations (status, updated_at desc);
alter table public.recommendations enable row level security;

-- Bell alert "Dr X recommended you" for consultants.
alter table public.network_alerts drop constraint if exists network_alerts_kind_check;
alter table public.network_alerts add constraint network_alerts_kind_check
  check (kind in ('follow', 'case_like', 'case_comment', 'post_reply', 'helpful', 'opinion_request', 'recommended'));
