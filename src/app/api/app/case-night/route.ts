// GET /api/app/case-night  (React Native app, 7 Dec 2026): the next Case
// Night and past ones, as on dentistinindia.in/case-night. "Remind Me" uses
// /api/case-night/rsvp.
import { NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { loadNextNight, loadPastNights, nightState, nightWhen, type CaseNight } from '@/lib/caseNights'

export const dynamic = 'force-dynamic'

const view = (n: CaseNight) => ({ ...n, when: nightWhen(n.startsAt), state: nightState(n) })

export async function GET() {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const [{ enabled, night }, past] = await Promise.all([loadNextNight(viewer.id), loadPastNights(8)])
  return NextResponse.json({ enabled, night: night ? view(night) : null, past: past.map(view) }, { headers: { 'Cache-Control': 'no-store' } })
}
