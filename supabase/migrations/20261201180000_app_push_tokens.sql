-- Phone alerts in the DentistIn for Dentists store app (1 Dec 2026).
-- One row per phone that allowed alerts in the app. Sent through Google's
-- Firebase Cloud Messaging (FCM). Service role only. Safe to run twice.
create table if not exists public.dentist_app_tokens (
  id            uuid primary key default gen_random_uuid(),
  dentist_id    uuid not null references public.dentists(id) on delete cascade,
  token         text not null unique,
  platform      text not null default 'android' check (platform in ('android', 'ios')),
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);
create index if not exists dentist_app_tokens_dentist_idx on public.dentist_app_tokens (dentist_id);
alter table public.dentist_app_tokens enable row level security;
