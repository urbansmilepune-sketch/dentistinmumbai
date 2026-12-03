// GET /api/app/plans  (React Native app, Dec 2026)
// Pending treatment plans, the same list as the dashboard's Pending plans:
// plans the patient said "later" to, and plans with sittings still left.
// Read through RLS as the dentist, scoped to the dentist's id.
import { NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

type Step = { estimated_cost: number | null; status: string | null }
type Plan = {
  id: string; title: string | null; status: string; created_at: string; updated_at: string | null
  total_estimated_cost: number | null; total_cost: number | null
  patients: { id: string; name: string | null; phone: string | null } | { id: string; name: string | null; phone: string | null }[] | null
  treatment_plan_steps: Step[] | null
}

export async function GET() {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const [{ data, error }, { data: me }] = await Promise.all([
    c.supabase.from('treatment_plans')
      .select('id, title, status, created_at, updated_at, total_estimated_cost, total_cost, patients(id, name, phone), treatment_plan_steps(estimated_cost, status)')
      .eq('dentist_id', c.dentist.id).in('status', ['presented', 'accepted', 'in_progress'])
      .order('created_at', { ascending: false }).limit(500),
    c.supabase.from('dentists').select('clinic_name, name').eq('id', c.dentist.id).maybeSingle(),
  ])
  if (error) return fail('Could not load plans. Please try again.', 500)
  const plans = []
  for (const p of (data || []) as unknown as Plan[]) {
    const steps = p.treatment_plan_steps || []
    const left = steps.filter(s => s.status !== 'completed' && s.status !== 'skipped')
    if (steps.length && !left.length) continue
    const remaining = steps.length ? left.reduce((s, x) => s + Number(x.estimated_cost || 0), 0) : Number(p.total_estimated_cost || p.total_cost || 0)
    const pt = Array.isArray(p.patients) ? p.patients[0] : p.patients
    plans.push({
      id: p.id, title: p.title || 'Treatment Plan', later: p.status === 'presented',
      created: p.created_at.slice(0, 10), updated: (p.updated_at || p.created_at).slice(0, 10),
      remaining, stepsLeft: left.length,
      patientId: pt?.id || null, patientName: pt?.name || 'Patient', phone: pt?.phone || null,
    })
  }
  return NextResponse.json({ plans, clinic: me?.clinic_name || me?.name || '' }, { headers: { 'Cache-Control': 'no-store' } })
}
