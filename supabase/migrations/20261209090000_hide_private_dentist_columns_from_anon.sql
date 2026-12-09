-- DentistIn security fix 2 (9 Dec 2026): hide private dentist fields from
-- logged-out visitors. Run once in the Supabase SQL editor AFTER the code PR
-- that goes with it is merged and live (it stops the public profile page
-- asking for every column). Safe to run twice. Changes no data.
--
-- WHY: anyone, without signing in, could ask the database for every active
-- dentist's email, GST number, admin verification notes, alert settings,
-- private Open to Work details and prescription signature. Public pages
-- never show these. After this, logged-out visitors can read only the
-- public columns below. Our server (service role) and signed-in dentists
-- are unchanged.
--
-- NOTE for later: a NEW dentists column that public pages must show also
-- needs:  grant select (that_column) on public.dentists to anon;

-- Step 1. "Own data" rules (a dentist sees/edits their own cases, patients,
-- photos...) look up dentists.email. They only ever match a signed-in
-- dentist, but Postgres still checks them for logged-out visitors, which
-- would fail once anon can't read email. Limit those rules to signed-in
-- users; what each rule allows does not change.
do $$
declare p record;
begin
  for p in
    select tablename, policyname from pg_policies
     where schemaname = 'public'
       and roles && array['public','anon']::name[]
       and (coalesce(qual,'') ~ 'dentists' or coalesce(with_check,'') ~ 'dentists'
            or tablename = 'dentists')
       and (coalesce(qual,'') || coalesce(with_check,'')) ~ 'auth\.(jwt|email|uid)'
  loop
    execute format('alter policy %I on public.%I to authenticated', p.policyname, p.tablename);
  end loop;
end $$;

-- Step 2. Logged-out visitors: public columns only.
revoke select on public.dentists from anon;
grant select (id, slug, name, clinic_name, qualifications, experience_years, bio, phone, whatsapp, website, address, area_id, sub_area, lat, lng, gender, languages, consultation_fee, emi_available, accepts_insurance, profile_photo_url, cover_photo_url, is_verified, is_active, tier, working_hours, profile_views, enquiry_count, created_at, maps_embed, mci_number, specialties, cover_photo, profile_photo, rating, review_count, whatsapp_clicks, call_clicks, booking_clicks, city, avg_rating, professional_bio, publications, hospital_affiliations, linkedin_url, specialization, degree, rank_score, phone_verified, why_choose_us, clinic_logo_url, logo_updated_at, onboarding_completed, previous_slugs, top_skills, patient_line, network_claimed_at, stamp_updated_at, council_state, verified_at, account_type, student_course, student_branch, college, study_year, graduation_year, student_place, became_practising_at, open_to_work, network_privacy) on public.dentists to anon;

-- CHECK (should show: anon_email false, anon_name true)
select has_column_privilege('anon', 'public.dentists', 'email', 'select') as anon_email,
       has_column_privilege('anon', 'public.dentists', 'name', 'select') as anon_name;
