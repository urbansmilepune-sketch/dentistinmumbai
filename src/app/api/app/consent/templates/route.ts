// /api/app/consent/templates  (React Native app, 7 Dec 2026): change the
// wording of a consent form for this clinic, as on the dashboard's Consent
// Forms > Templates page.
// POST   { templateId, title?, text } → a system form is saved as the
//        clinic's own copy (the shared row is never changed); the clinic's
//        own form is updated in place.
// DELETE { templateId } → the clinic's own wording is removed (back to the
//        standard form).
// Through RLS as the dentist.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail } from '@/lib/appApi'

export const dynamic = 'force-dynamic'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  const b = await request.json().catch(() => null) as { templateId?: string; title?: string; text?: string } | null
  const id = String(b?.templateId || '')
  const text = String(b?.text || '').trim().slice(0, 20000)
  if (!UUID.test(id)) return fail('Pick a consent form.', 400)
  if (text.length < 20) return fail('The wording is too short.', 400)
  const { data: src } = await c.supabase.from('consent_templates')
    .select('id, dentist_id, form_type, form_title, is_system, language, template_group').eq('id', id).maybeSingle()
  if (!src) return fail('Consent form not found.', 404)
  const title = String(b?.title || src.form_title || '').trim().slice(0, 120) || String(src.form_title)
  if (!src.is_system && src.dentist_id === c.dentist.id) {
    const { error } = await c.supabase.from('consent_templates').update({ form_title: title, form_content: text }).eq('id', id)
    if (error) return fail('Could not save. Please try again.', 500)
    return NextResponse.json({ ok: true, id })
  }
  const { data, error } = await c.supabase.from('consent_templates').insert({
    dentist_id: c.dentist.id, form_type: src.form_type, form_title: title, form_content: text,
    is_system: false, is_default: false, is_active: true, language: src.language || 'en',
    template_group: src.template_group || src.form_type,
  }).select('id').single()
  if (error || !data) return fail('Could not save. Please try again.', 500)
  return NextResponse.json({ ok: true, id: data.id })
}

export async function DELETE(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  const b = await request.json().catch(() => null) as { templateId?: string } | null
  const id = String(b?.templateId || '')
  if (!UUID.test(id)) return fail('Pick a consent form.', 400)
  const { error } = await c.supabase.from('consent_templates').update({ is_active: false })
    .eq('id', id).eq('dentist_id', c.dentist.id).eq('is_system', false)
  if (error) return fail('Could not remove. Please try again.', 500)
  return NextResponse.json({ ok: true })
}
