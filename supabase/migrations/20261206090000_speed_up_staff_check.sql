-- Reliability fixes, 6 Dec 2026. Safe to run more than once. Adds/removes
-- indexes only; no data and no access rules change.
--
-- 1. Every clinic data read checks "is this person active clinic staff?"
--    through dentist_id_for_active_staff(), which looks up clinic_staff by
--    lower(email). There was no index for lower(email), so the database read
--    the whole clinic_staff table each time (12.9 million full reads so far).
--    Fine with 14 staff, slow with thousands. This index makes it instant.
create index if not exists clinic_staff_lower_email_active_idx
  on public.clinic_staff (lower(email))
  where status = 'active';

-- 2. Two indexes that exactly duplicate another index (flagged by the
--    Supabase advisor). They only slow down saving. The twin stays.
drop index if exists public.idx_dentist_treatments_dentist;  -- twin: dentist_treatments_dentist_id_idx
drop index if exists public.idx_reviews_dentist_status;       -- twin: reviews_dentist_id_status_idx

-- Check (should return 1 row, then 0 and 0):
select count(*) as new_index from pg_indexes where indexname = 'clinic_staff_lower_email_active_idx'
union all select count(*) from pg_indexes where indexname = 'idx_dentist_treatments_dentist'
union all select count(*) from pg_indexes where indexname = 'idx_reviews_dentist_status';
