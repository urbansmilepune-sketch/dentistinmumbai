-- Observership on the Jobs board (approved by Ashish 12 Dec 2026,
-- /mnt/project-files/student-engagement/mockup.html). Run by hand in the
-- Supabase SQL editor BEFORE merging the code. Safe to run more than once.
--
-- Any dentist with a clinic can offer a few days of chairside watching.
-- They pick who can come (dentists, students or both) and Free or Paid at
-- their own price (paid directly at the clinic; dentistIN takes nothing).
-- A request is a job_applications row with a start date; the clinic
-- accepts it, and after the visit marks it Completed, which makes the
-- observer's certificate and the "Observed At" line on their profile.

-- 1. New role. The fee sits in pay_min = pay_max with pay_unit 'visit' (0 = Free).
alter table public.jobs drop constraint if exists jobs_role_check;
alter table public.jobs add constraint jobs_role_check
  check (role in ('associate', 'consultant', 'locum', 'teaching', 'internship', 'observership'));
alter table public.jobs add column if not exists obs_open_to text not null default 'both';
alter table public.jobs drop constraint if exists jobs_obs_open_to_check;
alter table public.jobs add constraint jobs_obs_open_to_check check (obs_open_to in ('dentists', 'students', 'both'));
alter table public.jobs add column if not exists obs_days smallint;
alter table public.jobs add column if not exists obs_seats smallint;

-- 2. Requests: preferred start date, Accepted and Completed.
alter table public.job_applications add column if not exists start_date date;
alter table public.job_applications add column if not exists completed_at timestamptz;
alter table public.job_applications drop constraint if exists job_applications_status_check;
alter table public.job_applications add constraint job_applications_status_check
  check (status in ('new', 'shortlisted', 'not_suitable', 'hired', 'closed', 'accepted', 'completed'));
create index if not exists job_applications_completed_idx on public.job_applications (dentist_id) where status = 'completed';
