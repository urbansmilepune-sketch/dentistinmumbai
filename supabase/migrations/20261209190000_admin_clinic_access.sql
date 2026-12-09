-- Admin "Open Their Clinic Panel" access log (9 Dec 2026).
-- Every time the owner admin opens a dentist's clinic panel from Admin, one
-- admin_clinic_access row; every mode switch, save and exit inside it, one
-- admin_clinic_access_events row. Only the server (service role) reads or
-- writes these: RLS is on with no policies.

create table if not exists public.admin_clinic_access (
  id          uuid primary key default gen_random_uuid(),
  admin_email text not null,
  dentist_id  uuid not null references public.dentists(id) on delete cascade,
  reason      text not null,
  mode        text not null default 'view' check (mode in ('view', 'edit')),
  host        text,
  created_at  timestamptz not null default now(),
  entered_at  timestamptz,
  ended_at    timestamptz
);
create index if not exists admin_clinic_access_created_idx on public.admin_clinic_access (created_at desc);
create index if not exists admin_clinic_access_dentist_idx on public.admin_clinic_access (dentist_id, created_at desc);

create table if not exists public.admin_clinic_access_events (
  id         bigserial primary key,
  access_id  uuid not null references public.admin_clinic_access(id) on delete cascade,
  at         timestamptz not null default now(),
  kind       text not null check (kind in ('enter', 'mode', 'save', 'exit')),
  detail     text
);
create index if not exists admin_clinic_access_events_access_idx on public.admin_clinic_access_events (access_id, at);

alter table public.admin_clinic_access enable row level security;
alter table public.admin_clinic_access_events enable row level security;
revoke all on public.admin_clinic_access, public.admin_clinic_access_events from anon, authenticated;
revoke all on sequence public.admin_clinic_access_events_id_seq from anon, authenticated;

-- Check: both tables exist with RLS on.
select relname, relrowsecurity from pg_class
where relname in ('admin_clinic_access', 'admin_clinic_access_events');
