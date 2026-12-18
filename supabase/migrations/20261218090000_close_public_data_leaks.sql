-- Close three data leaks found in the 18 Dec 2026 launch check.
-- The public (anon) key is inside every web page, so anything the anon or
-- authenticated role can SELECT is readable by anyone on the internet
-- (authenticated = anyone who signs in with Google).
-- All app code reads these through the service role, so nothing breaks.

-- 1. dentist_registrations: every registrant's phone + email was readable.
drop policy if exists "Anyone can read registrations count" on public.dentist_registrations;
drop policy if exists "Allow admin to read registrations" on public.dentist_registrations;
revoke select on public.dentist_registrations from anon, authenticated;

-- 2. reviews: patients' phone numbers on approved reviews were readable.
revoke select on public.reviews from anon, authenticated;
grant select (id, dentist_id, patient_name, rating, review_text, treatment, verified, status,
              created_at, appointment_id, review_request_id, verified_visit, tags,
              dentist_reply, dentist_reply_at)
  on public.reviews to anon, authenticated;

-- 3. dentists: anyone could list who is privately "Open to Work".
revoke select (open_to_work) on public.dentists from anon;

-- Check (should return 0 rows each when run as anon):
--   begin; set local role anon; select phone from dentist_registrations limit 1; rollback;
