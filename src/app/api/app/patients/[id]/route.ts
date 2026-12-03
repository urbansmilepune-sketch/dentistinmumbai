// GET /api/app/patients/[id]  (React Native app, Dec 2026)
// The patient sheet: safety first (allergies, medicines, conditions), then
// dues, upcoming appointments, recent visits and bills. Read through RLS as
// the dentist, and every query is also scoped to the dentist's id, the same
// as the dashboard's patient page.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail } from '@/lib/appApi'
import { recordedState } from '@/lib/medicineWarnings'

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
    supabase.from('patients').select('id, name, phone, email, age, gender, blood_group, uhid, allergies, current_medications, medical_history, created_at')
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
