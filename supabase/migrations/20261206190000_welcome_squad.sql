-- Personal welcome (6 Dec 2026, features dentists will love, batch 2).
-- New alert kind 'welcome': a Welcome Squad member is told that a new
-- dentist just posted for the first time. Boards need no SQL.
--
-- Run by hand in the Supabase SQL editor, after dentists-love/1. Safe to run
-- more than once. Until it runs, the welcome-squad cron does nothing.

alter table public.network_alerts drop constraint if exists network_alerts_kind_check;
alter table public.network_alerts add constraint network_alerts_kind_check
  check (kind in ('follow', 'case_like', 'case_comment', 'post_reply', 'helpful', 'opinion_request', 'recommended', 'thanks', 'welcome'));

-- Finds Welcome Squad members quickly.
create index if not exists dentists_welcome_squad_idx on public.dentists ((network_alert_prefs->>'welcome_squad'))
  where network_alert_prefs->>'welcome_squad' = 'true';

-- Check: should show the new rule with 'welcome' in it.
select pg_get_constraintdef(oid) from pg_constraint where conname = 'network_alerts_kind_check';
