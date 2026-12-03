// Treatment plan helpers for the React Native app's /api/app/treatment-plans
// routes (Dec 2026). Mirrors the dashboard's Treatment plan page: tooth_numbers
// is a text[] column (with the legacy text tooth_number kept in step), and the
// plan total is the sum of the step costs.

export const PLAN_SELECT = 'id, title, status, notes, created_at, presented_at, accepted_at, declined_at, total_estimated_cost, total_cost, treatment_plan_steps(id, step_number, treatment_name, tooth_numbers, tooth_number, estimated_cost, status, completed_at)'

export interface StepRow {
  id: string; step_number: number; treatment_name: string | null
  tooth_numbers: unknown; tooth_number: string | null; estimated_cost: number | null
  status: string | null; completed_at: string | null
}
export interface PlanRow {
  id: string; title: string | null; status: string | null; notes: string | null; created_at: string
  presented_at: string | null; accepted_at: string | null; declined_at: string | null
  total_estimated_cost: number | null; total_cost: number | null
  treatment_plan_steps: StepRow[] | null
}

/** "25, 26 and 27" → ["25","26","27"], same as the dashboard. */
export function parseTeeth(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String).map(t => t.trim()).filter(Boolean).slice(0, 32)
  if (typeof raw !== 'string') return []
  return raw.replace(/\band\b/gi, ' ').split(/[\s,]+/).map(t => t.trim()).filter(Boolean).slice(0, 32)
}

function teethText(v: unknown, legacy: string | null): string | null {
  if (Array.isArray(v)) return v.length ? v.join(', ') : legacy
  if (typeof v === 'string' && v.trim()) return v.trim()
  return legacy
}

export function shapePlan(p: PlanRow) {
  const steps = (p.treatment_plan_steps || []).slice().sort((a, b) => a.step_number - b.step_number).map(s => ({
    id: s.id, n: s.step_number, name: s.treatment_name || 'Treatment', teeth: teethText(s.tooth_numbers, s.tooth_number),
    cost: Number(s.estimated_cost || 0), status: s.status || 'pending', completedAt: s.completed_at,
  }))
  const total = steps.length ? steps.reduce((s, x) => s + x.cost, 0) : Number(p.total_estimated_cost || p.total_cost || 0)
  return {
    id: p.id, title: p.title || 'Treatment Plan', status: p.status || 'draft', notes: p.notes,
    created: p.created_at.slice(0, 10), total, steps,
    done: steps.filter(s => s.status === 'completed').length,
  }
}

export interface CleanStep { name: string; teeth: string[]; cost: number }

/** Validates steps from the app. Returns an error sentence on bad input. */
export function cleanSteps(raw: unknown): CleanStep[] | string {
  const list = Array.isArray(raw) ? raw.slice(0, 40) : []
  const out: CleanStep[] = []
  for (const r of list as Array<{ name?: unknown; teeth?: unknown; cost?: unknown }>) {
    const name = String(r?.name || '').trim().slice(0, 160)
    if (!name) return 'Type a treatment for each step.'
    const cost = Math.round(Number(r?.cost) || 0)
    if (cost < 0 || cost > 10_000_000) return 'Check the cost of each step.'
    out.push({ name, teeth: parseTeeth(r?.teeth), cost })
  }
  return out
}
