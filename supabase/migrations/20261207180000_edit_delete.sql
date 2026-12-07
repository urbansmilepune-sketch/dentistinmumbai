-- Edit and delete your own comments, replies and messages (7 Dec 2026).
-- Adds an "edited" time to comments, replies and private messages, and a
-- "deleted" time to private messages ("This message was deleted").
-- Safe to run more than once. Nothing is removed.

alter table public.case_comments        add column if not exists edited_at timestamptz;
alter table public.network_post_replies add column if not exists edited_at timestamptz;
alter table public.community_replies    add column if not exists edited_at timestamptz;
alter table public.dm_messages          add column if not exists edited_at timestamptz;
alter table public.dm_messages          add column if not exists deleted_at timestamptz;

-- Check: should list 5 rows.
select table_name, column_name from information_schema.columns
where table_schema = 'public' and column_name in ('edited_at', 'deleted_at')
  and table_name in ('case_comments', 'network_post_replies', 'community_replies', 'dm_messages')
order by 1, 2;
