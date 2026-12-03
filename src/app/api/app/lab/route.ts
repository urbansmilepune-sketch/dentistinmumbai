// /api/app/lab  (React Native app, Dec 2026)
// GET  → the clinic's lab cases, newest first, with the patient's name.
// POST { patientId?, labName?, labPhone?, workType, teeth?, shade?, sentDate?, expectedDate?, cost?, notes? }
//      → a new case with status 'sent', same row as the dashboard's Lab Work.
// Through RLS as the dentist, scoped to the dentist's id.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

const COLS = 'id, patient_id, lab_name, lab_phone, work_type, tooth_numbers, shade, sent_date, expected_return_date, actual_return_date, status, cost, notes, created_at, patients(id, name, phone)'
const DATE = /^\d{4}-\d{2}-\d{2}$/

function shapeLab(r: Record<string, unknown>) {
  const p = (Array.isArray(r.patients) ? r.patients[0] : r.patients) as { id?: string; name?: string; phone?: string } | null
  return {
    id: r.id as string, workType: (r.work_type as string) || 'Lab Work', status: (r.status as string) || 'sent',
    labName: (r.lab_name as string) || null, labPhone: (r.lab_phone as string) || null,
    teeth: (r.tooth_numbers as string) || null, shade: (r.shade as string) || null,
    sent: (r.sent_date as string) || null, expected: (r.expected_return_date as string) || null, returned: (r.actual_return_date as string) || null,
    cost: r.cost == null ? null : Number(r.cost), notes: (r.notes as string) || null,
    patientId: p?.id || null, patientName: p?.name || null, phone: p?.phone || null,
  }
}

export async function GET() {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const { data, error } = await c.supabase.from('lab_work').select(COLS).eq('dentist_id', c.dentist.id)
    .order('created_at', { ascending: false }).limit(300)
  if (error) return fail('Could not load lab work. Please try again.', 500)
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  return NextResponse.json({ today, cases: (data || []).map(r => shapeLab(r as Record<string, unknown>)) }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const b = await request.json().catch(() => null) as Record<string, unknown> | null
  const str = (k: string, n = 120) => String(b?.[k] ?? '').trim().slice(0, n) || null
  const workType = str('workType', 60)
  if (!workType) return fail('Pick the type of work.', 400)
  let patientId: string | null = null
  if (typeof b?.patientId === 'string' && b.patientId) {
    const { data: p } = await c.supabase.from('patients').select('id').eq('id', b.patientId).eq('dentist_id', c.dentist.id).maybeSingle()
    if (!p) return fail('Patient not found.', 404)
    patientId = p.id as string
  }
  const sent = str('sentDate', 10)
  const expected = str('expectedDate', 10)
  if ((sent && !DATE.test(sent)) || (expected && !DATE.test(expected))) return fail('Dates must be real days.', 400)
  const cost = b?.cost === '' || b?.cost == null ? null : Math.round(Number(b.cost))
  if (cost != null && !(cost >= 0)) return fail('Cost must be a number.', 400)
  const { data, error } = await c.supabase.from('lab_work').insert({
    dentist_id: c.dentist.id, patient_id: patientId, lab_name: str('labName'), lab_phone: str('labPhone', 20),
    work_type: workType, tooth_numbers: str('teeth', 60), shade: str('shade', 20),
    sent_date: sent, expected_return_date: expected, status: 'sent', cost, notes: str('notes', 1000),
  }).select(COLS).single()
  if (error || !data) return fail('Could not save the lab case. Please try again.', 500)
  return NextResponse.json({ ok: true, case: shapeLab(data as Record<string, unknown>) })
}
