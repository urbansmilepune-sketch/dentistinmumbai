// POST /api/milestones/dates — the signed-in dentist saves their special
// dates: { birthday, birthdayShow, clinicOpenedOn, practiceStartedOn }.
// Any of them can be empty. Kept in dentist_special_dates, which only the
// server can read, so a birthday is never public.

import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { istDate, isValidDate } from '@/lib/milestones'

function clean(v: unknown, min: string, max: string): string | null | 'bad' {
  if (v === null || v === undefined || v === '') return null
  if (!isValidDate(v) || v < min || v > max) return 'bad'
  return v
}

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 })
  const json = await request.json().catch(() => null) as Record<string, unknown> | null
  const today = istDate()
  const birthday = clean(json?.birthday, '1930-01-01', today)
  const clinicOpenedOn = clean(json?.clinicOpenedOn, '1950-01-01', today)
  const practiceStartedOn = clean(json?.practiceStartedOn, '1950-01-01', today)
  if (birthday === 'bad') return NextResponse.json({ error: 'Please check your birthday.' }, { status: 400 })
  if (clinicOpenedOn === 'bad') return NextResponse.json({ error: 'Please check the clinic opening date.' }, { status: 400 })
  if (practiceStartedOn === 'bad') return NextResponse.json({ error: 'Please check the date you started practice.' }, { status: 400 })

  const { error } = await adminDb().from('dentist_special_dates').upsert({
    dentist_id: viewer.id, birthday, birthday_show: !!birthday && json?.birthdayShow === true,
    clinic_opened_on: clinicOpenedOn, practice_started_on: practiceStartedOn, updated_at: new Date().toISOString(),
  }, { onConflict: 'dentist_id' })
  if (error) {
    if (isMissingColumnError(error)) return NextResponse.json({ error: 'Milestones are switched on after a quick update. Please try again later.' }, { status: 503 })
    console.error('[milestones] dates', error)
    return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
