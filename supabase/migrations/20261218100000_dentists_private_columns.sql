-- Signed-in users (anyone with a Google sign-in) could read every dentist's
-- signature image, GST number, invite code, verification notes and private
-- Open to Work details through the public key. 18 Dec 2026.
-- Run AFTER the code PR is merged and live.

-- 1. The clinic's own signature, for its own pages only.
create or replace function public.clinic_signature_url(p_dentist_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select d.signature_url
  from public.dentists d
  where d.id = p_dentist_id
    and (lower(d.email) = lower(auth.jwt() ->> 'email')
         or d.id = public.dentist_id_for_active_staff())
$$;
revoke execute on function public.clinic_signature_url(uuid) from public, anon;
grant execute on function public.clinic_signature_url(uuid) to authenticated;

-- 2. Signed-in users keep every column except the private ones.
revoke select on public.dentists from authenticated;
grant select (id, slug, name, clinic_name, qualifications, experience_years, bio, phone, whatsapp, email, website, address, area_id, sub_area, lat, lng, gender, languages, consultation_fee, emi_available, accepts_insurance, profile_photo_url, cover_photo_url, is_verified, is_active, tier, tier_expires_at, mci_registration, working_hours, profile_views, enquiry_count, created_at, maps_embed, mci_number, specialties, cover_photo, profile_photo, rating, review_count, whatsapp_clicks, call_clicks, booking_clicks, selected_plan, reminder_email_sent_at, email_reminders_opt_out, city, avg_rating, trial_started_at, professional_bio, publications, hospital_affiliations, linkedin_url, specialization, degree, registration_number, rank_score, phone_verified, why_choose_us, clinic_logo_url, logo_updated_at, signature_updated_at, onboarding_completed, previous_slugs, top_skills, patient_line, network_claimed_at, follow_digest_sent_at, event_alerts_off, network_alert_prefs, network_seen_at, alerts_whatsapp_at, week_card_hidden_until, week_recap_sent_at, first_case_nudges, first_case_nudge_at, stamp_updated_at, council_state, verify_requested_at, verified_at, account_type, student_course, student_branch, college, study_year, graduation_year, student_place, became_practising_at, network_privacy, college_id, student_id_status, student_id_submitted_at, student_verified_at, mds_daily, mds_reminder_hour) on public.dentists to authenticated;
