// GET /api/app/help  (React Native app, 7 Dec 2026): Help in a Crisis
// requests near me and my own, as on dentistinindia.in/help. Asking,
// offering, accepting and closing use the website's /api/help routes.
import { NextResponse } from 'next/server'
import { getViewerDentist, cityNameOf } from '@/lib/national'
import { HELP_KINDS, loadHelp } from '@/lib/help'

export const dynamic = 'force-dynamic'

export async function GET() {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  if (!viewer.is_active) return NextResponse.json({ error: 'Your profile is not active.' }, { status: 403 })
  const { requests, enabled } = await loadHelp({ id: viewer.id, city: viewer.city ?? null })
  return NextResponse.json({
    enabled, city: cityNameOf(viewer.city) || '', kinds: HELP_KINDS,
    mine: requests.filter(r => r.mine), others: requests.filter(r => !r.mine),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
