// GET /api/app/grow  (React Native app, Dec 2026)
// Grow-your-practice links: the public profile link, the DentistIn badge
// image, and the Google booking link with this month's visits from Google
// (same numbers as the dashboard's Badge and Google booking pages).
// "Added to Google" is saved through the existing /api/dentist/google-booking.
import { NextRequest, NextResponse } from 'next/server'
import { appDentist, fail, serviceDb } from '@/lib/appApi'
import { cityOrigin, getCityBySlug } from '@/config/cities'
import { GBP_ADDED_EVENT, GOOGLE_VISIT_EVENT, googleBookingLink, googleStepsMessage } from '@/lib/googleBooking'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)
  const { data: d } = await db.from('dentists').select('slug, city, name, clinic_name, is_verified').eq('id', me.id).maybeSingle()
  if (!d?.slug) return fail('Finish your profile first, then your links are ready.', 400)
  const ms = new Date(); ms.setUTCDate(1); ms.setUTCHours(0, 0, 0, 0)
  const [added, visits] = await Promise.all([
    db.from('analytics_events').select('id', { count: 'exact', head: true }).eq('dentist_id', me.id).eq('event_type', GBP_ADDED_EVENT),
    db.from('analytics_events').select('id', { count: 'exact', head: true }).eq('dentist_id', me.id).eq('event_type', GOOGLE_VISIT_EVENT).gte('created_at', ms.toISOString()),
  ])
  const origin = cityOrigin(getCityBySlug(d.city))
  const link = googleBookingLink(d.slug, d.city)
  return NextResponse.json({
    profileUrl: `${origin}/dentist/${d.slug}`,
    badgeUrl: `${origin}/api/badge/${d.slug}`,
    verified: !!d.is_verified,
    google: { link, steps: googleStepsMessage(link, d.clinic_name || d.name || ''), added: (added.count ?? 0) > 0, monthVisits: visits.count ?? 0 },
  }, { headers: { 'Cache-Control': 'no-store' } })
}
