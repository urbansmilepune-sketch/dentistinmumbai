-- 4 Dec 2026: line the live database up with what the code writes.
--
-- Several tables were made by hand in Supabase before their migration file
-- ran, so "create table if not exists" skipped them and the live columns
-- differ from the repo. Every insert into these tables has been failing:
--   reviews            -> patient reviews never saved (0 rows ever)
--   bug_reports        -> "Report a bug" button never saved (0 rows)
--   patient_portal_otps-> patient app login by phone/email never worked
--   staff_salaries     -> Add Salary failed (0 rows)
--   inventory_movements-> Use / Restock stock buttons failed (0 rows)
--   inventory_reorders -> Reorder failed
--   dental_tourism_enquiries -> dental tourism form failed (0 rows)
--   outreach_contacts  -> admin Outreach list failed to load
--   treatment_plan_steps -> visit screen price suggestions query failed
--
-- Every change only ADDS a column or RELAXES a rule. No data is deleted.
-- All affected tables are empty except treatment_plan_steps (gets a
-- created_at column with a default) and inventory/outreach (new columns only).
-- Safe to run more than once.

-- ── reviews: patient_phone ──
alter table public.reviews add column if not exists patient_phone text;

-- ── bug_reports: the code sends description, page_url, browser_info ──
alter table public.bug_reports add column if not exists description  text;
alter table public.bug_reports add column if not exists page_url     text;
alter table public.bug_reports add column if not exists browser_info jsonb not null default '{}'::jsonb;
alter table public.bug_reports add column if not exists status       text not null default 'open';
alter table public.bug_reports alter column message drop not null;

-- ── patient_portal_otps: code keys rows by phone (or "email:<address>") ──
alter table public.patient_portal_otps add column if not exists phone           text;
alter table public.patient_portal_otps add column if not exists otp             text;
alter table public.patient_portal_otps add column if not exists used            boolean default false;
alter table public.patient_portal_otps add column if not exists failed_attempts integer not null default 0;
alter table public.patient_portal_otps alter column email    drop not null;
alter table public.patient_portal_otps alter column otp_hash drop not null;
create unique index if not exists patient_portal_otps_phone_key on public.patient_portal_otps (phone);

-- Dentist email-code login: wrong-guess counter (20261030120000 never ran).
alter table public.email_otps add column if not exists failed_attempts integer not null default 0;

-- ── staff_salaries: code uses paid_date and does not send staff_name/role ──
alter table public.staff_salaries add column if not exists paid_date date;
alter table public.staff_salaries alter column staff_name drop not null;
alter table public.staff_salaries alter column staff_role drop not null;
-- Old rule only allowed lowercase 'cash','upi',...; the screen saves 'Cash', 'Card', 'UPI', 'Bank Transfer', 'Cheque'.
alter table public.staff_salaries drop constraint if exists staff_salaries_payment_mode_check;

-- ── inventory_movements: code writes type 'use' / 'restock' ──
alter table public.inventory_movements add column if not exists type text;
alter table public.inventory_movements alter column movement_type drop not null;

-- ── inventory_reorders: code writes quantity ──
alter table public.inventory_reorders add column if not exists quantity numeric;
alter table public.inventory_reorders alter column quantity_requested drop not null;

-- ── dental_tourism_enquiries ──
alter table public.dental_tourism_enquiries add column if not exists country    text;
alter table public.dental_tourism_enquiries add column if not exists treatments text[] not null default '{}';
alter table public.dental_tourism_enquiries add column if not exists source     text;

-- ── outreach_contacts (admin Outreach page) ──
alter table public.outreach_contacts add column if not exists phone  text;
alter table public.outreach_contacts add column if not exists area   text;
alter table public.outreach_contacts add column if not exists source text;

-- ── treatment_plan_steps: visit screen orders by created_at ──
alter table public.treatment_plan_steps add column if not exists created_at timestamptz default now();

-- ── Security: two open policies let anyone with the public key read every
-- review OTP code and insert reviews directly (even as 'approved'). The
-- website only touches these tables from the server with the service key,
-- so nothing breaks when they go.
drop policy if exists "Anyone can manage review otps" on public.review_otps;
drop policy if exists "Anyone can submit review" on public.reviews;

-- Ask the API to pick up the new columns now.
notify pgrst, 'reload schema';

-- Check: every row should say ok = true.
select t, c, exists (
  select 1 from information_schema.columns
  where table_schema = 'public' and table_name = t and column_name = c
) as ok
from (values
  ('reviews','patient_phone'), ('bug_reports','description'), ('bug_reports','browser_info'),
  ('patient_portal_otps','phone'), ('patient_portal_otps','failed_attempts'), ('email_otps','failed_attempts'),
  ('staff_salaries','paid_date'), ('inventory_movements','type'), ('inventory_reorders','quantity'),
  ('dental_tourism_enquiries','treatments'), ('outreach_contacts','phone'), ('treatment_plan_steps','created_at')
) v(t, c);
