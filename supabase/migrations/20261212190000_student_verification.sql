-- College list + college ID check for students (approved by Ashish 12 Dec
-- 2026: "Make college ID also in our build and let them add it";
-- /mnt/project-files/student-engagement/mockup.html). Run by hand in the
-- Supabase SQL editor BEFORE merging the code. Safe to run more than once.
--
-- colleges: one row per dental college. Students still type their college;
-- the site matches it to a row (ignoring "dental", "college", dots, case)
-- or adds a new one, so a student is never blocked. Admin confirms the
-- college while checking the ID card, and can merge duplicates.
--
-- dentists.student_verified_at is THE verified-student flag (null until
-- Admin approves the college ID card). Other features (Ask Anonymously,
-- Daily MDS Question ranking, student contests) read only this column.
-- The card image is a private (authenticated) Cloudinary asset, never public.

create table if not exists public.colleges (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 3 and 160),
  key         text not null unique,                 -- loose match key (see src/lib/batch.ts collegeKey)
  city        text,
  status      text not null default 'new' check (status in ('new', 'confirmed', 'merged')),
  merged_into uuid references public.colleges(id) on delete set null,
  added_by    uuid references public.dentists(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists colleges_name_idx on public.colleges (lower(name));
alter table public.colleges enable row level security;

alter table public.dentists add column if not exists college_id uuid references public.colleges(id) on delete set null;
alter table public.dentists add column if not exists student_id_status text not null default 'none';
alter table public.dentists drop constraint if exists dentists_student_id_status_check;
alter table public.dentists add constraint dentists_student_id_status_check check (student_id_status in ('none', 'pending', 'approved', 'rejected'));
alter table public.dentists add column if not exists student_id_submitted_at timestamptz;
alter table public.dentists add column if not exists student_verified_at timestamptz;
alter table public.dentists add column if not exists student_id_note text;
create index if not exists dentists_college_id_idx on public.dentists (college_id) where college_id is not null;
create index if not exists dentists_student_id_pending_idx on public.dentists (student_id_submitted_at desc) where student_id_status = 'pending';
