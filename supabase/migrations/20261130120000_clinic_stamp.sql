-- Clinic stamp upload (dashboard → Clinic Branding).
-- The stamp image is a private Cloudinary asset (type 'authenticated') at
-- dentistin/stamps/<dentist id>/stamp. This column only records that one
-- exists and when it last changed (null = no stamp).
alter table public.dentists add column if not exists stamp_updated_at timestamptz;
