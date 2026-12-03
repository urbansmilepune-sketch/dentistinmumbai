-- Clinic tab v2 (3 Dec 2026): "Arrived" on the app's Clinic tab.
-- When a booked patient walks in, the dentist or receptionist marks them
-- arrived; the card turns green. Null means not arrived yet.
alter table public.appointments add column if not exists arrived_at timestamptz;
