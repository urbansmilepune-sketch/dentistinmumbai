-- Case discussion threads (30 Nov 2026): run this ONCE in Supabase > SQL Editor.
-- Safe to run twice. Until it runs, the site still works: replies just stay
-- in one flat list and "Reply" under a reply posts as a normal reply.

-- Which reply this one answers (null = a reply to the case itself).
-- If the reply being answered is deleted, the answers under it stay and
-- move up to the main list instead of being deleted with it.
alter table public.case_comments
  add column if not exists parent_id uuid references public.case_comments(id) on delete set null;

create index if not exists case_comments_parent_idx on public.case_comments (parent_id);
