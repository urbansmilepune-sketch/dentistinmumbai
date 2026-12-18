// Signed-in users (authenticated role) can read every dentists column except
// signature_url, gstin, open_to_work*, invite_code, verify_note,
// student_id_note and ref (18 Dec 2026). A NEW dentists column needs
//   grant select (new_column) on public.dentists to authenticated;
// unless it is private too.
//
// Columns of public.dentists that logged-out visitors (the anon role) may
// read. Since the security check of 9 Dec 2026
// (security-check-dec5/2-run-in-supabase.sql) anon has SELECT on these
// columns only, so a select('*') on dentists with the anon key fails.
// Use this list instead of '*' in public, logged-out code.
// hidden_fields (18 Dec 2026): what the dentist hid from patients; run rows
// through applyPatientVisibility() (src/lib/patientVisibility.ts) on patient pages.
//
// Adding a column to dentists that public pages must show? Also run
//   grant select (new_column) on public.dentists to anon;
// in Supabase, and add it here. Private columns (email, gstin, verify
// notes, alert timestamps, private Open to Work details, signature) stay
// server-only: read them with the service role.
export const PUBLIC_DENTIST_COLUMNS =
  'id, slug, name, clinic_name, qualifications, experience_years, bio, phone, whatsapp, website, address, area_id, sub_area, lat, lng, gender, languages, consultation_fee, emi_available, accepts_insurance, profile_photo_url, cover_photo_url, is_verified, is_active, tier, working_hours, profile_views, enquiry_count, created_at, maps_embed, mci_number, specialties, cover_photo, profile_photo, rating, review_count, whatsapp_clicks, call_clicks, booking_clicks, city, avg_rating, professional_bio, publications, hospital_affiliations, linkedin_url, specialization, degree, rank_score, phone_verified, why_choose_us, clinic_logo_url, logo_updated_at, onboarding_completed, previous_slugs, top_skills, patient_line, network_claimed_at, stamp_updated_at, council_state, verified_at, account_type, student_course, student_branch, college, study_year, graduation_year, student_place, became_practising_at, network_privacy, hidden_fields'
