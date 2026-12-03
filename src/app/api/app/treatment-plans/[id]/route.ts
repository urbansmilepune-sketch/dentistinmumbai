// /api/app/treatment-plans/[id]  (React Native app, Dec 2026)
// POST { action } on one treatment plan, the same changes as the dashboard:
//   status     { status: draft | presented | accepted | declined }
//   addStep    { step: { name, teeth?, cost? } }
//   step       { stepId, status: pending | scheduled | completed | skipped }
//   deleteStep { stepId }
//   bill       make an unpaid bill from the plan's steps
// DELETE removes the plan. Through RLS as the dentist, scoped to their id.
// Every write selects its rows back so a write RLS filtered out shows as an
// error instead of a silent no-op.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'
import { PLAN_SELECT, cleanSteps, shapePlan, type PlanRow } from '@/lib/appPlans'

export const dynamic = 'force-dynamic'

const PLAN_STATUSES = new Set(['draft', 'presented', 'accepted', 'declined'])
const STEP_STATUSES = new Set(['pending', 'scheduled', 'completed', 'skipped'])

type Ctx = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, ctx: Ctx) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const { id } = await ctx.params
  const { supabase, dentist } = c
  const load = async () => {
    const { data } = await supabase.from('treatment_plans').select(`${PLAN_SELECT}, patient_id`).eq('id', id).eq('dentist_id', dentist.id).maybeSingle()
    return data as unknown as (PlanRow & { patient_id: string }) | null
  }
  const plan = await load()
  if (!plan) return fail('Plan not found.', 404)
  const steps = (plan.treatment_plan_steps || []).slice().sort((a, b) => a.step_number - b.step_number)
  const b = await request.json().catch(() => null) as { action?: string; status?: string; stepId?: string; step?: unknown } | null
  const now = new Date().toISOString()

  async function setPlan(patch: Record<string, unknown>) {
    const { data, error } = await supabase.from('treatment_plans').update(patch).eq('id', id).eq('dentist_id', dentist.id).select('id')
    return !error && !!data?.length
  }
  async function syncTotal() {
    const { data } = await supabase.from('treatment_plan_steps').select('estimated_cost').eq('plan_id', id)
    const total = (data || []).reduce((s, r) => s + Number(r.estimated_cost || 0), 0)
    return setPlan({ total_estimated_cost: total, total_cost: total })
  }
  const ok = async (extra: Record<string, unknown> = {}) => {
    const fresh = await load()
    return NextResponse.json({ ok: true, plan: fresh ? shapePlan(fresh) : null, ...extra })
  }

  switch (b?.action) {
    case 'status': {
      const status = String(b.status || '')
      if (!PLAN_STATUSES.has(status)) return fail('Unknown status.', 400)
      const patch: Record<string, unknown> = { status }
      if (status === 'presented' && !plan.presented_at) patch.presented_at = now
      if (status === 'accepted' && !plan.accepted_at) patch.accepted_at = now
      if (status === 'declined' && !plan.declined_at) patch.declined_at = now
      if (!(await setPlan(patch))) return fail('The plan was not updated. Please try again.', 500)
      return ok()
    }
    case 'addStep': {
      const clean = cleanSteps([b.step])
      if (typeof clean === 'string') return fail(clean, 400)
      const s = clean[0]
      const { data, error } = await supabase.from('treatment_plan_steps').insert({
        plan_id: id, step_number: (steps[steps.length - 1]?.step_number || 0) + 1, treatment_name: s.name,
        tooth_numbers: s.teeth, tooth_number: s.teeth.join(', ') || null, estimated_cost: s.cost, status: 'pending', notes: null,
      }).select('id')
      if (error || !data?.length) return fail('The step was not added. Please try again.', 500)
      if (!(await syncTotal())) return fail('The step was added but the plan total was not saved. Please reload.', 500)
      return ok()
    }
    case 'step': {
      const stepId = String(b.stepId || '')
      const status = String(b.status || '')
      if (!steps.some(s => s.id === stepId)) return fail('Step not found.', 404)
      if (!STEP_STATUSES.has(status)) return fail('Unknown status.', 400)
      const { data, error } = await supabase.from('treatment_plan_steps')
        .update({ status, completed_at: status === 'completed' ? now : null }).eq('id', stepId).eq('plan_id', id).select('id')
      if (error || !data?.length) return fail('The step was not updated. Please try again.', 500)
      // Move the plan along as steps finish, like the dashboard does.
      const next = steps.map(s => s.id === stepId ? { ...s, status } : s)
      const completed = next.filter(s => s.status === 'completed').length
      const finished = next.every(s => s.status === 'completed' || s.status === 'skipped')
      if (finished && completed > 0 && plan.status !== 'completed') await setPlan({ status: 'completed' })
      else if (completed > 0 && ['draft', 'presented', 'accepted', null].includes(plan.status)) await setPlan({ status: 'in_progress' })
      return ok()
    }
    case 'deleteStep': {
      const stepId = String(b.stepId || '')
      if (!steps.some(s => s.id === stepId)) return fail('Step not found.', 404)
      const { data, error } = await supabase.from('treatment_plan_steps').delete().eq('id', stepId).eq('plan_id', id).select('id')
      if (error || !data?.length) return fail('The step was not removed. Please try again.', 500)
      const rest = steps.filter(s => s.id !== stepId)
      const renum = await Promise.all(rest.map((s, i) => s.step_number === i + 1 ? Promise.resolve({ ok: true })
        : supabase.from('treatment_plan_steps').update({ step_number: i + 1 }).eq('id', s.id).select('id').then(r => ({ ok: !r.error && !!r.data?.length }))))
      if (renum.some(r => !r.ok) || !(await syncTotal())) return fail('The step was removed but the order or total was not saved. Please reload.', 500)
      return ok()
    }
    case 'bill': {
      const lines = steps.filter(s => s.status !== 'skipped' && Number(s.estimated_cost) > 0)
      if (!lines.length) return fail('Add a cost to the steps first.', 400)
      const items = lines.map(s => {
        const teeth = Array.isArray(s.tooth_numbers) && s.tooth_numbers.length ? s.tooth_numbers.join(', ') : s.tooth_number
        const label = `${s.treatment_name || 'Treatment'}${teeth ? ` (Tooth ${teeth})` : ''}`
        const amount = Number(s.estimated_cost) || 0
        return { treatment_name: label, description: label, quantity: 1, unit_price: amount, amount }
      })
      const subtotal = items.reduce((s, i) => s + i.amount, 0)
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
      const { data, error } = await supabase.from('invoices').insert({
        invoice_no: `INV-${Date.now().toString().slice(-6)}`, dentist_id: dentist.id, patient_id: plan.patient_id,
        invoice_date: today, items, subtotal, discount: 0, gst_amount: 0, total: subtotal,
        notes: `Generated from treatment plan: ${plan.title || 'Treatment plan'}`, payment_status: 'pending',
      }).select('id, invoice_no, total').single()
      if (error || !data) return fail('The bill was not saved. Please try again.', 500)
      return ok({ bill: { id: data.id, no: data.invoice_no, total: Number(data.total || 0) } })
    }
    default:
      return fail('Unknown action.', 400)
  }
}

export async function DELETE(_request: NextRequest, ctx: Ctx) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const { id } = await ctx.params
  const { data, error } = await c.supabase.from('treatment_plans').delete().eq('id', id).eq('dentist_id', c.dentist.id).select('id')
  if (error || !data?.length) return fail('The plan was not deleted. Please try again.', 500)
  return NextResponse.json({ ok: true })
}
