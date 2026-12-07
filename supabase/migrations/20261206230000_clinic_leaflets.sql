-- Features dentists will love, batch 4 (6 Dec 2026): patient leaflets.
--
-- A clinic's own edits to the standard aftercare leaflets (the standard
-- text lives in src/lib/leaflets.ts). One row per clinic per leaflet; no
-- row = the standard sheet. Patients are never stored here.
--
-- Run by hand in the Supabase SQL editor. Safe to run more than once.
-- Server-only (RLS on, no policies): the dashboard reads and writes it with
-- the service key after checking who is signed in. Until this runs, the
-- Patient Leaflets page still works with the standard text; only Save is off.

create table if not exists public.clinic_leaflets (
  dentist_id   uuid not null references public.dentists(id) on delete cascade,
  leaflet_key  text not null check (char_length(leaflet_key) <= 40),
  title        text check (title is null or char_length(title) <= 60),
  intro        text check (intro is null or char_length(intro) <= 200),
  points       jsonb not null default '[]'::jsonb,
  call_text    text check (call_text is null or char_length(call_text) <= 200),
  updated_at   timestamptz not null default now(),
  primary key (dentist_id, leaflet_key)
);
alter table public.clinic_leaflets enable row level security;

-- Check: should return 1 row.
select table_name from information_schema.tables where table_schema = 'public' and table_name = 'clinic_leaflets';
