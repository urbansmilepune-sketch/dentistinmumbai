-- Consent forms stay English only (Ashish, 6 Dec 2026).
-- Removes the translated built-in consent templates that
-- dentists-love/5-run-in-supabase.sql added earlier the same day
-- (Hindi, Marathi, Kannada, Telugu, Tamil, Bengali, Punjabi versions of the
-- six built-in forms). Only built-in (is_system) rows are touched: the
-- English templates, the English + Marathi basal implant form, every
-- dentist's own templates, and every consent form already sent or signed
-- (those keep their own copy of the text) stay as they are.
delete from public.consent_templates
where is_system
  and dentist_id is null
  and language in ('hi', 'mr', 'kn', 'te', 'ta', 'bn', 'pa')
  and template_group in ('anaesthesia', 'extraction', 'implant', 'orthodontic', 'rct', 'surgery');

-- Check: each of the 6 forms should list only "en"; basal_implant stays "both".
select template_group, string_agg(language, ', ' order by language) as languages
from public.consent_templates where is_system
group by template_group order by template_group;
