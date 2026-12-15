-- Enquiry tracker (15 Dec 2026, Phase 1a). Safe to run more than once.
-- Needs 20261215090000_staff_roles_phase0.sql first.
--
-- Every phone call, WhatsApp message, walk-in question or website booking
-- from someone who is not yet a patient becomes an enquiry (a "lead"). The
-- clinic logs it, sets a call-back date and moves it along:
-- new → contacted → follow_up → consult_booked → visited → converted, or lost.
--
-- Tables
--   clinic_leads          one row per enquiry, scoped to the clinic owner
--   clinic_lead_events    append-only history (calls, notes, status moves)
--   clinic_lead_erasures  log of enquiries erased at the person's request
--                         (used from Phase 1b)
--
-- Who sees what (checked in the database, not only in the menu)
--   Owner, Co-Owner, Head Dentist, Reception: every enquiry of the clinic
--   Patient Coordinator: enquiries given to them, plus new unassigned ones
--   Associate Dentist, Dental Assistant: none
-- History has no update or delete rule, so it can't be rewritten.

-- The signed-in team member's own clinic_staff id (for "given to me").
create or replace function public.staff_id_for_active_staff()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id
  from public.clinic_staff
  where lower(email) = lower(auth.jwt() ->> 'email')
    and status = 'active'
  limit 1;
$$;

grant execute on function public.staff_id_for_active_staff() to authenticated;

-- 1. Enquiries ---------------------------------------------------------
create table if not exists public.clinic_leads (
  id                uuid primary key default gen_random_uuid(),
  dentist_id        uuid not null references public.dentists(id) on delete cascade,
  location_id       uuid references public.clinic_locations(id) on delete set null,
  name              text,
  phone             text not null,          -- 10 digits, no +91
  phone_raw         text,                   -- as typed
  email             text,
  source            text not null default 'phone_call',
  source_detail     text,
  interest_treatment_id uuid references public.dentist_treatments(id) on delete set null,
  interest_text     text,
  status            text not null default 'new',
  lost_reason       text,
  assigned_to       uuid references public.clinic_staff(id) on delete set null,
  next_follow_up_at timestamptz,
  expected_value    numeric,
  patient_id        uuid references public.patients(id) on delete set null,
  appointment_id    uuid references public.appointments(id) on delete set null,
  converted_at      timestamptz,
  lost_at           timestamptz,
  created_by_user   uuid default auth.uid(),
  created_by_name   text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  erased_at         timestamptz,
  constraint clinic_leads_status_check check (status in
    ('new','contacted','follow_up','consult_booked','visited','converted','lost')),
  constraint clinic_leads_source_check check (source in
    ('phone_call','whatsapp','walk_in','website_booking','google','instagram','facebook',
     'youtube','patient_referral','dentist_referral','ads','camp','other')),
  constraint clinic_leads_lost_reason_check check (
    status <> 'lost' or lost_reason in ('price','distance','chose_other_clinic','not_reachable','not_ready','other')),
  constraint clinic_leads_phone_check check (phone ~ '^[0-9]{10}$' or erased_at is not null)
);

create index if not exists clinic_leads_status_followup_idx
  on public.clinic_leads (dentist_id, status, next_follow_up_at);
create index if not exists clinic_leads_phone_idx
  on public.clinic_leads (dentist_id, phone);
create index if not exists clinic_leads_created_idx
  on public.clinic_leads (dentist_id, created_at desc);
create index if not exists clinic_leads_assigned_idx
  on public.clinic_leads (assigned_to);
-- No "one open enquiry per phone" rule: families often share one phone.
-- The Quick Add screen warns instead.

create or replace function public.clinic_leads_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists clinic_leads_updated_at on public.clinic_leads;
create trigger clinic_leads_updated_at
  before update on public.clinic_leads
  for each row execute function public.clinic_leads_set_updated_at();

alter table public.clinic_leads enable row level security;

drop policy if exists "Owner manages clinic leads" on public.clinic_leads;
create policy "Owner manages clinic leads" on public.clinic_leads for all
  to authenticated
  using (dentist_id in (select id from public.dentists where email = auth.jwt() ->> 'email'))
  with check (dentist_id in (select id from public.dentists where email = auth.jwt() ->> 'email'));

