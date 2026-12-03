// /api/app/treatment-plans  (React Native app, Dec 2026)
// GET ?patientId=  One patient's treatment plans with their steps, plus the
//                  treatment list with the clinic's own fees for new steps.
// POST             Create a plan: { patientId, title, notes?, steps: [{ name, teeth?, cost? }] }
// Same tables and columns as the dashboard's Treatment plan page, written
// through RLS as the dentist and scoped to the dentist's id.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'
import { TREATMENTS } from '@/lib/visitFlow'
import { PLAN_SELECT, cleanSteps, shapePlan, type PlanRow } from '@/lib/appPlans'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const patientId = request.nextUrl.searchParams.get('patientId') || ''
  const { supabase, dentist } = c
  const [pt, plans, fees] = await Promise.all([
    supabase.from('patients').select('id, name, phone').eq('id', patientId).eq('dentist_id', dentist.id).maybeSingle(),
    supabase.from('treatment_plans').select(PLAN_SELECT).eq('patient_id', patientId).eq('dentist_id', dentist.id).order('created_at', { ascending: false }),
    supabase.from('dentist_treatments').select('fee_from, treatments(name)').eq('dentist_id', dentist.id),
  ])
  if (pt.error || !pt.data) return fail('Patient not found.', 404)
  if (plans.error) return fail('Could not load plans. Please try again.', 500)

  const fee: Record<string, number> = {}
  for (const r of (fees.data || []) as Array<{ fee_from: number | null; treatments: { name: string | null } | { name: string | null }[] | null }>) {
    const t = Array.isArray(r.treatments) ? r.treatments[0] : r.treatments
    const n = String(t?.name || '').toLowerCase()
    const f = Number(r.fee_from || 0)
    if (!n || !f) continue
    for (const def of TREATMENTS) if (!fee[def.name] && def.match.some(m => n.includes(m))) fee[def.name] = f
  }
  const { data: me } = await supabase.from('dentists').select('clinic_name, name').eq('id', dentist.id).maybeSingle()

  return NextResponse.json({
    patient: { id: pt.data.id, name: pt.data.name || 'Patient', phone: pt.data.phone || null },
    clinic: me?.clinic_name || me?.name || '',
    plans: ((plans.data || []) as unknown as PlanRow[]).map(shapePlan),
    treatments: TREATMENTS.map(t => ({ name: t.name, perTooth: t.perTooth, fee: fee[t.name] || 0 })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const b = await request.json().catch(() => null) as { patientId?: string; title?: string; notes?: string; steps?: unknown } | null
  const { supabase, dentist } = c
  const patientId = String(b?.patientId || '')
  const { data: pt } = await supabase.from('patients').select('id').eq('id', patientId).eq('dentist_id', dentist.id).maybeSingle()
  if (!pt) return fail('Patient not found.', 404)
  const title = String(b?.title || '').trim().slice(0, 160)
  if (!title) return fail('Give the plan a name.', 400)
  const steps = cleanSteps(b?.steps)
  if (typeof steps === 'string') return fail(steps, 400)
  const total = steps.reduce((s, x) => s + x.cost, 0)

  const { data: plan, error } = await supabase.from('treatment_plans').insert({
    patient_id: patientId, dentist_id: dentist.id, title, status: 'draft',
    total_cost: total, total_estimated_cost: total, notes: String(b?.notes || '').trim().slice(0, 2000) || null,
  }).select('id').single()
  if (error || !plan) return fail('The plan was not saved. Please try again.', 500)

  if (steps.length) {
    const { data: rows, error: sErr } = await supabase.from('treatment_plan_steps').insert(steps.map((s, i) => ({
      plan_id: plan.id, step_number: i + 1, treatment_name: s.name,
      tooth_numbers: s.teeth, tooth_number: s.teeth.join(', ') || null,
      estimated_cost: s.cost, status: 'pending', notes: null,
    }))).select('id')
    if (sErr || !rows || rows.length !== steps.length) {
      // Don't leave an empty plan behind (see the visit save bug of May 2026).
      await supabase.from('treatment_plans').delete().eq('id', plan.id).eq('dentist_id', dentist.id)
      return fail('The plan steps were not saved, so the plan was not created. Please try again.', 500)
    }
  }
  const { data: full } = await supabase.from('treatment_plans').select(PLAN_SELECT).eq('id', plan.id).single()
  return NextResponse.json({ ok: true, plan: full ? shapePlan(full as unknown as PlanRow) : { id: plan.id } })
}
