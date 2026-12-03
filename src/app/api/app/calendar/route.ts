// GET /api/app/calendar?start=YYYY-MM-DD  (React Native app, Dec 2026)
// Seven days of appointments from `start` (default: this week's Monday,
// India time), for the app's week view. Reads only the appointments table,
// like /api/app/clinic.
import { NextRequest, NextResponse } from 'next/server'
import { appDentist, fail, serviceDb } from '@/lib/appApi'
import { normaliseSlot } from '@/lib/clinicSlots'

export const dynamic = 'force-dynamic'

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export async function GET(request: NextRequest) {
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const asked = request.nextUrl.searchParams.get('start') || ''
  const monday = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7))
  const start = /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : monday
  const end = addDays(start, 6)
  const { data, error } = await db.from('appointments')
    .select('id, patient_id, patient_name, patient_phone, appt_date, time_slot, status, notes, treatments(name)')
    .eq('dentist_id', me.id).gte('appt_date', start).lte('appt_date', end).neq('status', 'cancelled').limit(1000)
  if (error) return fail('Could not load the calendar. Please try again.', 500)
  const rows = (data || []).map(a => {
    const t = (Array.isArray(a.treatments) ? a.treatments[0] : a.treatments) as { name?: string } | null
    return {
      id: a.id as string, patientId: (a.patient_id as string) || null, patientName: (a.patient_name as string) || 'Patient',
      phone: (a.patient_phone as string) || null, date: a.appt_date as string, time: (a.time_slot as string) || null,
      status: a.status as string, treatment: t?.name || null, notes: (a.notes as string) || null,
    }
  }).sort((a, b) => a.date.localeCompare(b.date) || normaliseSlot(a.time).localeCompare(normaliseSlot(b.time)))
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i)).map(date => ({ date, appointments: rows.filter(r => r.date === date) }))
  return NextResponse.json({ today, start, days }, { headers: { 'Cache-Control': 'no-store' } })
}
