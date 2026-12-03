-- Student profiles (3 Dec 2026). Safe to run more than once.
-- Students are rows in dentists with account_type = 'student' and
-- city = 'student' (a value no city site uses), so every city site and
-- dentistin.in listing leaves them out without any change.
alter table public.dentists add column if not exists account_type text not null default 'dentist';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'dentists_account_type_check') then
    alter table public.dentists add constraint dentists_account_type_check check (account_type in ('dentist','student'));
  end if;
end $$;
alter table public.dentists add column if not exists student_course text;      -- 'BDS' | 'BDS Intern' | 'MDS'
alter table public.dentists add column if not exists student_branch text;      -- MDS branch
alter table public.dentists add column if not exists college text;
alter table public.dentists add column if not exists study_year smallint;      -- 1-5
alter table public.dentists add column if not exists graduation_year smallint;
alter table public.dentists add column if not exists student_place text;       -- college city/town, for display only
alter table public.dentists add column if not exists became_practising_at timestamptz;
create index if not exists dentists_account_type_idx on public.dentists (account_type) where account_type <> 'dentist';

-- "Guided by" on cases posted by students.
alter table public.cases add column if not exists guided_by text;
alter table public.cases add column if not exists guide_department text;

-- Guard: a student row always stays off the patient sites (city 'student'),
-- whatever the profile editor sends, and can only become a practising
-- dentist with a council registration number.
create or replace function public.dentists_student_guard() returns trigger
language plpgsql as $$
begin
  if new.account_type = 'student' then
    new.city := 'student';
  elsif tg_op = 'UPDATE' and old.account_type = 'student' and new.account_type = 'dentist'
        and coalesce(btrim(new.mci_number), '') = '' then
    raise exception 'A council registration number is needed to switch to practising';
  end if;
  return new;
end $$;
drop trigger if exists dentists_student_guard on public.dentists;
create trigger dentists_student_guard before insert or update on public.dentists
  for each row execute function public.dentists_student_guard();

-- Students can reply on cases straight away (dentists still need their
-- listing approved, is_verified). Same rule otherwise.
drop policy if exists "case_comments verified dentist insert" on public.case_comments;
create policy "case_comments verified dentist insert" on public.case_comments
  for insert with check (
    exists (select 1 from public.dentists d
            where d.id = case_comments.dentist_id
              and d.email = (auth.jwt() ->> 'email')
              and (d.is_verified = true or d.account_type = 'student'))
    and exists (select 1 from public.cases c
                where c.id = case_comments.case_id and c.status = 'approved' and c.discussion_enabled = true)
  );
