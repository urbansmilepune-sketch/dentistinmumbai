-- Dentist-to-dentist private messages (approved 3 Dec 2026,
-- dentist-messages/mockup.html). Run by hand in the Supabase SQL editor.
-- Safe to run more than once.
--
-- One conversation per pair of dentists (dentist_a < dentist_b). The first
-- message from someone new is a "request" until the other dentist accepts
-- or replies. Everything is read and written through the service role
-- (website and app API routes), so RLS is on with no public policies.

create table if not exists public.dm_conversations (
  id               uuid primary key default gen_random_uuid(),
  dentist_a        uuid not null references public.dentists(id) on delete cascade,
  dentist_b        uuid not null references public.dentists(id) on delete cascade,
  started_by       uuid not null references public.dentists(id) on delete cascade,
  status           text not null default 'request' check (status in ('request', 'accepted', 'ignored')),
  last_message_at  timestamptz,
  last_sender_id   uuid,
  last_preview     text,
  a_read_at        timestamptz,
  b_read_at        timestamptz,
  a_muted          boolean not null default false,
  b_muted          boolean not null default false,
  -- WhatsApp invite to a dentist who hasn't claimed their profile yet.
  invite_sent_at   timestamptz,
  created_at       timestamptz not null default now(),
  check (dentist_a < dentist_b),
  unique (dentist_a, dentist_b)
);
create index if not exists dm_conversations_a_idx on public.dm_conversations (dentist_a, last_message_at desc);
create index if not exists dm_conversations_b_idx on public.dm_conversations (dentist_b, last_message_at desc);
create index if not exists dm_conversations_starter_idx on public.dm_conversations (started_by, created_at desc);
alter table public.dm_conversations enable row level security;

create table if not exists public.dm_messages (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references public.dm_conversations(id) on delete cascade,
  sender_id        uuid not null references public.dentists(id) on delete cascade,
  body             text not null check (char_length(body) between 1 and 2000),
  -- A case shared into the chat (faces covered, consent ticked).
  case_id          uuid references public.cases(id) on delete set null,
  created_at       timestamptz not null default now()
);
create index if not exists dm_messages_conv_idx on public.dm_messages (conversation_id, created_at);
create index if not exists dm_messages_sender_idx on public.dm_messages (sender_id, created_at desc);
alter table public.dm_messages enable row level security;

-- Reports on a chat. The last 5 messages from the reported dentist go to
-- the admin email with the report (the report sheet says so).
create table if not exists public.dm_reports (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid references public.dm_conversations(id) on delete set null,
  reporter_id      uuid references public.dentists(id) on delete set null,
  reported_id      uuid references public.dentists(id) on delete set null,
  reason           text not null,
  status           text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at       timestamptz not null default now()
);
create index if not exists dm_reports_reported_idx on public.dm_reports (reported_id, created_at desc);
alter table public.dm_reports enable row level security;

-- Daily WhatsApp nudge log ("You have 2 unread messages"), max 1 a day,
-- and the admin "sender paused" emails (kind = 'paused').
create table if not exists public.dm_nudges (
  id          uuid primary key default gen_random_uuid(),
  dentist_id  uuid not null references public.dentists(id) on delete cascade,
  kind        text not null default 'unread' check (kind in ('unread', 'paused')),
  sent_at     timestamptz not null default now()
);
create index if not exists dm_nudges_dentist_idx on public.dm_nudges (dentist_id, kind, sent_at desc);
alter table public.dm_nudges enable row level security;
