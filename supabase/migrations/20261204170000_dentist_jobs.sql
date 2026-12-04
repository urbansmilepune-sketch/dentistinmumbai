-- Dentist jobs board (approved by Ashish 4 Dec 2026,
-- /mnt/project-files/job-posts/mockup.html). Run by hand in the Supabase SQL
-- editor. Safe to run more than once.
--
-- A dentist with a clinic posts a job (role, specialisation, experience,
-- working days + hours, salary range). Open to Work dentists in that city
-- get at most one job alert a day. Applying opens a private DentistIn chat
-- with the clinic (dm_conversations). Everything is read and written through
-- the service role (website + app API routes), so RLS is on with no policies.

create table if not exists public.jobs (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique,
  dentist_id      uuid not null references public.dentists(id) on delete cascade,
  role            text not null check (role in ('associate', 'consultant', 'locum', 'teaching', 'internship')),
  specialty       text not null default 'general',
  experience      text not null default 'any' check (experience in ('fresher', '1-3', '3-5', '5+', 'any')),
  job_type        text not null default 'full_time' check (job_type in ('full_time', 'part_time')),
  work_days       smallint[] not null,               -- 0 = Sunday ... 6 = Saturday
  start_time      time not null,
  end_time        time not null,
  pay_unit        text not null check (pay_unit in ('month', 'visit', 'day', 'share')),
  pay_min         integer not null check (pay_min >= 0),
  pay_max         integer not null check (pay_max >= pay_min),
  negotiable      boolean not null default false,
  about           text check (char_length(about) <= 1500),
  city            text not null,                     -- city slug of the clinic
  area_name       text,
  clinic_name     text,
  whatsapp_alerts boolean not null default true,     -- WhatsApp the clinic per applicant
  status          text not null default 'open' check (status in ('open', 'paused', 'filled', 'closed', 'removed')),
  close_reason    text,                              -- 'filled_here' | 'filled_elsewhere' | 'not_hiring' | 'expired' | 'removed'
  hired_dentist_id uuid references public.dentists(id) on delete set null,
  expires_at      timestamptz not null default (now() + interval '30 days'),
  renew_nudged_at timestamptz,
  applicant_wa_at timestamptz,                       -- last WhatsApp to the clinic (grouped hourly)
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  closed_at       timestamptz
);
create index if not exists jobs_open_idx on public.jobs (status, city, created_at desc);
create index if not exists jobs_dentist_idx on public.jobs (dentist_id, created_at desc);
alter table public.jobs enable row level security;

create table if not exists public.job_applications (
  id              uuid primary key default gen_random_uuid(),
  job_id          uuid not null references public.jobs(id) on delete cascade,
  dentist_id      uuid not null references public.dentists(id) on delete cascade,
  note            text check (char_length(note) <= 1000),
  share_phone     boolean not null default false,
  status          text not null default 'new' check (status in ('new', 'shortlisted', 'not_suitable', 'hired', 'closed')),
  conversation_id uuid references public.dm_conversations(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (job_id, dentist_id)
);
create index if not exists job_applications_job_idx on public.job_applications (job_id, created_at desc);
create index if not exists job_applications_dentist_idx on public.job_applications (dentist_id, created_at desc);
create index if not exists job_applications_conv_idx on public.job_applications (conversation_id);
alter table public.job_applications enable row level security;

create table if not exists public.job_reports (
  id          uuid primary key default gen_random_uuid(),
  job_id      uuid not null references public.jobs(id) on delete cascade,
  reporter_id uuid references public.dentists(id) on delete set null,
  reason      text not null,
  created_at  timestamptz not null default now(),
  unique (job_id, reporter_id)
);
alter table public.job_reports enable row level security;

-- One row per job alert sent to a job seeker. The "one alert a day" rule
-- reads the latest row; the evening round-up sends jobs posted after it.
create table if not exists public.job_alerts (
  id          uuid primary key default gen_random_uuid(),
  dentist_id  uuid not null references public.dentists(id) on delete cascade,
  job_ids     uuid[] not null,
  channel     text not null check (channel in ('push', 'whatsapp', 'none')),
  sent_at     timestamptz not null default now()
);
create index if not exists job_alerts_dentist_idx on public.job_alerts (dentist_id, sent_at desc);
alter table public.job_alerts enable row level security;

-- Open to Work privacy (4 Dec 2026). Before this, the tag was public.
--   open_to_work_visibility: 'clinics' = only signed-in dentists with a
--     clinic see it (never patients, Google or logged-out visitors);
--     'hidden' = nobody, the dentist just applies to jobs.
--   open_to_work_hide_current: hide it from the clinic they work at now
--     (the clinic that added them under Team).
--   open_to_work_alerts: job alerts on or off.
alter table public.dentists add column if not exists open_to_work_visibility text not null default 'clinics';
alter table public.dentists drop constraint if exists dentists_open_to_work_visibility_check;
alter table public.dentists add constraint dentists_open_to_work_visibility_check check (open_to_work_visibility in ('clinics', 'hidden'));
alter table public.dentists add column if not exists open_to_work_hide_current boolean not null default true;
alter table public.dentists add column if not exists open_to_work_alerts boolean not null default true;
