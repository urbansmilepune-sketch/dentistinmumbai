// /api/app/walkin  (React Native app, Dec 2026)
// GET  → the clinic's treatments, for the walk-in form.
// POST { name, phone, date, time, treatmentId?, notes?, now? } → adds an
//      appointment the same way the dashboard's "Add appointment" does:
//      find the patient by phone (or create them), then insert the
//      appointment. now=true marks it confirmed for a patient in the chair.
// Done through RLS as the dentist. The app then calls the existing
// /api/dentist/appointments/[id]/notify to WhatsApp the patient.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail } from '@/lib/appApi'
import { normaliseSlot } from '@/lib/clinicSlots'

export const dynamic = 'force-dynamic'

function ref(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let r = 'DIM'
  for (let i = 0; i < 6; i++) r += chars[Math.floor(Math.random() * chars.length)]
  return r
}

export async function GET() {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  const { data } = await c.supabase.from('dentist_treatments').select('treatments(id, name)').eq('dentist_id', c.dentist.id)
  const list = (data || []).map(r => (Array.isArray(r.treatments) ? r.treatments[0] : r.treatments) as { id: string; name: string } | null)
    .filter((t): t is { id: string; name: string } => !!t?.id)
    .sort((a, b) => a.name.localeCompare(b.name))
  return NextResponse.json({ treatments: list })
}

export async function POST(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  const { supabase, dentist } = c
  const b = await request.json().catch(() => null) as Record<string, unknown> | null
  const name = String(b?.name || '').trim().slice(0, 120)
  const phone = String(b?.phone || '').trim().slice(0, 20)
  const date = String(b?.date || '')
  const time = normaliseSlot(b?.time)
  const notes = String(b?.notes || '').trim().slice(0, 1000) || null
  const treatmentId = typeof b?.treatmentId === 'string' && b.treatmentId ? b.treatmentId : null
  const digits = phone.replace(/\D/g, '')
  if (name.length < 2) return fail('Add the patient’s name.', 400)
  if (digits.length < 10) return fail('Add a 10-digit mobile number.', 400)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !time) return fail('Pick a date and time.', 400)

  let patientId: string | null = null
  const { data: existing } = await supabase.from('patients').select('id')
    .eq('dentist_id', dentist.id).ilike('phone', `%${digits.slice(-10)}`).limit(1).maybeSingle()
  if (existing?.id) patientId = existing.id as string
  else {
    const { data: created, error } = await supabase.from('patients')
      .insert({ dentist_id: dentist.id, name, phone }).select('id').single()
    if (error || !created) return fail('Could not save the patient. Please try again.', 500)
    patientId = created.id as string
  }

  const { data: appt, error } = await supabase.from('appointments').insert({
    dentist_id: dentist.id, patient_id: patientId, patient_name: name, patient_phone: phone,
    appt_date: date, time_slot: time, treatment_id: treatmentId, status: 'confirmed', notes, reference_no: ref(),
  }).select('id').single()
  if (error || !appt) return fail('Could not save the appointment. Please try again.', 500)
  return NextResponse.json({ ok: true, id: appt.id, patientId })
}
