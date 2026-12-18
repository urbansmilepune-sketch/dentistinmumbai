-- Dentists choose what patients see on their profile (18 Dec 2026).
-- hidden_fields lists the items a dentist has switched OFF, e.g.
-- {phone,fee,reg}. Empty = everything shown (the default).
-- Run BEFORE the code PR is merged: public pages read this column.

alter table public.dentists
  add column if not exists hidden_fields text[] not null default '{}';

-- Public pages (logged out) and the dentist's own Edit Profile read it.
grant select (hidden_fields) on public.dentists to anon, authenticated;

-- Check: should return one row with hidden_fields = {}
--   select hidden_fields from public.dentists limit 1;
