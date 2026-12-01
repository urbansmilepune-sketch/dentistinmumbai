-- Find a visiting consultant (1 Dec 2026, mockup approved by Ashish the same day).
-- GP dentists on dentistinindia.in find endodontists, implantologists,
-- orthodontists and oral surgeons who visit their area, and request a visit
-- (or send a patient to the consultant's clinic). The consultant answers on
-- WhatsApp with one button. Either side can invite the other.
--
-- Run once in the Supabase SQL Editor. Safe to run twice.
-- The app keeps working before this runs: the consultant pages say "opening soon".

-- 1. A dentist who takes visits as a consultant.
create table if not exists public.consultant_profiles (
  dentist_id      uuid primary key references public.dentists(id) on delete cascade,
  specialties     text[] not null default '{}',     -- endodontics | implants | orthodontics | oral-surgery | periodontics | pediatric
  takes_referrals boolean not null default true,    -- GPs may also send patients to their own clinic
  paused          boolean not null default false,   -- on leave: hidden from search, no new requests
  note            text,                             -- one line shown on their profile
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists consultant_profiles_specialties_idx on public.consultant_profiles using gin (specialties);

-- 2. The days and areas they visit (one row per weekday + area).
create table if not exists public.consultant_visit_days (
  id            uuid primary key default gen_random_uuid(),
  consultant_id uuid not null references public.dentists(id) on delete cascade,
  area_id       uuid references public.areas(id) on delete set null,
  area_name     text not null,
  weekday       smallint not null check (weekday between 0 and 6),   -- 0 = Sunday
  start_time    text not null default '16:00',                       -- 'HH:MM', IST
  end_time      text not null default '20:00',
  created_at    timestamptz not null default now()
);
create index if not exists consultant_visit_days_consultant_idx on public.consultant_visit_days (consultant_id);
create index if not exists consultant_visit_days_area_idx on public.consultant_visit_days (area_id);

-- 3. A GP's request. Patient names are never stored here.
create table if not exists public.consultant_requests (
  id             uuid primary key default gen_random_uuid(),
  gp_id          uuid not null references public.dentists(id) on delete cascade,
  consultant_id  uuid not null references public.dentists(id) on delete cascade,
  mode           text not null default 'visit' check (mode in ('visit', 'send')),   -- visit my clinic | send patient to them
  visit_date     date,                       -- null = "suggest another day" / any day
  time_window    text,                       -- '4–8 PM'
  procedures     text not null,              -- '2 RCTs (36, 46), 1 retreatment'
  note           text,
  xray_urls      text[] not null default '{}',
  status         text not null default 'sent' check (status in ('sent', 'accepted', 'other_day', 'declined', 'cancelled')),
  suggested_day  text,                       -- consultant's reply to "Suggest another day"
  replied_at     timestamptz,
  wa_sent        boolean not null default false,
  reminder_sent_at timestamptz,
  gp_rating      text check (gp_rating in ('good', 'okay', 'problem')),   -- private, only DentistIn sees it
  rated_at       timestamptz,
  created_at     timestamptz not null default now()
);
create index if not exists consultant_requests_gp_idx on public.consultant_requests (gp_id, created_at desc);
create index if not exists consultant_requests_consultant_idx on public.consultant_requests (consultant_id, created_at desc);
create index if not exists consultant_requests_status_idx on public.consultant_requests (status, visit_date);

-- 4. Which GP works with which consultant (the public "GPs work with" count).
create table if not exists public.consultant_links (
  gp_id         uuid not null references public.dentists(id) on delete cascade,
  consultant_id uuid not null references public.dentists(id) on delete cascade,
  visits        int not null default 0,
  first_at      timestamptz not null default now(),
  last_at       timestamptz not null default now(),
  primary key (gp_id, consultant_id)
);
create index if not exists consultant_links_consultant_idx on public.consultant_links (consultant_id);

-- 5. Invites sent from the consultant pages (GP -> consultant, consultant -> clinic).
create table if not exists public.consultant_invites (
  id          uuid primary key default gen_random_uuid(),
  inviter_id  uuid not null references public.dentists(id) on delete cascade,
  name        text not null,
  phone       text not null,                -- 10 digits
  role        text not null check (role in ('consultant', 'clinic')),
  specialty   text,
  sent        boolean not null default false,
  created_at  timestamptz not null default now(),
  unique (inviter_id, phone)
);
create index if not exists consultant_invites_phone_idx on public.consultant_invites (phone);

-- Only the server (service role) reads and writes these tables.
alter table public.consultant_profiles   enable row level security;
alter table public.consultant_visit_days enable row level security;
alter table public.consultant_requests   enable row level security;
alter table public.consultant_links      enable row level security;
alter table public.consultant_invites    enable row level security;

select 'consultant_profiles' as table_name, count(*) from public.consultant_profiles
union all select 'consultant_visit_days', count(*) from public.consultant_visit_days
union all select 'consultant_requests', count(*) from public.consultant_requests
union all select 'consultant_links', count(*) from public.consultant_links
union all select 'consultant_invites', count(*) from public.consultant_invites;
