// GET /api/app/year?y=  (React Native app, 7 Dec 2026): my Year in Review,
// as on dentistinindia.in/year/<slug>, with the share link.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { loadYearReview, parseYear, yearStats } from '@/lib/yearReview'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { appCaseId } from '@/lib/appLinks'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const year = parseYear(request.nextUrl.searchParams.get('y'))
  const { data: d } = await adminDb().from('dentists').select('id, created_at, network_claimed_at').eq('id', viewer.id).maybeSingle()
  const review = await loadYearReview(d || { id: viewer.id }, year)
  const stats = yearStats(review)
  const link = `${NATIONAL_ORIGIN}/year/${encodeURIComponent(viewer.slug)}?y=${year}`
  const line = stats.slice(0, 2).map(s => `${s.n} ${s.label}`).join(', ')
  return NextResponse.json({
    review: { ...review, topCase: review.topCase ? { ...review.topCase, caseId: appCaseId(review.topCase.href) } : null },
    stats, link,
    shareText: `My ${year} on DentistIn${line ? `: ${line}` : ''}. ${link}`,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
