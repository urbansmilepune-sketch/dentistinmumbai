-- Enquiry tracker part 2 (15 Dec 2026, Phase 1b). Safe to run more than once.
-- Needs 20261215130000_enquiry_tracker.sql first.
--
-- 1. Automatic linking. When something happens to a person who has an open
--    enquiry (same clinic, same 10-digit phone or same patient file), the
--    enquiry moves forward on its own:
--      appointment added (website, dashboard, app, walk-in) → Consult Booked
--      arrived, visit saved, appointment done, tablet check-in → Visited
--      treatment plan accepted                               → Started Treatment
--    It never moves an enquiry backwards and never touches a closed one.
--    It is done by the database, so every screen (website, app, booking page)
--    is covered. If anything in it goes wrong it only logs a warning: the
--    appointment, visit or plan always saves.
-- 2. Erase an enquiry when the person asks (owner or Co-Owner only). Wipes
--    name, phone, email and notes, keeps the counts for reports, and keeps a
--    one-way fingerprint of the number in clinic_lead_erasures.

-- 1. Linker ------------------------------------------------------------
create or replace function public.lead_auto_link(
  p_dentist uuid, p_phone text, p_patient uuid, p_kind text,
  p_appointment uuid default null, p_value numeric default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone  text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
  v_lead   public.clinic_leads%rowtype;
  v_target text;
  v_old    int;
  v_new    int;
  v_event  text;
begin
  if p_dentist is null then return; end if;
  if length(v_phone) <> 10 then v_phone := null; end if;
  if v_phone is null and p_patient is null then return; end if;

  select * into v_lead
  from public.clinic_leads
  where dentist_id = p_dentist
    and erased_at is null
    and status not in ('converted', 'lost')
    and ((v_phone is not null and phone = v_phone)
         or (p_patient is not null and patient_id = p_patient))
  order by created_at desc
  limit 1;
  if not found then return; end if;

  v_target := case p_kind
    when 'appointment' then 'consult_booked'
    when 'visit'       then 'visited'
    when 'plan'        then 'converted'
  end;
  if v_target is null then return; end if;

  v_old := case v_lead.status when 'new' then 0 when 'contacted' then 1 when 'follow_up' then 1
             when 'consult_booked' then 2 when 'visited' then 3 else 4 end;
  v_new := case v_target when 'consult_booked' then 2 when 'visited' then 3 else 4 end;
  v_event := case p_kind when 'appointment' then 'appointment_linked'
                         when 'visit' then 'visit_linked' else 'converted' end;

  if v_new > v_old then
    update public.clinic_leads set
      status            = v_target,
      patient_id        = coalesce(patient_id, p_patient),
      appointment_id    = coalesce(p_appointment, appointment_id),
      next_follow_up_at = null,
      converted_at      = case when v_target = 'converted' then now() else converted_at end,
      expected_value    = case when v_target = 'converted' and coalesce(p_value, 0) > 0
                               then p_value else expected_value end
    where id = v_lead.id;
    insert into public.clinic_lead_events
      (dentist_id, lead_id, kind, from_status, to_status, actor_name, source)
    values (p_dentist, v_lead.id, v_event, v_lead.status, v_target, 'Automatic', 'auto');
  elsif p_kind = 'appointment' and p_appointment is not null
        and p_appointment is distinct from v_lead.appointment_id then
    -- Another appointment for a person already further along: link it, no status move.
    update public.clinic_leads set
      appointment_id = p_appointment,
      patient_id     = coalesce(patient_id, p_patient)
    where id = v_lead.id;
    insert into public.clinic_lead_events
      (dentist_id, lead_id, kind, actor_name, source)
    values (p_dentist, v_lead.id, 'appointment_linked', 'Automatic', 'auto');
  elsif v_lead.patient_id is null and p_patient is not null then
    update public.clinic_leads set patient_id = p_patient where id = v_lead.id;
  end if;
exception when others then
  raise warning 'lead_auto_link failed: %', sqlerrm;
end;
$$;

-- Only the triggers below may call it.
revoke all on function public.lead_auto_link(uuid, text, uuid, text, uuid, numeric) from public, anon, authenticated;

-- 2. Triggers ----------------------------------------------------------
create or replace function public.lead_link_from_appointment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    if tg_op = 'INSERT' then
      if coalesce(new.status, '') not in ('cancelled', 'no_show') then
        perform public.lead_auto_link(new.dentist_id, new.patient_phone, new.patient_id, 'appointment', new.id, null);
      end if;
    elsif (new.arrived_at is not null and old.arrived_at is null)
       or (new.status = 'completed' and old.status is distinct from 'completed') then
      perform public.lead_auto_link(new.dentist_id, new.patient_phone, new.patient_id, 'visit', new.id, null);
    end if;
  exception when others then
    raise warning 'lead_link_from_appointment failed: %', sqlerrm;
  end;
  return null;
end;
$$;

drop trigger if exists lead_link_appointment on public.appointments;
create trigger lead_link_appointment
  after insert or update of status, arrived_at on public.appointments
  for each row execute function public.lead_link_from_appointment();

create or replace function public.lead_link_from_visit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_phone text;
begin
  begin
    select phone into v_phone from public.patients where id = new.patient_id;
    perform public.lead_auto_link(new.dentist_id, v_phone, new.patient_id, 'visit', null, null);
  exception when others then
    raise warning 'lead_link_from_visit failed: %', sqlerrm;
  end;
  return null;
end;
$$;

drop trigger if exists lead_link_visit on public.visits;
create trigger lead_link_visit
  after insert on public.visits
  for each row execute function public.lead_link_from_visit();

drop trigger if exists lead_link_intake on public.patient_intakes;
create trigger lead_link_intake
  after insert on public.patient_intakes
  for each row execute function public.lead_link_from_visit();

create or replace function public.lead_link_from_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_phone text;
begin
  begin
    if new.status in ('accepted', 'in_progress', 'completed')
       and (tg_op = 'INSERT' or old.status is null
            or old.status not in ('accepted', 'in_progress', 'completed')) then
      select phone into v_phone from public.patients where id = new.patient_id;
      perform public.lead_auto_link(new.dentist_id, v_phone, new.patient_id, 'plan', null,
        nullif(greatest(coalesce(new.total_estimated_cost, 0), coalesce(new.total_cost, 0)), 0));
    end if;
  exception when others then
    raise warning 'lead_link_from_plan failed: %', sqlerrm;
  end;
  return null;
end;
$$;

drop trigger if exists lead_link_plan on public.treatment_plans;
create trigger lead_link_plan
  after insert or update of status on public.treatment_plans
  for each row execute function public.lead_link_from_plan();

-- 3. Erase on request (owner or Co-Owner) -------------------------------
create or replace function public.erase_clinic_lead(p_lead uuid, p_reason text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lead  public.clinic_leads%rowtype;
  v_email text := lower(auth.jwt() ->> 'email');
  v_name  text;
begin
  select * into v_lead from public.clinic_leads where id = p_lead;
  if not found or v_lead.erased_at is not null then return false; end if;

  select name into v_name from public.dentists
   where id = v_lead.dentist_id and lower(email) = v_email;
  if not found then
    select name into v_name from public.clinic_staff
     where dentist_id = v_lead.dentist_id and lower(email) = v_email
       and status = 'active' and role = 'owner';
    if not found then return false; end if;
  end if;

  insert into public.clinic_lead_erasures (dentist_id, lead_id, phone_hash, reason, erased_by_name)
  values (v_lead.dentist_id, v_lead.id,
          case when v_lead.phone ~ '^[0-9]{10}$'
               then encode(sha256(convert_to(v_lead.phone, 'UTF8')), 'hex') end,
          nullif(left(trim(coalesce(p_reason, '')), 300), ''), v_name);

  update public.clinic_leads set
    erased_at = now(), name = null, phone = '', phone_raw = null, email = null,
    source_detail = null, interest_text = null, patient_id = null,
    appointment_id = null, assigned_to = null, next_follow_up_at = null
  where id = v_lead.id;

  update public.clinic_lead_events set note = null where lead_id = v_lead.id;
  insert into public.clinic_lead_events (dentist_id, lead_id, kind, actor_name, source)
  values (v_lead.dentist_id, v_lead.id, 'erased', v_name, 'manual');
  return true;
end;
$$;

revoke all on function public.erase_clinic_lead(uuid, text) from public, anon;
grant execute on function public.erase_clinic_lead(uuid, text) to authenticated;

-- Check: one row, every column should say true.
select
  exists (select 1 from pg_proc where proname = 'lead_auto_link')                                   as linker,
  (select count(*) from information_schema.triggers where trigger_schema = 'public'
     and trigger_name in ('lead_link_appointment','lead_link_visit','lead_link_intake','lead_link_plan')) >= 4
                                                                                                     as four_triggers,
  exists (select 1 from pg_proc where proname = 'erase_clinic_lead')                                as erase_action,
  not has_function_privilege('authenticated',
     'public.lead_auto_link(uuid, text, uuid, text, uuid, numeric)', 'execute')                     as linker_private;
