// GET /api/app/bills?show=unpaid|all  (React Native app, Dec 2026)
// The clinic's bills with the patient's name, unpaid first. Read through RLS
// as the dentist, scoped to the dentist's id, like the dashboard's Billing.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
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
