// POST /api/app/clinic/arrived { id, arrived }  (React Native app, 3 Dec 2026)
// Marks a booked patient as arrived (waiting in the clinic) or not, for the
// green "Arrived" card on the Clinic tab. Written through the dentist's own
// RLS sign-in. Needs appointments.arrived_at (SQL clinic-tab/1-run-in-supabase.sql).
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail } from '@/lib/appApi'

export async function POST(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  const b = await request.json().catch(() => null) as { id?: unknown; arrived?: unknown } | null
  const id = typeof b?.id === 'string' ? b.id : ''
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail('Missing appointment.', 400)
  const { data, error } = await c.supabase.from('appointments')
    .update({ arrived_at: b?.arrived === false ? null : new Date().toISOString() })
    .eq('id', id).eq('dentist_id', c.dentist.id).select('id').maybeSingle()
  if (error) {
    if (/arrived_at/.test(error.message)) return fail('Arrived needs a one-time update on the server first. Please ask the clinic owner.', 503)
    return fail('Could not update. Please try again.', 500)
  }
  if (!data) return fail('Appointment not found.', 404)
  return NextResponse.json({ ok: true })
}
