// GET /api/app/money?month=M&year=Y  (React Native app, Dec 2026)
// Money collected in a month (paid bills), for the app's Expenses screen to
// show income against spending. Expenses themselves come from the existing
// /api/dentist/expenses routes. Read through RLS as the dentist.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, [])) return fail('Only the clinic owner can open this.', 403)
  const month = parseInt(request.nextUrl.searchParams.get('month') || '', 10)
  const year = parseInt(request.nextUrl.searchParams.get('year') || '', 10)
  if (!(month >= 1 && month <= 12) || !(year >= 2000)) return fail('Pick a month.', 400)
  const start = `${year}-${String(month).padStart(2, '0')}-01`
  const end = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`
  const { data, error } = await c.supabase.from('invoices').select('total, payment_status')
    .eq('dentist_id', c.dentist.id).gte('invoice_date', start).lt('invoice_date', end).limit(5000)
  if (error) return fail('Could not load bills. Please try again.', 500)
  let collected = 0, unpaid = 0
  for (const i of data || []) {
    const t = Number(i.total || 0)
    if (i.payment_status === 'paid') collected += t
    else if (i.payment_status === 'pending' || i.payment_status === 'overdue') unpaid += t
  }
  return NextResponse.json({ collected, unpaid }, { headers: { 'Cache-Control': 'no-store' } })
}
