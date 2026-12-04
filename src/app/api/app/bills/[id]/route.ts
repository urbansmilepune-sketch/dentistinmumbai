// /api/app/bills/[id]  (React Native app, Dec 2026)
// GET   → one bill in full (items, discount, GST, notes) for Edit Bill, plus a
//         shareable PDF link (Phase 2, Dec 2026).
// POST  { status: 'paid' | 'pending', method? } → mark paid or back to unpaid,
//         the same update the dashboard's Billing page makes.
// PATCH { items, discount?, gst?, date?, notes?, status?, method? } → edit the
//         bill, like the dashboard's Edit Invoice.
// All through RLS as the dentist, scoped to the dentist's id.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'
import { billFromInput, METHODS, type BillInput } from '@/lib/appBills'
import { billToken } from '@/lib/billLink'
import { getCityBySlug } from '@/config/cities'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ROLE_MSG = 'Your clinic role cannot open this. Ask the clinic owner.'

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!UUID.test(id)) return fail('Bill not found.', 404)
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['reception'])) return fail(ROLE_MSG, 403)
  const [{ data: i }, { data: d }] = await Promise.all([
    c.supabase.from('invoices').select('id, invoice_no, invoice_date, items, subtotal, discount, gst_amount, total, notes, payment_status, payment_method, patient_id, patients(name, phone)')
      .eq('id', id).eq('dentist_id', c.dentist.id).maybeSingle(),
    c.supabase.from('dentists').select('city, clinic_name, name').eq('id', c.dentist.id).maybeSingle(),
  ])
  if (!i) return fail('Bill not found.', 404)
  const p = (Array.isArray(i.patients) ? i.patients[0] : i.patients) as { name?: string; phone?: string } | null
  const token = billToken(i.id as string)
  const items = (Array.isArray(i.items) ? i.items : []) as Array<Record<string, unknown>>
  return NextResponse.json({
    id: i.id, no: i.invoice_no || '', date: i.invoice_date, notes: i.notes || '',
    status: i.payment_status || 'pending', method: i.payment_method || null,
    patientId: i.patient_id || null, patientName: p?.name || 'Patient', phone: p?.phone || null,
    items: items.map(x => ({
      name: String(x.treatment_name || x.description || ''),
      qty: Number(x.quantity) > 0 ? Number(x.quantity) : 1,
      amount: Number(x.unit_price ?? x.amount ?? 0),
      ...(x.plan_step_id ? { planStepId: String(x.plan_step_id) } : {}),
    })),
    subtotal: Number(i.subtotal || 0), discount: Number(i.discount || 0), gst: Number(i.gst_amount || 0) > 0, gstAmount: Number(i.gst_amount || 0), total: Number(i.total || 0),
    clinic: d?.clinic_name || d?.name || '',
    pdfUrl: token ? `https://${getCityBySlug((d?.city as string) || '').domain}/api/bill/${token}` : null,
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['reception'])) return fail(ROLE_MSG, 403)
  const b = await request.json().catch(() => null) as { status?: string; method?: string } | null
  const status = b?.status === 'paid' ? 'paid' : b?.status === 'pending' ? 'pending' : null
  if (!status) return fail('Unknown status.', 400)
  const patch: Record<string, unknown> = { payment_status: status }
  if (status === 'paid' && b?.method && METHODS.has(b.method)) patch.payment_method = b.method
  const { data, error } = await c.supabase.from('invoices').update(patch).eq('id', id).eq('dentist_id', c.dentist.id).select('id')
  if (error) return fail('Could not update the bill. Please try again.', 500)
  if (!data?.length) return fail('Bill not found.', 404)
  return NextResponse.json({ ok: true, status })
}

export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!UUID.test(id)) return fail('Bill not found.', 404)
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['reception'])) return fail(ROLE_MSG, 403)
  const b = await request.json().catch(() => null) as (BillInput & { status?: string; method?: string; items?: Array<{ planStepId?: string }> }) | null
  const { data: old } = await c.supabase.from('invoices').select('items').eq('id', id).eq('dentist_id', c.dentist.id).maybeSingle()
  if (!old) return fail('Bill not found.', 404)
  const bill = billFromInput(b)
  if ('error' in bill) return fail(bill.error, 400)
  // Keep the plan item a line charges for, so the next sitting doesn't bill it twice.
  const steps = new Set(((Array.isArray(old.items) ? old.items : []) as Array<{ plan_step_id?: string }>).map(x => x.plan_step_id).filter(Boolean))
  bill.items.forEach((it, n) => {
    const step = b?.items?.[n]?.planStepId
    if (step && steps.has(step)) it.plan_step_id = step
  })
  const patch: Record<string, unknown> = {
    items: bill.items, subtotal: bill.subtotal, discount: bill.discount, gst_amount: bill.gst, total: bill.total,
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(b?.date || ''))) patch.invoice_date = b!.date
  if (typeof b?.notes === 'string') patch.notes = b.notes.trim().slice(0, 500) || null
  if (b?.status === 'paid') {
    if (!b.method || !METHODS.has(b.method)) return fail('Pick how the patient paid.', 400)
    patch.payment_status = 'paid'; patch.payment_method = b.method
  } else if (b?.status === 'pending') {
    patch.payment_status = 'pending'; patch.payment_method = null
  }
  const { data, error } = await c.supabase.from('invoices').update(patch).eq('id', id).eq('dentist_id', c.dentist.id).select('id, total')
  if (error) return fail('Could not save the bill. Please try again.', 500)
  if (!data?.length) return fail('Bill not found.', 404)
  return NextResponse.json({ ok: true, total: Number(data[0].total || 0) })
}
