// GET /api/contests?type=&track=&city=  this month's leaderboard + my place
// DentistIn Contests (5 Dec 2026, src/lib/contests.ts). Public read: others
// see only name, city, entry and like count. Works with the website cookie
// session and the app's Bearer token (getViewerDentist).
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { contestBoard, contestsEnabled, eligibilityOf, MAX_ASKS, MIN_FOLLOWERS, MIN_TRACK_ENTRIES } from '@/lib/contests'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest) {
  if (!contestsEnabled()) return NextResponse.json({ enabled: false }, { headers: NO_STORE })
  const sp = request.nextUrl.searchParams
  const viewer = await getViewerDentist()
  const db = adminDb()
  const [board, eligibility] = await Promise.all([
    contestBoard({ type: sp.get('type'), track: sp.get('track'), city: sp.get('city'), viewerId: viewer?.id || null }, db),
    viewer ? eligibilityOf(viewer.id, db) : Promise.resolve(null),
  ])
  return NextResponse.json({
    enabled: board.ready, ...board, signedIn: !!viewer, eligibility,
    rules: { minFollowers: MIN_FOLLOWERS, maxAsks: MAX_ASKS, minTrackEntries: MIN_TRACK_ENTRIES },
  }, { headers: NO_STORE })
}