drop policy if exists "Staff manages clinic leads" on public.clinic_leads;
create policy "Staff manages clinic leads" on public.clinic_leads for all
  to authenticated
  using (
    dentist_id = (select public.dentist_id_for_active_staff())
    and (
      (select public.staff_role_for_active_staff()) in ('owner','head_dentist','reception')
      or (
        (select public.staff_role_for_active_staff()) = 'sales_executive'
        and (assigned_to = (select public.staff_id_for_active_staff())
             or (assigned_to is null and status = 'new'))
      )
    )
  )
  with check (
    dentist_id = (select public.dentist_id_for_active_staff())
    and (
      (select public.staff_role_for_active_staff()) in ('owner','head_dentist','reception')
      or (
        (select public.staff_role_for_active_staff()) = 'sales_executive'
        and (assigned_to = (select public.staff_id_for_active_staff()) or assigned_to is null)
      )
    )
  );

-- 2. History (append-only) ---------------------------------------------
create table if not exists public.clinic_lead_events (
  id           uuid primary key default gen_random_uuid(),
  dentist_id   uuid not null references public.dentists(id) on delete cascade,
  lead_id      uuid not null references public.clinic_leads(id) on delete cascade,
  kind         text not null,
  from_status  text,
  to_status    text,
  note         text,
  call_outcome text,
  actor_user   uuid default auth.uid(),
  actor_name   text,
  source       text not null default 'manual',
  created_at   timestamptz not null default now(),
  constraint clinic_lead_events_kind_check check (kind in
    ('created','call','whatsapp','note','status_change','assigned','follow_up_set',
     'appointment_linked','visit_linked','converted','lost','reopened','erased')),
  constraint clinic_lead_events_outcome_check check (call_outcome is null or call_outcome in
    ('answered','no_answer','busy','wrong_number','call_back_later')),
  constraint clinic_lead_events_source_check check (source in ('manual','auto'))
);

create index if not exists clinic_lead_events_lead_idx
  on public.clinic_lead_events (lead_id, created_at desc);
create index if not exists clinic_lead_events_dentist_idx
  on public.clinic_lead_events (dentist_id, created_at desc);

alter table public.clinic_lead_events enable row level security;

-- Read and add only. A person sees the history of enquiries they can see.
drop policy if exists "Clinic reads lead history" on public.clinic_lead_events;
create policy "Clinic reads lead history" on public.clinic_lead_events for select
  to authenticated
  using (lead_id in (select id from public.clinic_leads));

drop policy if exists "Clinic adds lead history" on public.clinic_lead_events;
create policy "Clinic adds lead history" on public.clinic_lead_events for insert
  to authenticated
  with check (
    lead_id in (select l.id from public.clinic_leads l where l.dentist_id = clinic_lead_events.dentist_id)
  );

-- 3. Erasure log (Phase 1b uses it) ------------------------------------
create table if not exists public.clinic_lead_erasures (
  id             uuid primary key default gen_random_uuid(),
  dentist_id     uuid not null references public.dentists(id) on delete cascade,
  lead_id        uuid references public.clinic_leads(id) on delete set null,
  phone_hash     text,             -- sha256 of the 10-digit phone, never the number
  reason         text,
  erased_by_user uuid default auth.uid(),
  erased_by_name text,
  erased_at      timestamptz not null default now()
);

create index if not exists clinic_lead_erasures_dentist_idx
  on public.clinic_lead_erasures (dentist_id, erased_at desc);

alter table public.clinic_lead_erasures enable row level security;

drop policy if exists "Owner reads lead erasures" on public.clinic_lead_erasures;
create policy "Owner reads lead erasures" on public.clinic_lead_erasures for select
  to authenticated
  using (dentist_id in (select id from public.dentists where email = auth.jwt() ->> 'email'));

drop policy if exists "Owner adds lead erasures" on public.clinic_lead_erasures;
create policy "Owner adds lead erasures" on public.clinic_lead_erasures for insert
  to authenticated
  with check (dentist_id in (select id from public.dentists where email = auth.jwt() ->> 'email'));

-- Check: one row, every column should say true.
select
  exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'clinic_leads')         as leads_table,
  exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'clinic_lead_events')   as history_table,
  exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'clinic_lead_erasures') as erasure_table,
  exists (select 1 from pg_proc where proname = 'staff_id_for_active_staff')                                             as staff_id_helper,
  (select count(*) from pg_policies where schemaname = 'public'
     and tablename in ('clinic_leads','clinic_lead_events','clinic_lead_erasures')) = 6                                   as six_access_rules,
  not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'clinic_lead_events'
     and cmd in ('UPDATE','DELETE','ALL'))                                                                                as history_cannot_be_edited;
