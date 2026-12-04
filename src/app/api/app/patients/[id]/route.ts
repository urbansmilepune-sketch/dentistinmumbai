// GET /api/app/patients/[id]  (React Native app, Dec 2026)
// PATCH { name, phone, ...EDIT_FIELDS } → Edit Details, the same fields and
// rules as the dashboard's Edit Patient (Phase 2, Dec 2026).
// The patient sheet: safety first (allergies, medicines, conditions), then
// dues, upcoming appointments, recent visits and bills. Read through RLS as
// the dentist, and every query is also scoped to the dentist's id, the same
// as the dashboard's patient page.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail } from '@/lib/appApi'
import { recordedState } from '@/lib/medicineWarnings'

const EDIT_FIELDS = ['name', 'phone', 'email', 'age', 'gender', 'blood_group', 'address', 'emergency_contact_name', 'emergency_contact_phone', 'allergies', 'current_medications', 'medical_history'] as const

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const IST = 'Asia/Kolkata'

function field(v: unknown): { state: 'blank' | 'none' | 'value'; text: string | null } {
  const state = recordedState(v)
  return { state, text: state === 'value' ? String(v).trim() : null }
}

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!UUID.test(id)) return fail('Patient not found.', 404)
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  const { supabase, dentist } = c
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())

  const [pRes, vRes, iRes, aRes] = await Promise.all([
    supabase.from('patients').select('id, name, phone, email, age, gender, blood_group, uhid, address, emergency_contact_name, emergency_contact_phone, allergies, current_medications, medical_history, created_at')
      .eq('id', id).eq('dentist_id', dentist.id).maybeSingle(),
    supabase.from('visits').select('id, visit_date, chief_complaint, treatment_done')
      .eq('patient_id', id).eq('dentist_id', dentist.id).order('visit_date', { ascending: false }).limit(10),
    supabase.from('invoices').select('id, invoice_no, invoice_date, total, payment_status')
      .eq('patient_id', id).eq('dentist_id', dentist.id).order('invoice_date', { ascending: false }).limit(20),
    supabase.from('appointments').select('id, appt_date, time_slot, status, treatments(name)')
      .eq('patient_id', id).eq('dentist_id', dentist.id).gte('appt_date', today).neq('status', 'cancelled')
      .order('appt_date', { ascending: true }).limit(5),
  ])
  const p = pRes.data
  if (!p) return fail('Patient not found.', 404)
  const invoices = (iRes.data || []).map(i => ({
    id: i.id as string, no: (i.invoice_no as string) || '', date: i.invoice_date as string,
    total: Number(i.total || 0), status: (i.payment_status as string) || 'pending',
  }))
  return NextResponse.json({
    id: p.id, name: p.name || 'Patient', phone: p.phone || null, email: p.email || null,
    age: p.age ?? null, gender: p.gender || null, bloodGroup: p.blood_group || null, uhid: p.uhid || null,
    since: p.created_at,
    // Edit Details (Phase 2, Dec 2026): the raw text of every field the
    // dashboard's Edit Patient form has.
    edit: Object.fromEntries(EDIT_FIELDS.map(k => [k, (p as Record<string, unknown>)[k] == null ? '' : String((p as Record<string, unknown>)[k])])),
    allergies: field(p.allergies),
    medicines: field(p.current_medications),
    conditions: field(p.medical_history),
    dues: invoices.filter(i => i.status === 'pending' || i.status === 'overdue').reduce((s, i) => s + i.total, 0),
    upcoming: (aRes.data || []).map(a => {
      const t = Array.isArray(a.treatments) ? a.treatments[0] : a.treatments
      return { id: a.id as string, date: a.appt_date as string, time: (a.time_slot as string) || null, status: a.status as string, treatment: (t as { name?: string } | null)?.name ?? null }
    }),
    visits: (vRes.data || []).map(v => ({ id: v.id as string, date: v.visit_date as string, complaint: (v.chief_complaint as string) || null, done: (v.treatment_done as string) || null })),
    invoices,
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!UUID.test(id)) return fail('Patient not found.', 404)
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  const b = await request.json().catch(() => null) as Record<string, unknown> | null
  if (!b) return fail('Nothing to save.', 400)
  const patch: Record<string, string | number | null> = {}
  for (const k of EDIT_FIELDS) {
    if (!(k in b)) continue
    const v = String(b[k] ?? '').trim().slice(0, k === 'address' || k === 'medical_history' ? 1000 : 300)
    patch[k] = k === 'age' ? (v ? (parseInt(v, 10) >= 0 && parseInt(v, 10) < 130 ? parseInt(v, 10) : null) : null) : (v || null)
  }
  if (!patch.name || !patch.phone) return fail('Name and phone are required.', 400)
  const { data, error } = await c.supabase.from('patients').update(patch).eq('id', id).eq('dentist_id', c.dentist.id).select('id')
  if (error) return fail('Could not save. Please try again.', 500)
  if (!data?.length) return fail('Could not save. You may not have permission to edit this patient.', 403)
  return NextResponse.json({ ok: true })
}
