-- Store-required safety features (1 Dec 2026): report a comment, block a
-- dentist, and delete-my-account requests. Needed before DentistIn for
-- Dentists can go into the Google Play and Apple App Stores.
-- Safe to run more than once.

-- Reports on single comments in a case discussion. Read and written only
-- through the service role (no public policies), like case_reports.
create table if not exists public.case_comment_reports (
  id                   uuid primary key default gen_random_uuid(),
  comment_id           uuid not null references public.case_comments(id) on delete cascade,
  reporter_dentist_id  uuid references public.dentists(id) on delete set null,
  reason               text not null,
  status               text not null default 'open'
                         check (status in ('open', 'resolved', 'dismissed')),
  created_at           timestamptz not null default now()
);
create index if not exists case_comment_reports_status_idx
  on public.case_comment_reports (status, created_at desc);
alter table public.case_comment_reports enable row level security;

-- A dentist hides everything another dentist posts. Private: the blocked
-- dentist is never told.
create table if not exists public.dentist_blocks (
  blocker_id  uuid not null references public.dentists(id) on delete cascade,
  blocked_id  uuid not null references public.dentists(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.dentist_blocks enable row level security;

-- "Delete my account" requests. Network content is removed at once by the
-- API; the team finishes the clinic side (export + close) within 7 days.
create table if not exists public.account_deletion_requests (
  id            uuid primary key default gen_random_uuid(),
  dentist_id    uuid references public.dentists(id) on delete set null,
  email         text not null,
  dentist_name  text,
  reason        text,
  status        text not null default 'pending' check (status in ('pending', 'done')),
  created_at    timestamptz not null default now(),
  completed_at  timestamptz
);
create index if not exists account_deletion_requests_status_idx
  on public.account_deletion_requests (status, created_at);
alter table public.account_deletion_requests enable row level security;
