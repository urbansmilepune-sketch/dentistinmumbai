-- Verified badge, Ask DentistIn share card, Ask colleagues (1 Dec 2026).
-- Builds #1 and #2 of the "DentistIn Unavoidable" plan.
-- Run once in the Supabase SQL Editor. Safe to run twice.
-- The app keeps working before this runs: the new parts stay hidden or
-- say "opens soon".

-- 1. Verification details on dentists. is_verified already exists (Admin >
--    Dentists toggle); these add the State Dental Council, when the dentist
--    asked to be checked, when we verified them, and why we could not.
alter table public.dentists add column if not exists council_state text;
alter table public.dentists add column if not exists verify_requested_at timestamptz;
alter table public.dentists add column if not exists verified_at timestamptz;
alter table public.dentists add column if not exists verify_note text;

-- 2. An Ask DentistIn answer that was put to colleagues is linked to its
--    Question post on the feed, so replies show under the answer.
alter table public.ask_questions add column if not exists post_id uuid references public.network_posts(id) on delete set null;

-- 3. "Ask colleagues for an opinion": one row per colleague asked.
--    A colleague is either a DentistIn dentist (recipient_dentist_id) or a
--    non-member we only know by name + WhatsApp number. token is the
--    private link in their WhatsApp message (/opinion/<token>).
create table if not exists public.opinion_requests (
  id                   uuid primary key default gen_random_uuid(),
  token                text not null unique,
  asker_id             uuid not null references public.dentists(id) on delete cascade,
  case_id              uuid references public.cases(id) on delete cascade,
  ask_id               uuid references public.ask_questions(id) on delete cascade,
  post_id              uuid references public.network_posts(id) on delete set null,
  recipient_dentist_id uuid references public.dentists(id) on delete set null,
  recipient_name       text,
  recipient_phone      text,          -- 10 digits, only for sending
  note                 text,          -- the asker's short note ("What would you do?")
  status               text not null default 'created',  -- created | sent | not_sent | failed | opted_out | replied
  send_error           text,
  sent_at              timestamptz,
  opened_at            timestamptz,
  replied_at           timestamptz,
  reply_text           text,          -- private reply (non-member or not yet verified)
  reply_name           text,
  reply_comment_id     uuid,          -- public reply (verified dentist): case_comments / network_post_replies id
  created_at           timestamptz not null default now()
);
alter table public.opinion_requests add column if not exists note text;
create index if not exists opinion_requests_asker_idx on public.opinion_requests (asker_id, created_at desc);
create index if not exists opinion_requests_case_idx on public.opinion_requests (case_id) where case_id is not null;
create index if not exists opinion_requests_ask_idx on public.opinion_requests (ask_id) where ask_id is not null;
create index if not exists opinion_requests_recipient_idx on public.opinion_requests (recipient_dentist_id, created_at desc) where recipient_dentist_id is not null;
create index if not exists opinion_requests_phone_idx on public.opinion_requests (recipient_phone, created_at desc) where recipient_phone is not null;
create index if not exists opinion_requests_sent_idx on public.opinion_requests (sent_at) where sent_at is not null;
alter table public.opinion_requests enable row level security;   -- server only

-- 4. WhatsApp STOP list for any number, members or not.
create table if not exists public.whatsapp_opt_outs (
  phone10    text primary key,
  source     text,
  created_at timestamptz not null default now()
);
alter table public.whatsapp_opt_outs enable row level security;   -- server only

-- 5. In-app alert "Dr X asked for your opinion".
alter table public.network_alerts drop constraint if exists network_alerts_kind_check;
alter table public.network_alerts add constraint network_alerts_kind_check
  check (kind in ('follow', 'case_like', 'case_comment', 'post_reply', 'helpful', 'opinion_request'));

-- Check: 4 dentists columns, ask_questions.post_id, 2 tables.
select 'column' as what, table_name || '.' || column_name as name from information_schema.columns
where table_schema = 'public' and (
  (table_name = 'dentists' and column_name in ('council_state', 'verify_requested_at', 'verified_at', 'verify_note'))
  or (table_name = 'ask_questions' and column_name = 'post_id'))
union all
select 'table', table_name from information_schema.tables
where table_schema = 'public' and table_name in ('opinion_requests', 'whatsapp_opt_outs');
