// GET /api/app/clinic?date=YYYY-MM-DD  (React Native app, Dec 2026)
// The Clinic tab: one day's appointments (default today, India time) and the
// booking requests still waiting (status 'pending', today or later).
// Reads only the appointments table (name, phone and time the patient gave
// when booking). Status changes go through the existing
// PATCH /api/dentist/appointments/[id], so patient emails and WhatsApp
// messages fire exactly as on the website.
//
// Clinic tab v2 (3 Dec 2026): each patient card also carries what the
// dentist needs at a glance (plan sitting, money due, lab work), read through
// the dentist's own RLS sign-in, and whether the patient has arrived
// (appointments.arrived_at, from SQL clinic-tab/1-run-in-supabase.sql; the
// tab still works before that SQL is run).

import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, appMember, fail, serviceDb } from '@/lib/appApi'
import { normaliseSlot, slotsForDate, type WorkingHours } from '@/lib/clinicSlots'
import { setupPct, type SetupFields } from '@/lib/setupSteps'

export const dynamic = 'force-dynamic'

const IST = 'Asia/Kolkata'

type Row = {
  id: string; patient_id: string | null; patient_name: string | null; patient_phone: string | null; appt_date: string; time_slot: string | null
  status: string; notes: string | null; reference_no: string | null; arrived_at?: string | null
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
    arrived: !!a.arrived_at,
  }
}

type Extra = { plan: { title: string; sitting: number; of: number } | null; due: number; lab: 'ready' | 'at_lab' | null }

/** Plan sitting, money due and lab work for the day's patients. Best-effort:
 *  any failure just leaves the cards without these lines. */
async function extras(patientIds: string[]): Promise<Record<string, Extra>> {
  const out: Record<string, Extra> = {}
  if (!patientIds.length) return out
  const c = await appClinicClient()
  if (!c) return out
  const ids = patientIds.slice(0, 100)
  for (const id of ids) out[id] = { plan: null, due: 0, lab: null }
  const [plans, bills, lab] = await Promise.all([
    c.supabase.from('treatment_plans').select('patient_id, title, status, created_at, treatment_plan_steps(status)')
      .eq('dentist_id', c.dentist.id).in('patient_id', ids).in('status', ['accepted', 'in_progress'])
      .order('created_at', { ascending: false }),
    c.supabase.from('invoices').select('patient_id, total, payment_status')
      .eq('dentist_id', c.dentist.id).in('patient_id', ids).in('payment_status', ['pending', 'overdue']),
    c.supabase.from('lab_work').select('patient_id, status')
      .eq('dentist_id', c.dentist.id).in('patient_id', ids).in('status', ['sent', 'in_progress', 'ready']),
  ])
  for (const p of (plans.data || []) as Array<{ patient_id: string; title: string | null; treatment_plan_steps: Array<{ status: string | null }> | null }>) {
    const e = out[p.patient_id]
    if (!e || e.plan) continue
    const steps = p.treatment_plan_steps || []
    const done = steps.filter(x => x.status === 'completed' || x.status === 'skipped').length
    if (steps.length && done < steps.length) e.plan = { title: p.title || 'Treatment', sitting: done + 1, of: steps.length }
  }
  for (const b of (bills.data || []) as Array<{ patient_id: string; total: number | null }>) {
    if (out[b.patient_id]) out[b.patient_id].due += Number(b.total || 0)
  }
  for (const l of (lab.data || []) as Array<{ patient_id: string; status: string }>) {
    const e = out[l.patient_id]
    if (e && e.lab !== 'ready') e.lab = l.status === 'ready' ? 'ready' : 'at_lab'
  }
  return out
}

async function waitingToday(today: string): Promise<Array<{ id: string; patientId: string; name: string; at: string }>> {
  const c = await appClinicClient()
  if (!c) return []
  const { data, error } = await c.supabase.from('patient_intakes').select('id, patient_id, created_at, patients(name)')
    .eq('dentist_id', c.dentist.id).eq('status', 'waiting').gte('created_at', new Date(`${today}T00:00:00+05:30`).toISOString())
    .order('created_at', { ascending: true }).limit(20)
  if (error) return []
  return ((data || []) as Array<{ id: string; patient_id: string; created_at: string; patients: { name?: string | null } | Array<{ name?: string | null }> | null }>).map(r => {
    const p = Array.isArray(r.patients) ? r.patients[0] : r.patients
    return { id: r.id, patientId: r.patient_id, name: p?.name || 'Patient', at: r.created_at }
  })
}

export async function GET(request: NextRequest) {
  const db = serviceDb()
  const me = await appMember(request, db)
  if (!me) return fail('Please sign in again.', 401)

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const asked = request.nextUrl.searchParams.get('date') || ''
  const date = /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : today
  const cols = 'id, patient_id, patient_name, patient_phone, appt_date, time_slot, status, notes, reference_no, treatments(name)'
  const dayQuery = (c: string) => db.from('appointments').select(c).eq('dentist_id', me.id).eq('appt_date', date)
    .order('time_slot', { ascending: true }).limit(200)

  const [dayFirst, reqRes, hoursRes] = await Promise.all([
    dayQuery(`${cols}, arrived_at`),
    db.from('appointments').select(cols).eq('dentist_id', me.id).eq('status', 'pending').gte('appt_date', today)
      .order('appt_date', { ascending: true }).order('time_slot', { ascending: true }).limit(50),
    db.from('dentists').select('working_hours, profile_photo, mci_number, maps_embed, consultation_fee, bio, account_type').eq('id', me.id).maybeSingle(),
  ])
  // Before the clinic-tab SQL is run there is no arrived_at column.
  const dayRes = dayFirst.error ? await dayQuery(cols) : dayFirst
  if (dayRes.error) return fail('Could not load appointments. Please try again.', 500)

  // Stored times mix "14:00" and "2:00 PM", so sort them as 24-hour times.
  const byTime = (a: Row, b: Row) => a.appt_date.localeCompare(b.appt_date) || normaliseSlot(a.time_slot).localeCompare(normaliseSlot(b.time_slot))
  const shaped = ((dayRes.data || []) as unknown as Row[]).sort(byTime).map(shape)
  const more = await extras([...new Set(shaped.map(a => a.patientId).filter((x): x is string => !!x))]).catch(() => ({} as Record<string, Extra>))
  const day = shaped.map(a => ({ ...a, ...(a.patientId && more[a.patientId] ? more[a.patientId] : { plan: null, due: 0, lab: null }) }))
  // Free times for "Move to another time": the clinic's hours for the day
  // (same rule as the booking page), minus times already taken.
  const hours = (hoursRes.data as { working_hours?: WorkingHours } | null)?.working_hours ?? null
  const taken = new Set(day.filter(a => a.status !== 'cancelled').map(a => normaliseSlot(a.time)))
  const open = slotsForDate(hours, date)
  // Finish Your Profile card (4 Dec 2026): the same score as the website.
  const prof = hoursRes.data as (SetupFields & { account_type?: string }) | null
  const setupScore = prof && prof.account_type !== 'student' && prof.account_type !== 'no_clinic' ? setupPct(prof) : null
  // Checked in on the tablet today and not seen yet (Phase 2, Dec 2026).
  // Best-effort: any failure just hides the card.
  const waiting = date === today ? await waitingToday(today).catch(() => []) : []
  return NextResponse.json({
    setupPct: setupScore,
    waiting,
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
      arrived: day.filter(a => a.arrived && a.status === 'confirmed').length,
    },
  }, { headers: { 'Cache-Control': 'no-store' } })
}
