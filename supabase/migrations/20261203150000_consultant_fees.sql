-- Consultant fees and fee negotiation (3 Dec 2026, mockup approved by Ashish
-- the same day: /mnt/project-files/visiting-consultant/consultant-profile-mockup.html).
--
-- A consultant lists a fee per treatment: a fixed amount (₹) or a percentage
-- of what the GP clinic charges the patient. The visit charge is optional.
-- When a GP requests a visit, they accept the fee or negotiate. If they
-- negotiate, the consultant accepts or offers a new price, and the GP accepts
-- it or negotiates again (up to 3 rounds). The visit is confirmed only once
-- both agree. Fees are shown only to verified dentists, never to patients,
-- and never change the order of the list.
--
-- Needs 20261201150000_visiting_consultants.sql first. Run once in the
-- Supabase SQL Editor. Safe to run twice.

-- 1. Profile settings.
alter table public.consultant_profiles add column if not exists active boolean not null default true;               -- "I work as a visiting consultant" (off keeps the details)
alter table public.consultant_profiles add column if not exists visit_charge int check (visit_charge is null or visit_charge between 0 and 50000);  -- null = no visit charge
alter table public.consultant_profiles add column if not exists open_to_negotiation boolean not null default true;

-- 2. Fee per treatment.
create table if not exists public.consultant_fees (
  id            uuid primary key default gen_random_uuid(),
  consultant_id uuid not null references public.dentists(id) on delete cascade,
  name          text not null,                                   -- 'RCT, molar'
  fee_type      text not null default 'fixed' check (fee_type in ('fixed', 'percent')),
  amount        int check (amount is null or amount >= 0),       -- ₹ (fixed) or % (percent); null = "Ask"
  unit          text not null default 'per tooth',               -- per tooth | per implant | per site | per case | per visit
  sort          smallint not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists consultant_fees_consultant_idx on public.consultant_fees (consultant_id, sort);

-- 3. The fee on a request. fee_lines is what the GP picked:
--    [{ "name", "type": "fixed"|"percent", "amount" (consultant's current fee),
--       "unit", "qty", "patient_fee" (₹, for percent), "ask" (GP's ask) }]
alter table public.consultant_requests add column if not exists fee_lines jsonb not null default '[]'::jsonb;
alter table public.consultant_requests add column if not exists visit_charge int;          -- consultant's current visit charge (null = none)
alter table public.consultant_requests add column if not exists visit_ask int;             -- GP's ask for the visit charge
alter table public.consultant_requests add column if not exists listed_total int;          -- total at the consultant's listed fees
alter table public.consultant_requests add column if not exists agreed_total int;          -- set when both agree
-- null = no fees picked; 'listed' = GP accepted the fee; 'gp_asked' = waiting for the consultant;
-- 'consultant_offered' = waiting for the GP; 'agreed' = both agreed.
alter table public.consultant_requests add column if not exists fee_status text check (fee_status is null or fee_status in ('listed', 'gp_asked', 'consultant_offered', 'agreed'));
alter table public.consultant_requests add column if not exists fee_round smallint not null default 0;   -- how many times the GP negotiated

-- 4. Every ask and offer, so both dentists see the same history.
create table if not exists public.consultant_fee_offers (
  id           uuid primary key default gen_random_uuid(),
  request_id   uuid not null references public.consultant_requests(id) on delete cascade,
  by_role      text not null check (by_role in ('gp', 'consultant')),
  lines        jsonb not null default '[]'::jsonb,              -- [{ "name", "type", "amount", "qty", "patient_fee" }]
  visit_charge int,
  total        int not null,
  note         text,
  created_at   timestamptz not null default now()
);
create index if not exists consultant_fee_offers_request_idx on public.consultant_fee_offers (request_id, created_at);

-- Only the server (service role) reads and writes these tables.
alter table public.consultant_fees       enable row level security;
alter table public.consultant_fee_offers enable row level security;

select 'consultant_fees' as table_name, count(*) from public.consultant_fees
union all select 'consultant_fee_offers', count(*) from public.consultant_fee_offers
union all select 'consultant_profiles (active)', count(*) from public.consultant_profiles where active;
