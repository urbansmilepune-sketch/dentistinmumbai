// Builds the SQL that adds the translated built-in consent templates.
// Usage: node supabase/consent-translations/build-sql.mjs > out.sql
import { TRANSLATIONS } from './consent-translations.mjs'

const q = s => `$ct$${s}$ct$`
const out = [
  '-- Translated built-in consent templates (6 Dec 2026).',
  '-- Adds Hindi, Marathi, Kannada, Telugu, Tamil, Bengali and Punjabi versions of',
  '-- the six built-in English consent forms, so the Send page offers those languages.',
  '-- AI translations: the English template stays the reference, and a dentist or',
  '-- lawyer who reads each language should check the wording before use.',
  '-- Safe to run more than once: a row is added only when that form has no',
  '-- built-in template in that language yet. Nothing is changed or deleted.',
  '',
]
for (const [lang, forms] of Object.entries(TRANSLATIONS)) {
  for (const [group, t] of Object.entries(forms)) {
    if (t.content.includes('$ct$') || t.title.includes('$ct$')) throw new Error('quote clash')
    out.push(
      `insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)`,
      `select '${group}', ${q(t.title)}, ${q(t.content)}, true, true, false, '${lang}', '${group}'`,
      `where not exists (select 1 from public.consent_templates where is_system and template_group = '${group}' and language = '${lang}');`,
      '',
    )
  }
}
out.push(
  '-- Check: should list 6 forms, each with en + 7 more languages.',
  "select template_group, string_agg(language, ', ' order by language) as languages",
  'from public.consent_templates where is_system and template_group in',
  "  ('anaesthesia','extraction','implant','orthodontic','rct','surgery')",
  'group by template_group order by template_group;',
)
console.log(out.join('\n'))
