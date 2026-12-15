-- Staff reach clinic data by ROLE in the database (15 Dec 2026, follow-up to
-- 20261215090000_staff_roles_phase0.sql). Safe to run more than once.
--
-- Until now any active team member could read and change every row of these
-- tables for their clinic, whatever their role (May and Dec 2026 "Staff
-- manages clinic data" rules). The three new roles would have inherited
-- that, so a Patient Coordinator could have read every invoice and visit
-- note. This replaces those rules with role lists:
--
--   everyone on the team   appointments, patients, tablet check-ins,
--                          and reading the clinic's treatments and fees
--   everyone except the    visits, tooth chart, prescriptions, recalls, lab
--   Patient Coordinator    work, consent forms, treatment plans and steps,
--                          EMR templates, consent templates (read)
--   bills (invoices)       Co-Owner, Head Dentist, Associate Dentist,
--                          Reception (dentists still make the bill at the
--                          end of a visit, so they keep this)
--   clinic photos          Co-Owner, Head Dentist, Associate Dentist, Reception
--   changing treatments    Co-Owner, Head Dentist, Associate Dentist
--   and fees
--
-- Existing Associate Dentist and Reception logins keep what they use today.
-- The one thing Reception loses is changing the Treatments and Fees list,
-- which it has no page for. Owner rules are not touched.
--
-- Speed: the role and clinic are looked up once per query, not once per row
-- ("(select ...)" around the helpers).

do $$
declare
  all_roles  text[] := array['owner','head_dentist','associate_dentist','dental_assistant','reception','sales_executive'];
  care_roles text[] := array['owner','head_dentist','associate_dentist','dental_assistant','reception'];
  bill_roles text[] := array['owner','head_dentist','associate_dentist','reception'];
  fee_roles  text[] := array['owner','head_dentist','associate_dentist'];
  rec record;
begin
  for rec in
    select * from (values
      ('appointments',         all_roles),
      ('patients',             all_roles),
      ('patient_intakes',      all_roles),
      ('invoices',             bill_roles),
      ('gallery_photos',       bill_roles),
      ('dentist_treatments',   fee_roles),
      ('emr_templates',        care_roles),
      ('visits',               care_roles),
      ('dental_chart_entries', care_roles),
      ('prescriptions',        care_roles),
      ('recall_reminders',     care_roles),
      ('lab_work',             care_roles),
      ('consent_forms',        care_roles),
      ('treatment_plans',      care_roles)
    ) as t(tbl, roles)
  loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = rec.tbl and column_name = 'dentist_id'
    ) then
      execute format('drop policy if exists "Staff manages clinic data" on public.%I', rec.tbl);
      execute format($pol$
        create policy "Staff manages clinic data" on public.%1$I for all
          to authenticated
          using (dentist_id = (select public.dentist_id_for_active_staff())
                 and (select public.staff_role_for_active_staff()) = any(%2$L::text[]))
          with check (dentist_id = (select public.dentist_id_for_active_staff())
                 and (select public.staff_role_for_active_staff()) = any(%2$L::text[]))
      $pol$, rec.tbl, rec.roles);
    end if;
  end loop;

  -- Every team role can READ the clinic's treatments and fees (to quote a
  -- price or fill a bill); only fee_roles change them (rule above).
  if to_regclass('public.dentist_treatments') is not null then
    drop policy if exists "Staff reads clinic treatments" on public.dentist_treatments;
    execute format($pol$
      create policy "Staff reads clinic treatments" on public.dentist_treatments for select
        to authenticated
        using (dentist_id = (select public.dentist_id_for_active_staff())
               and (select public.staff_role_for_active_staff()) = any(%1$L::text[]))
    $pol$, all_roles);
  end if;

  -- Plan steps have no dentist_id: they follow their plan.
  if to_regclass('public.treatment_plan_steps') is not null then
    drop policy if exists "Staff manages clinic plan steps" on public.treatment_plan_steps;
    execute format($pol$
      create policy "Staff manages clinic plan steps" on public.treatment_plan_steps for all
        to authenticated
        using ((select public.staff_role_for_active_staff()) = any(%1$L::text[])
               and plan_id in (select id from public.treatment_plans where dentist_id = (select public.dentist_id_for_active_staff())))
        with check ((select public.staff_role_for_active_staff()) = any(%1$L::text[])
               and plan_id in (select id from public.treatment_plans where dentist_id = (select public.dentist_id_for_active_staff())))
    $pol$, care_roles);
  end if;

  if to_regclass('public.consent_templates') is not null then
    drop policy if exists "Staff reads clinic consent_templates" on public.consent_templates;
    execute format($pol$
      create policy "Staff reads clinic consent_templates" on public.consent_templates for select
        to authenticated
        using (dentist_id = (select public.dentist_id_for_active_staff())
               and (select public.staff_role_for_active_staff()) = any(%1$L::text[]))
    $pol$, care_roles);
  end if;
end $$;

-- Check: one row. staff_rules_with_role_check should equal staff_rules_total
-- (17 when every table exists), and staff_rules_without_role_check should be 0.
select
  count(*) filter (where qual like '%staff_role_for_active_staff%')     as staff_rules_with_role_check,
  count(*)                                                               as staff_rules_total,
  count(*) filter (where qual not like '%staff_role_for_active_staff%') as staff_rules_without_role_check
from pg_policies
where schemaname = 'public'
  and policyname in ('Staff manages clinic data', 'Staff reads clinic treatments',
                     'Staff manages clinic plan steps', 'Staff reads clinic consent_templates');
