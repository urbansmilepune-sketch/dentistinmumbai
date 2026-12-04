-- What Others See (4 Dec 2026): each dentist chooses what other dentists see
-- on their DentistIn profile (app + dentistinindia.in). Patient city sites are
-- not affected. Empty object = the safe defaults in src/lib/networkPrivacy.ts
-- (phone and fees hidden, everything else shown, every dentist can message).
alter table public.dentists
  add column if not exists network_privacy jsonb not null default '{}'::jsonb;

comment on column public.dentists.network_privacy is
  'What Others See switches: photo, clinic, experience, phone, fees, timings, cases, posts, counts (bool) and message (all|follow|none). Missing keys use the defaults in src/lib/networkPrivacy.ts.';
