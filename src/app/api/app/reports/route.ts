// GET /api/app/reports?range=today|week|month|last_month  (React Native app, Phase 3, Dec 2026)
// Money and visits for a period, the same numbers as the website's
// Analytics > Revenue & Reports tab: billed, collected, unpaid, by payment
// method, by day, top treatments by revenue, appointment outcomes, new vs
// returning, busiest day and hour. Owner only, read through RLS.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'
import { RANGES, daysBetween, methodLabel, rangeBounds, type RangeKey } from '@/lib/appReports'

export const dynamic = 'force-dynamic'

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function hourLabel(h: number): string {
  const s = h < 12 ? 'AM' : 'PM'
  return `${h % 12 || 12} ${s}`
}

export async function GET(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, [])) return fail('Only the clinic owner can open this.', 403)
  const raw = request.nextUrl.searchParams.get('range') || 'month'
  const range = (RANGES as string[]).includes(raw) ? raw as RangeKey : 'month'
  const { from, to } = rangeBounds(range)

  const [invRes, apRes, ptRes] = await Promise.all([
    c.supabase.from('invoices').select('invoice_date, total, payment_status, payment_method, items, patient_id')
      .eq('dentist_id', c.dentist.id).gte('invoice_date', from).lte('invoice_date', to).limit(5000),
    c.supabase.from('appointments').select('appt_date, time_slot, status, patient_id, patient_phone')
      .eq('dentist_id', c.dentist.id).gte('appt_date', from).lte('appt_date', to).limit(5000),
    c.supabase.from('patients').select('id', { count: 'exact', head: true })
      .eq('dentist_id', c.dentist.id).gte('created_at', `${from}T00:00:00+05:30`).lte('created_at', `${to}T23:59:59+05:30`),
  ])
  if (invRes.error || apRes.error) return fail('Could not load reports. Please try again.', 500)
  const invoices = invRes.data || []
  const appts = apRes.data || []

  // Money
  let billed = 0, collected = 0, unpaid = 0
  const methods = new Map<string, number>()
  const byDay = new Map<string, number>()
  const byTreatment = new Map<string, number>()
  const paidPatients = new Set<string>()
  for (const i of invoices) {
    const t = Number(i.total || 0)
    if (i.payment_status === 'cancelled') continue
    billed += t
    if (i.payment_status === 'paid') {
      collected += t
      const m = methodLabel(i.payment_method)
      methods.set(m, (methods.get(m) || 0) + t)
      byDay.set(i.invoice_date, (byDay.get(i.invoice_date) || 0) + t)
      if (i.patient_id) paidPatients.add(i.patient_id)
      for (const it of (Array.isArray(i.items) ? i.items : []) as Array<Record<string, unknown>>) {
        const name = String(it?.treatment_name || it?.description || 'Other').trim() || 'Other'
        const amt = Number(it?.amount ?? Number(it?.quantity || 1) * Number(it?.unit_price || 0)) || 0
        byTreatment.set(name, (byTreatment.get(name) || 0) + amt)
      }
    } else if (i.payment_status === 'pending' || i.payment_status === 'overdue') unpaid += t
  }

  // Visits
  const counts: Record<string, number> = { pending: 0, confirmed: 0, completed: 0, cancelled: 0, no_show: 0 }
  const dow = DOW.map(() => 0)
  const hours = new Map<number, number>()
  const seen = new Set<string>()
  let firstTime = 0, returning = 0
  for (const a of [...appts].sort((x, y) => String(x.appt_date).localeCompare(String(y.appt_date)))) {
    if (counts[a.status] != null) counts[a.status]++
    const key = a.patient_id || a.patient_phone || ''
    if (key) { if (seen.has(key)) returning++; else { seen.add(key); firstTime++ } }
    if (a.status === 'cancelled' || a.status === 'no_show') continue
    const [y, m, d] = String(a.appt_date).split('-').map(Number)
    dow[new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay()]++
    const h = parseInt(String(a.time_slot || '').split(':')[0], 10)
    if (h >= 0 && h < 24) hours.set(h, (hours.get(h) || 0) + 1)
  }
  const busiestDow = Math.max(...dow) > 0 ? DOW[dow.indexOf(Math.max(...dow))] : null
  const peak = [...hours.entries()].sort((a, b) => b[1] - a[1])[0]

  return NextResponse.json({
    range, from, to,
    money: {
      billed, collected, unpaid,
      collectedPct: billed > 0 ? Math.round((collected / billed) * 100) : 0,
      perPatient: paidPatients.size ? Math.round(collected / paidPatients.size) : 0,
      methods: [...methods.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount),
    },
    days: daysBetween(from, to).map(date => ({ date, amount: byDay.get(date) || 0 })),
    treatments: [...byTreatment.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount).slice(0, 6),
    visits: {
      total: appts.length, ...counts,
      firstTime, returning,
      newPatients: ptRes.count || 0,
      busiestDay: busiestDow,
      peakHour: peak ? hourLabel(peak[0]) : null,
    },
  }, { headers: { 'Cache-Control': 'no-store' } })
}
