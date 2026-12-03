// GET /api/app/bills?show=unpaid|all  (React Native app, Dec 2026)
// The clinic's bills with the patient's name, unpaid first. Read through RLS
// as the dentist, scoped to the dentist's id, like the dashboard's Billing.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['reception'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const unpaidOnly = request.nextUrl.searchParams.get('show') !== 'all'
  let q = c.supabase.from('invoices').select('id, invoice_no, invoice_date, total, payment_status, payment_method, patient_id, patients(name, phone)')
    .eq('dentist_id', c.dentist.id)
  if (unpaidOnly) q = q.in('payment_status', ['pending', 'overdue'])
  const { data, error } = await q.order('invoice_date', { ascending: false }).limit(100)
  if (error) return fail('Could not load bills. Please try again.', 500)
  const bills = (data || []).map(i => {
    const p = (Array.isArray(i.patients) ? i.patients[0] : i.patients) as { name?: string; phone?: string } | null
    return {
      id: i.id as string, no: (i.invoice_no as string) || '', date: i.invoice_date as string, total: Number(i.total || 0),
      status: (i.payment_status as string) || 'pending', method: (i.payment_method as string) || null,
      patientId: (i.patient_id as string) || null, patientName: p?.name || 'Patient', phone: p?.phone || null,
    }
  })
  return NextResponse.json({
    bills,
    unpaidTotal: bills.filter(b => b.status !== 'paid').reduce((s, b) => s + b.total, 0),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

// POST /api/app/bills { patientId, items: [{ name, amount }], discount?, method }
// A new bill, the same invoice row the dashboard's "Bill after visit" makes.
// method: cash | upi | card | bank | other, or 'later' (unpaid).
const METHODS = new Set(['cash', 'upi', 'card', 'bank', 'other'])

export async function POST(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['reception'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const b = await request.json().catch(() => null) as { patientId?: string; items?: Array<{ name?: string; amount?: number }>; discount?: number; method?: string } | null
  const patientId = String(b?.patientId || '')
  const { data: patient } = await c.supabase.from('patients').select('id').eq('id', patientId).eq('dentist_id', c.dentist.id).maybeSingle()
  if (!patient) return fail('Patient not found.', 404)
  const lines = (Array.isArray(b?.items) ? b!.items : []).slice(0, 30)
    .map(i => ({ name: String(i?.name || '').trim().slice(0, 120), amount: Math.round(Number(i?.amount) || 0) }))
  if (!lines.length) return fail('Add at least one item.', 400)
  if (lines.some(l => !l.name)) return fail('Type a name for each item.', 400)
  if (lines.some(l => !(l.amount > 0) || l.amount > 10_000_000)) return fail('Type an amount for each item.', 400)
  const method = String(b?.method || '')
  if (method !== 'later' && !METHODS.has(method)) return fail('Pick how the patient paid, or Pay later.', 400)

  const items = lines.map(l => ({ treatment_name: l.name, description: l.name, quantity: 1, unit_price: l.amount, amount: l.amount }))
  const subtotal = items.reduce((s, i) => s + i.amount, 0)
  const discount = Math.min(Math.max(Math.round(Number(b?.discount) || 0), 0), subtotal)
  const paid = method !== 'later'
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const { data, error } = await c.supabase.from('invoices').insert({
    invoice_no: `INV-${Date.now().toString().slice(-6)}`,
    dentist_id: c.dentist.id, patient_id: patientId, invoice_date: today,
    items, subtotal, discount, gst_amount: 0, total: subtotal - discount,
    notes: 'From visit (app)', payment_status: paid ? 'paid' : 'pending', payment_method: paid ? method : null,
  }).select('id, invoice_no, total, payment_status').single()
  if (error || !data) return fail('The bill was not saved. Please try again.', 500)
  return NextResponse.json({ ok: true, id: data.id, no: data.invoice_no, total: Number(data.total || 0), paid })
}
