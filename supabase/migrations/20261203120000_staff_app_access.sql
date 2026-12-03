-- Clinic team in the app and dashboard (3 Dec 2026, app phase 5).
-- A receptionist or associate dentist the owner invited from Team can now
-- sign in to the DentistIn app. The May 2026 staff policies
-- (20260527130000_clinic_staff_data_access.sql) only reached appointments,
-- patients, invoices, fees and EMR templates, so a visit's tooth chart and
-- prescription, recalls, lab work, consent forms and treatment plans came
-- back empty or failed to save for staff, on the website too. Clinic photos
-- (gallery_photos) are added for associates, who have Photos on the website.
--
-- Same rule as before: an ACTIVE team member works on their own clinic's
-- rows only (dentist_id = their owner's id). Which screens each role sees
-- is decided by the app and dashboard, as now. Owner policies are left
-- alone; these are extra policies with their own names. Safe to run twice.
-- Tables that don't exist yet are skipped.

create or replace function public.dentist_id_for_active_staff()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select dentist_id
  from public.clinic_staff
  where lower(email) = lower(auth.jwt() ->> 'email')
    and status = 'active'
  limit 1;
$$;

grant execute on function public.dentist_id_for_active_staff() to authenticated;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'visits',
    'dental_chart_entries',
    'prescriptions',
    'recall_reminders',
    'lab_work',
    'consent_forms',
    'treatment_plans',
    'patient_intakes',
    'gallery_photos'
  ] loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = tbl and column_name = 'dentist_id'
    ) then
      execute format('drop policy if exists "Staff manages clinic data" on public.%I', tbl);
      execute format($pol$
        create policy "Staff manages clinic data" on public.%1$I for all
          to authenticated
          using (dentist_id = public.dentist_id_for_active_staff())
          with check (dentist_id = public.dentist_id_for_active_staff())
      $pol$, tbl);
    end if;
  end loop;
end $$;

-- Plan steps have no dentist_id: they follow their plan.
do $$
begin
  if to_regclass('public.treatment_plan_steps') is not null then
    drop policy if exists "Staff manages clinic plan steps" on public.treatment_plan_steps;
    create policy "Staff manages clinic plan steps" on public.treatment_plan_steps for all
      to authenticated
      using (plan_id in (select id from public.treatment_plans where dentist_id = public.dentist_id_for_active_staff()))
      with check (plan_id in (select id from public.treatment_plans where dentist_id = public.dentist_id_for_active_staff()));
  end if;
end $$;

-- Consent templates the clinic wrote: staff can read them to fill a form.
do $$
begin
  if to_regclass('public.consent_templates') is not null then
    drop policy if exists "Staff reads clinic consent_templates" on public.consent_templates;
    create policy "Staff reads clinic consent_templates" on public.consent_templates for select
      to authenticated
      using (dentist_id = public.dentist_id_for_active_staff());
  end if;
end $$;
