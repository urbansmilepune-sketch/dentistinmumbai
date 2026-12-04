// GET /api/app/event-options  (React Native app, Phase 4, Dec 2026)
// Choices for the app's "List Your Event or Course" form: cities, topics and
// the dentist's email to prefill. The form posts to the website's own
// /api/events (free listing; Featured stays on the website).
import { NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { CITY_CONFIGS } from '@/config/cities'
import { SPECIALTIES } from '@/lib/dentalSpecialties'

export const dynamic = 'force-dynamic'

export async function GET() {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const cities = Object.values(CITY_CONFIGS)
    .filter(c => !c.catchAll)
    .map(c => ({ slug: c.citySlug as string, name: c.cityName }))
    .sort((a, b) => a.name.localeCompare(b.name))
  return NextResponse.json({
    email: viewer.email, city: viewer.city,
    cities, topics: SPECIALTIES.map(s => ({ slug: s.slug, label: s.label })),
  })
}
