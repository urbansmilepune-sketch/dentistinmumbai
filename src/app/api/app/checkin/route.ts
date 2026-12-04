// /api/app/checkin  (React Native app, Phase 2 front desk, Dec 2026)
// Tablet check-in in the app: reception hands the phone or tablet to the
// patient, who fills three short steps. Same rows and rules as the
// dashboard's Tablet check-in (src/app/for-dentists/dashboard/tablet):
// a patients row (new, or the existing one found by mobile number) and a
// patient_intakes row the dentist's visit screen picks up.
// GET                       → clinic name and the tap options (3 languages).
// POST { action: 'lookup', phone }  → the patient already on file, if any.
// POST { action: 'save', ... }      → save, returns the first name.
// Through RLS as the signed-in clinic (dentist or team member).
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail } from '@/lib/appApi'
import { ALLERGIES, AREAS, CONCERNS, CONDITIONS, SINCE, TRIGGERS } from '@/lib/visitFlow'

export const dynamic = 'force-dynamic'

const ids = (list: Array<{ id: string }>) => new Set(list.map(x => x.id))
const pickMany = (v: unknown, allowed: Set<string>) => (Array.isArray(v) ? v.map(String).filter(x => allowed.has(x)) : []).slice(0, 12)
const pickOne = (v: unknown, allowed: Set<string>) => (typeof v === 'string' && allowed.has(v) ? v : null)
const digits10 = (v: unknown) => String(v || '').replace(/\D/g, '').slice(-10)

export async function GET() {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  const { data: d } = await c.supabase.from('dentists').select('name, clinic_name').eq('id', c.dentist.id).maybeSingle()
  return NextResponse.json({
    clinic: d?.clinic_name || d?.name || '', doctor: d?.name || '',
    options: { concerns: CONCERNS, areas: AREAS, since: SINCE, triggers: TRIGGERS, allergies: ALLERGIES, conditions: CONDITIONS },
  }, { headers: { 'Cache-Control': 'no-store' } })
}

type Existing = { id: string; name: string | null; age: number | null; gender: string | null; allergies: string | null; medical_history: string | null; current_medications: string | null }

async function findPatient(c: NonNullable<Awaited<ReturnType<typeof appClinicClient>>>, phone: string): Promise<Existing | null> {
  const { data } = await c.supabase.from('patients').select('id, name, age, gender, allergies, medical_history, current_medications')
    .eq('dentist_id', c.dentist.id).ilike('phone', `%${phone}`).order('created_at', { ascending: false }).limit(1)
  return (data?.[0] as Existing | undefined) ?? null
}

export async function POST(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  const b = await request.json().catch(() => null) as Record<string, unknown> | null
  const phone = digits10(b?.phone)
  if (phone.length !== 10) return fail('Please enter a 10-digit mobile number', 400)

  if (b?.action === 'lookup') {
    const p = await findPatient(c, phone)
    return NextResponse.json({
      existing: p ? {
        firstName: String(p.name || '').trim().split(/\s+/)[0] || '',
        hasAge: p.age != null, hasGender: !!p.gender,
        allergies: p.allergies || '', conditions: p.medical_history || '', medicines: p.current_medications || '',
      } : null,
    }, { headers: { 'Cache-Control': 'no-store' } })
  }

  if (b?.action !== 'save') return fail('Unknown action.', 400)
  const existing = await findPatient(c, phone)
  const name = String(b.name || '').trim().slice(0, 120)
  if (!existing && name.length < 2) return fail('Please enter your name', 400)
  if (!existing && b.consent !== true) return fail('Please tick the box to continue', 400)
  const ageN = parseInt(String(b.age || ''), 10)
  const age = ageN > 0 && ageN < 130 ? ageN : null
  const gender = ['Male', 'Female', 'Other'].includes(String(b.gender)) ? String(b.gender) : null
  const allergyIds = ids(ALLERGIES), conditionIds = ids(CONDITIONS)
  const other = (k: string) => String(b[k] || '').trim().slice(0, 300)
  const allergyText = b.allergyNone === true ? null : [...pickMany(b.allergies, allergyIds), other('allergyOther')].filter(Boolean).join(', ') || null
  const historyText = b.conditionNone === true ? null : [...pickMany(b.conditions, conditionIds), other('conditionOther')].filter(Boolean).join(', ') || null
  const medsText = other('medicines') || null
  const keepHealth = b.keepHealth === true && !!existing

  let patientId = existing?.id || ''
  if (existing) {
    const patch: Record<string, unknown> = {}
    if (!keepHealth) { patch.allergies = allergyText; patch.medical_history = historyText; patch.current_medications = medsText }
    if (existing.age == null && age) patch.age = age
    if (!existing.gender && gender) patch.gender = gender
    if (Object.keys(patch).length) {
      const { error } = await c.supabase.from('patients').update(patch).eq('id', existing.id).eq('dentist_id', c.dentist.id)
      if (error) return fail('Could not save. Please try again.', 500)
    }
  } else {
    const { data, error } = await c.supabase.from('patients').insert({
      dentist_id: c.dentist.id, name, phone, age, gender,
      allergies: allergyText, medical_history: historyText, current_medications: medsText,
    }).select('id').single()
    if (error || !data) return fail('Could not save. Please try again.', 500)
    patientId = data.id as string
  }
  const lang = ['en', 'hi', 'mr'].includes(String(b.lang)) ? String(b.lang) : 'en'
  const { error: inErr } = await c.supabase.from('patient_intakes').insert({
    dentist_id: c.dentist.id, patient_id: patientId,
    complaint: { concerns: pickMany(b.concerns, ids(CONCERNS)), area: pickOne(b.area, ids(AREAS)), since: pickOne(b.since, ids(SINCE)), triggers: pickMany(b.triggers, ids(TRIGGERS)), lang },
  })
  if (inErr) return fail('Details saved, but the waiting list could not be updated. Please tell the clinic.', 500)
  return NextResponse.json({ ok: true, firstName: (existing?.name || name).trim().split(/\s+/)[0] || '' })
}
