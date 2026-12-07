// /api/app/consent  (React Native app, Dec 2026)
// GET  → consent form templates (system and the clinic's own) and the forms
//        already sent or signed, like the dashboard's Consent forms page.
// POST { patientId?, name, phone?, formType, title, text, status: sent|signed|pending }
//      → save a consent form record. The app then opens WhatsApp with the
//      form text for 'sent', the same way the dashboard does.
// Through RLS as the dentist, scoped to the dentist's id.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

export async function GET() {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  const [t, f, d] = await Promise.all([
    c.supabase.from('consent_templates').select('id, form_type, form_title, form_content, is_system, is_active, language, template_group')
      .order('is_system', { ascending: false }).order('form_title'),
    c.supabase.from('consent_forms').select('id, form_type, form_title, patient_name, patient_phone, status, sent_at, signed_at, created_at')
      .eq('dentist_id', c.dentist.id).not('form_text', 'is', null).order('created_at', { ascending: false }).limit(100),
    c.supabase.from('dentists').select('name, clinic_name, phone, whatsapp').eq('id', c.dentist.id).maybeSingle(),
  ])
  if (t.error || f.error) return fail('Could not load consent forms. Please try again.', 500)
  return NextResponse.json({
    clinic: { doctor: d.data?.name || '', clinic: d.data?.clinic_name || '', phone: d.data?.phone || d.data?.whatsapp || '' },
    templates: ownFirst((t.data || []).filter(x => x.is_active !== false)).map(x => ({
      id: x.id as string, type: x.form_type as string, title: x.form_title as string, text: (x.form_content as string) || '',
      language: (x.language as string) || 'en', group: (x.template_group as string) || (x.form_type as string),
      own: !x.is_system,
    })),
    forms: (f.data || []).map(x => ({
      id: x.id as string, title: x.form_title as string, name: (x.patient_name as string) || 'Patient', phone: (x.patient_phone as string) || null,
      status: x.status as string, date: String(x.signed_at || x.sent_at || x.created_at).slice(0, 10),
    })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

// The clinic's own wording (7 Dec 2026) replaces the system form of the same
// group and language, so each form shows once.
function ownFirst<T extends { is_system?: unknown; template_group?: unknown; form_type?: unknown; language?: unknown }>(rows: T[]): T[] {
  const key = (x: T) => `${x.template_group || x.form_type}|${x.language || 'en'}`
  const own = new Set(rows.filter(x => !x.is_system).map(key))
  return rows.filter(x => !x.is_system || !own.has(key(x)))
}

export async function POST(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  const b = await request.json().catch(() => null) as Record<string, unknown> | null
  const s = (k: string, n: number) => String(b?.[k] ?? '').trim().slice(0, n)
  const name = s('name', 120), title = s('title', 200), type = s('formType', 60), text = s('text', 20000)
  const status = b?.status === 'signed' || b?.status === 'pending' ? b.status : 'sent'
  if (!name) return fail('Add the patient’s name.', 400)
  if (!type || !title) return fail('Pick a consent form.', 400)
  if (!text) return fail('The form text is empty.', 400)
  let patientId: string | null = null
  if (typeof b?.patientId === 'string' && b.patientId) {
    const { data: p } = await c.supabase.from('patients').select('id').eq('id', b.patientId).eq('dentist_id', c.dentist.id).maybeSingle()
    if (!p) return fail('Patient not found.', 404)
    patientId = p.id as string
  }
  const now = new Date().toISOString()
  const { data, error } = await c.supabase.from('consent_forms').insert({
    dentist_id: c.dentist.id, patient_id: patientId, form_type: type, form_title: title, form_text: text,
    form_content: { __v: 2, text }, patient_name: name, patient_phone: s('phone', 20) || null, status,
    sent_at: status === 'sent' ? now : null, signed_at: status === 'signed' ? now : null, signature_method: 'manual',
  }).select('id').single()
  if (error || !data) return fail('Could not save the consent form. Please try again.', 500)
  return NextResponse.json({ ok: true, id: data.id })
}
