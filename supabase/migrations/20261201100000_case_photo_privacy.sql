-- Case photo privacy (1 Dec 2026, approved mockup case-photo-privacy/mockup.html).
--
-- 1. cases.sent_back_at: set when admin uses "Send back for new photos".
--    The case goes to status 'rejected' (hidden from everyone except the
--    author) with the reason in rejected_reason. When the dentist replaces
--    the photos it goes back to 'pending' and sent_back_at is cleared.
-- 2. case_photo_archive: the original of every photo admin covered (black
--    eye bar) or the dentist replaced after a send-back. Server-only table
--    (RLS on, no policies) so originals are never readable with the public
--    key. Nothing in it is ever shown on the site.
--
-- Run by hand in the Supabase SQL editor. Safe to run more than once.

alter table public.cases add column if not exists sent_back_at timestamptz;

create table if not exists public.case_photo_archive (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null,
  case_id uuid not null references public.cases(id) on delete cascade,
  url text not null,
  reason text not null check (reason in ('covered', 'replaced', 'removed')),
  boxes jsonb,
  created_at timestamptz not null default now()
);
create index if not exists case_photo_archive_photo_idx on public.case_photo_archive (photo_id, created_at);
alter table public.case_photo_archive enable row level security;

-- If you already ran case-photo-privacy/1-hide-child-case-now.sql, mark that
-- case as "sent back" so Dr. Manasi sees the "New photos needed" notice and
-- the Replace photos button. Does nothing otherwise.
update public.cases set sent_back_at = now()
where id::text like 'ae5b4361%' and status = 'rejected' and sent_back_at is null;

-- Check: should list sent_back_at and case_photo_archive.
select 'column' as what, column_name as name from information_schema.columns
where table_schema = 'public' and table_name = 'cases' and column_name = 'sent_back_at'
union all
select 'table', table_name from information_schema.tables
where table_schema = 'public' and table_name = 'case_photo_archive';
