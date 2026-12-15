-- Staff roles groundwork (15 Dec 2026, Phase 0 of the enquiry tracker /
-- plan review / work log build). Safe to run more than once.
--
-- 1. Three more clinic roles: head_dentist (senior dentist who will review
--    plans), dental_assistant (chairside) and sales_executive (shown as
--    "Patient Coordinator": follows up enquiries, books consultations).
-- 2. Two helpers new tables will use in their access rules, so the database
--    itself checks a person's role, not just the dashboard menu:
--      staff_role_for_active_staff()           -> the signed-in staff role
--      has_clinic_role(dentist_id, roles[])    -> owner, co-owner, or an
--                                                 active staff member whose
--                                                 role is in the list
-- 3. Role history: every invite, role change, accept and removal is written
--    to clinic_staff_role_changes by a trigger, with who did it. Nobody can
--    edit or delete that history (no update/delete rule). Only the clinic
--    owner can read it.
--
-- Existing access rules on appointments, invoices etc. are NOT changed here.
-- That is a separate, later step.

-- 1. Allowed roles ---------------------------------------------------------
alter table public.clinic_staff drop constraint if exists clinic_staff_role_check;
alter table public.clinic_staff add constraint clinic_staff_role_check
  check (role in ('owner', 'head_dentist', 'associate_dentist', 'dental_assistant', 'reception', 'sales_executive'));

-- Who made the latest change (set by the server when the owner invites,
-- changes a role or removes someone). Read by the history trigger.
alter table public.clinic_staff add column if not exists updated_by_name text;

-- 2. Role helpers ----------------------------------------------------------
create or replace function public.staff_role_for_active_staff()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.clinic_staff
  where lower(email) = lower(auth.jwt() ->> 'email')
    and status = 'active'
  limit 1;
$$;

grant execute on function public.staff_role_for_active_staff() to authenticated;

create or replace function public.has_clinic_role(p_dentist_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    exists (
      select 1 from public.dentists d
      where d.id = p_dentist_id
        and d.email = auth.jwt() ->> 'email'
    )
    or exists (
      select 1 from public.clinic_staff s
      where s.dentist_id = p_dentist_id
        and lower(s.email) = lower(auth.jwt() ->> 'email')
        and s.status = 'active'
        and (s.role = 'owner' or s.role = any(p_roles))
    );
$$;

grant execute on function public.has_clinic_role(uuid, text[]) to authenticated;

-- 3. Role history ----------------------------------------------------------
create table if not exists public.clinic_staff_role_changes (
  id              uuid primary key default gen_random_uuid(),
  dentist_id      uuid not null references public.dentists(id) on delete cascade,
  staff_id        uuid references public.clinic_staff(id) on delete set null,
  staff_name      text,
  old_role        text,
  new_role        text,
  old_status      text,
  new_status      text,
  changed_by_user uuid,
  changed_by_name text,
  changed_at      timestamptz not null default now()
);

create index if not exists clinic_staff_role_changes_dentist_idx
  on public.clinic_staff_role_changes (dentist_id, changed_at desc);

alter table public.clinic_staff_role_changes enable row level security;

drop policy if exists "Owner reads own staff role history" on public.clinic_staff_role_changes;
create policy "Owner reads own staff role history" on public.clinic_staff_role_changes
  for select to authenticated
  using (dentist_id in (select id from public.dentists where email = auth.jwt() ->> 'email'));

create or replace function public.clinic_staff_log_role_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.clinic_staff_role_changes
      (dentist_id, staff_id, staff_name, old_role, new_role, old_status, new_status, changed_by_user, changed_by_name)
    values
      (new.dentist_id, new.id, new.name, null, new.role, null, new.status, auth.uid(), new.updated_by_name);
  elsif new.role is distinct from old.role or new.status is distinct from old.status then
    insert into public.clinic_staff_role_changes
      (dentist_id, staff_id, staff_name, old_role, new_role, old_status, new_status, changed_by_user, changed_by_name)
    values
      (new.dentist_id, new.id, new.name, old.role, new.role, old.status, new.status, auth.uid(),
       -- Accepting an invite is done by the staff member themself.
       case when old.status = 'pending' and new.status = 'active' and new.role is not distinct from old.role
            then new.name else new.updated_by_name end);
  end if;
  return new;
end;
$$;

drop trigger if exists clinic_staff_role_change_log on public.clinic_staff;
create trigger clinic_staff_role_change_log
  after insert or update on public.clinic_staff
  for each row execute function public.clinic_staff_log_role_change();

-- Check: one row, every column should say true.
select
  exists (select 1 from pg_constraint where conname = 'clinic_staff_role_check'
          and pg_get_constraintdef(oid) like '%sales_executive%')                     as six_roles_allowed,
  exists (select 1 from pg_proc where proname = 'staff_role_for_active_staff')     as role_helper,
  exists (select 1 from pg_proc where proname = 'has_clinic_role')                 as has_clinic_role_helper,
  exists (select 1 from information_schema.tables where table_schema = 'public'
          and table_name = 'clinic_staff_role_changes')                            as history_table,
  exists (select 1 from pg_trigger where tgname = 'clinic_staff_role_change_log')  as history_trigger,
  exists (select 1 from information_schema.columns where table_schema = 'public'
          and table_name = 'clinic_staff' and column_name = 'updated_by_name')     as updated_by_column;
