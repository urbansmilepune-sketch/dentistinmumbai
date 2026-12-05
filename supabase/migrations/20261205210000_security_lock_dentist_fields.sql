-- DentistIn security fixes before Contests launch (5 Dec 2026).
-- Run once in the Supabase SQL editor. Safe to run twice. Deletes no data.
--
-- WHY: today any signed-in dentist can call the Supabase API directly (with
-- the public key that is in every web page) and change protected fields on
-- their OWN profile row: give themselves the verified badge (verified_at /
-- is_verified), a paid tier, phone_verified, a high rating or rank. For the
-- contest that means anyone could make themselves "verified" and then like
-- and enter. Nothing in the website or app needs to change these fields from
-- the browser: every real change goes through our server (service role),
-- which this rule does not touch.

-- 1. Lock protected profile fields against changes from the browser/app API.
--    Changes from our server (service_role) and from this SQL editor
--    (postgres) still work. A browser change to these fields is silently
--    ignored (old value kept), so normal profile saves do not break.
create or replace function public.dentists_protect_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  new.is_verified         := old.is_verified;
  new.verified_at         := old.verified_at;
  new.verify_requested_at := old.verify_requested_at;
  new.verify_note         := old.verify_note;
  new.council_state       := old.council_state;
  new.is_active           := old.is_active;
  new.tier                := old.tier;
  new.tier_expires_at     := old.tier_expires_at;
  new.trial_started_at    := old.trial_started_at;
  new.selected_plan       := old.selected_plan;
  new.phone_verified      := old.phone_verified;
  new.account_type        := old.account_type;
  new.rating              := old.rating;
  new.avg_rating          := old.avg_rating;
  new.review_count        := old.review_count;
  new.rank_score          := old.rank_score;
  new.profile_views       := old.profile_views;
  new.enquiry_count       := old.enquiry_count;
  new.whatsapp_clicks     := old.whatsapp_clicks;
  new.call_clicks         := old.call_clicks;
  new.booking_clicks      := old.booking_clicks;
  new.first_case_nudges   := old.first_case_nudges;
  new.invite_code         := old.invite_code;
  new.ref                 := old.ref;
  return new;
end $$;

drop trigger if exists dentists_protect_fields on public.dentists;
-- Name sorts before dentists_reset_phone_verified, so a phone change still
-- resets phone_verified afterwards.
create trigger dentists_protect_fields
  before update on public.dentists
  for each row execute function public.dentists_protect_fields();

-- 2. Profiles are only ever created by our server. Remove the rule that let
--    any signed-in account create its own dentists row from the browser.
drop policy if exists "Dentists can insert own profile" on public.dentists;

-- 3. increment_counter could be called by anyone (no sign-in) to add +1 to
--    ANY number column of ANY dentist. Only our server calls it.
revoke execute on function public.increment_counter(uuid, text) from public, anon, authenticated;
grant execute on function public.increment_counter(uuid, text) to service_role;
alter function public.increment_counter(uuid, text) set search_path = public;

-- 4. Open "anyone can insert" rules. Our server writes these with the
--    service role; nothing in the website or app inserts them from the
--    browser (checked in code). Left open, anyone could fill a dentist's
--    dashboard with fake bookings or inflate profile views / rank.
drop policy if exists "Anyone can create appointment" on public.appointments;
drop policy if exists "Anyone can insert analytics" on public.analytics_events;
drop policy if exists "Anyone can create enquiry" on public.enquiries;
drop policy if exists "Anyone can register" on public.dentist_registrations;
drop policy if exists "Allow public registration insert" on public.dentist_registrations;
drop policy if exists "Anyone can submit registration" on public.dentist_registrations;

-- 5. Wrong-code limit for the dentist phone check code (same as login codes).
alter table public.dentist_phone_otps add column if not exists failed_attempts integer not null default 0;

-- 6. Tidy: fixed search_path on the remaining trigger functions.
alter function public.reset_phone_verified_on_phone_change() set search_path = public;
alter function public.dentists_student_guard() set search_path = public;

-- CHECK (should show: trigger 1 row, insert policy 0 rows, anon_can_call false)
select
  (select count(*) from pg_trigger where tgname = 'dentists_protect_fields') as trigger_rows,
  (select count(*) from pg_policies where tablename = 'dentists' and cmd = 'INSERT') as insert_policies,
  has_function_privilege('anon', 'public.increment_counter(uuid,text)', 'execute') as anon_can_call;
