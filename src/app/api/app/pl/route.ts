// GET /api/app/pl?month=M&year=Y  (React Native app, Phase 3, Dec 2026)
// Profit and Loss for one month, the same as the website's Analytics >
// Profit & Loss tab: paid bills split into treatment and consultation,
// clinic expenses by category, staff salaries, net profit and margin.
// Owner only, read through RLS.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

const LINES: Array<[string, string]> = [
  ['rent_emi', 'Rent / EMI'], ['lab_work', 'Lab Work'], ['equipment', 'Equipment'],
  ['marketing', 'Marketing'], ['utilities', 'Utilities'], ['miscellaneous', 'Miscellaneous'],
]

export async function GET(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, [])) return fail('Only the clinic owner can open this.', 403)
  const month = parseInt(request.nextUrl.searchParams.get('month') || '', 10)
  const year = parseInt(request.nextUrl.searchParams.get('year') || '', 10)
  if (!(month >= 1 && month <= 12) || !(year >= 2000 && year <= 2100)) return fail('Pick a month.', 400)
  const start = `${year}-${String(month).padStart(2, '0')}-01`
  const end = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`
  const id = c.dentist.id

  const [inv, exp, sal] = await Promise.all([
    c.supabase.from('invoices').select('total, items, payment_status').eq('dentist_id', id)
      .gte('invoice_date', start).lt('invoice_date', end).limit(5000),
    c.supabase.from('clinic_expenses').select('category, amount').eq('dentist_id', id)
      .gte('expense_date', start).lt('expense_date', end).limit(5000),
    c.supabase.from('staff_salaries').select('net_payable').eq('dentist_id', id)
      .eq('month', month).eq('year', year).limit(500),
  ])
  if (inv.error || exp.error || sal.error) return fail('Could not load Profit and Loss. Please try again.', 500)

  let treatment = 0, consultation = 0
  for (const i of inv.data || []) {
    if (String(i.payment_status || '').toLowerCase() !== 'paid') continue
    const items = (Array.isArray(i.items) ? i.items : []) as Array<Record<string, unknown>>
    if (!items.length) { treatment += Number(i.total || 0); continue }
    for (const it of items) {
      const name = String(it?.treatment_name ?? it?.description ?? '').toLowerCase()
      const amt = Number(it?.amount ?? 0) || 0
      if (/consult/.test(name)) consultation += amt
      else treatment += amt
    }
  }
  const sums = new Map<string, number>()
  for (const e of exp.data || []) sums.set(e.category, (sums.get(e.category) || 0) + Number(e.amount || 0))
  const salaries = (sal.data || []).reduce((s, r) => s + Number(r.net_payable || 0), 0)
  const expenses = [
    { key: 'salaries', label: 'Staff Salaries', amount: salaries },
    ...LINES.map(([key, label]) => ({ key, label, amount: sums.get(key) || 0 })),
  ]
  const income = treatment + consultation
  const spent = expenses.reduce((s, e) => s + e.amount, 0)
  const net = income - spent
  return NextResponse.json({
    month, year,
    income: { treatment, consultation, total: income },
    expenses, spent, net,
    margin: income > 0 ? Math.round((net / income) * 1000) / 10 : 0,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
