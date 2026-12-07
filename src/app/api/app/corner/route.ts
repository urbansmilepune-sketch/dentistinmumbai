// GET /api/app/corner  (React Native app, 7 Dec 2026): Difficult Patient
// Corner posts and replies, as on dentistinindia.in/corner. Posting,
// replying, reporting and deleting use the website's /api/corner routes.
import { NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { loadCorner } from '@/lib/corner'

export const dynamic = 'force-dynamic'

export async function GET() {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  if (!viewer.is_active) return NextResponse.json({ error: 'Your profile is not active.' }, { status: 403 })
  const { posts, enabled } = await loadCorner(viewer.id)
  return NextResponse.json({ enabled, posts }, { headers: { 'Cache-Control': 'no-store' } })
}
