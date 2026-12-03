// GET /api/app/clinic?date=YYYY-MM-DD  (React Native app, Dec 2026)
// The Clinic tab: one day's appointments (default today, India time) and the
// booking requests still waiting (status 'pending', today or later).
// Reads only the appointments table (name, phone and time the patient gave
// when booking). Status changes go through the existing
// PATCH /api/dentist/appointments/[id], so patient emails and WhatsApp
// messages fire exactly as on the website.

import { NextRequest, NextResponse } from 'next/server'
import { appDentist, fail, serviceDb } from '@/lib/appApi'
import { normaliseSlot, slotsForDate, type WorkingHours } from '@/lib/clinicSlots'

export const dynamic = 'force-dynamic'

const IST = 'Asia/Kolkata'

type Row = {
  id: string; patient_id: string | null; patient_name: string | null; patient_phone: string | null; appt_date: string; time_slot: string | null
  status: string; notes: string | null; reference_no: string | null
  treatments: { name: string | null } | { name: string | null }[] | null
}

function shape(a: Row) {
  const t = Array.isArray(a.treatments) ? a.treatments[0] : a.treatments
  return {
    id: a.id,
    patientId: a.patient_id || null,
    patientName: a.patient_name || 'Patient',
    phone: a.patient_phone || null,
    date: a.appt_date,
    time: a.time_slot,
    treatment: t?.name ?? null,
    status: a.status,
    notes: a.notes,
    ref: a.reference_no,
  }
}

export async function GET(request: NextRequest) {
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const asked = request.nextUrl.searchParams.get('date') || ''
  const date = /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : today
  const cols = 'id, patient_id, patient_name, patient_phone, appt_date, time_slot, status, notes, reference_no, treatments(name)'

  const [dayRes, reqRes, hoursRes] = await Promise.all([
    db.from('appointments').select(cols).eq('dentist_id', me.id).eq('appt_date', date)
      .order('time_slot', { ascending: true }).limit(200),
    db.from('appointments').select(cols).eq('dentist_id', me.id).eq('status', 'pending').gte('appt_date', today)
      .order('appt_date', { ascending: true }).order('time_slot', { ascending: true }).limit(50),
    db.from('dentists').select('working_hours').eq('id', me.id).maybeSingle(),
  ])
  if (dayRes.error) return fail('Could not load appointments. Please try again.', 500)

  // Stored times mix "14:00" and "2:00 PM", so sort them as 24-hour times.
  const byTime = (a: Row, b: Row) => a.appt_date.localeCompare(b.appt_date) || normaliseSlot(a.time_slot).localeCompare(normaliseSlot(b.time_slot))
  const day = ((dayRes.data || []) as unknown as Row[]).sort(byTime).map(shape)
  // Free times for "Move to another time": the clinic's hours for the day
  // (same rule as the booking page), minus times already taken.
  const hours = (hoursRes.data as { working_hours?: WorkingHours } | null)?.working_hours ?? null
  const taken = new Set(day.filter(a => a.status !== 'cancelled').map(a => normaliseSlot(a.time)))
  const open = slotsForDate(hours, date)
  return NextResponse.json({
    date,
    today,
    closed: open === null,
    slots: (open || []).map(t => ({ time: t, taken: taken.has(t) })),
    appointments: day,
    requests: ((reqRes.data || []) as unknown as Row[]).sort(byTime).map(shape),
    counts: {
      total: day.filter(a => a.status !== 'cancelled').length,
      done: day.filter(a => a.status === 'completed').length,
      waiting: day.filter(a => a.status === 'pending' || a.status === 'confirmed').length,
    },
  }, { headers: { 'Cache-Control': 'no-store' } })
}
