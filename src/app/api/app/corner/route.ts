// GET /api/app/corner?t=<topic>&q=<search>  (React Native app): Ask
// Anonymously (12 Dec 2026, was the Difficult Patient Corner), as on
// dentistinindia.in/corner. Asking, answering, editing, helpful, reporting
// and deleting use the website's /api/corner routes.
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { loadCorner, cornerAccess, TOPICS, STUDENT_FILTER, REPORT_REASONS } from '@/lib/corner'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  if (!viewer.is_active) return NextResponse.json({ error: 'Your profile is not active.' }, { status: 403 })
  const sp = request.nextUrl.searchParams
  const [{ posts, mine, enabled, ready }, access] = await Promise.all([
    loadCorner(viewer.id, { topic: sp.get('t'), q: sp.get('q') }),
    cornerAccess(viewer.id),
  ])
  return NextResponse.json({
    enabled, ready, posts, mine, access, student: viewer.student,
    topics: TOPICS, studentFilter: STUDENT_FILTER, reportReasons: REPORT_REASONS,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
