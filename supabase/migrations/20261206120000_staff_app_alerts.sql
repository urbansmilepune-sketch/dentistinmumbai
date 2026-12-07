-- Phone alerts for clinic team members in the app (6 Dec 2026).
-- A receptionist or associate who signs in to the app saves their phone on
-- the owner's clinic. These two columns say whose phone it is, so team phones
-- get the clinic's booking/change/review alerts but never the dentist's own
-- DentistIn India alerts (replies, messages, jobs).
-- Every existing row is the dentist's own phone, so the default is true.
-- Safe to run more than once.

alter table public.dentist_app_tokens add column if not exists user_email text;
alter table public.dentist_app_tokens add column if not exists is_owner boolean not null default true;

-- Check: should show both columns.
select column_name, data_type, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'dentist_app_tokens' and column_name in ('user_email', 'is_owner');
