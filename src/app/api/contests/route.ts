// GET /api/contests?type=&track=&city=&view=week  this month's (or this week's) leaderboard + my place
// DentistIn Contests (5 Dec 2026, src/lib/contests.ts). Public read: others
// see only name, city, entry and like count. Works with the website cookie
// session and the app's Bearer token (getViewerDentist).
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { getOrCreateInviteCode } from '@/lib/invites'
import { contestBoard, contestsEnabled, eligibilityOf, entryOpenness, MAX_ASKS, MAX_ENTRIES_PER_CONTEST, MIN_FOLLOWERS, MIN_TRACK_ENTRIES, MIN_WEEK_ENTRIES } from '@/lib/contests'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest) {
  if (!contestsEnabled()) return NextResponse.json({ enabled: false }, { headers: NO_STORE })
  const sp = request.nextUrl.searchParams
  const viewer = await getViewerDentist()
  const db = adminDb()
  const [board, eligibility, inviteCode] = await Promise.all([
    contestBoard({ type: sp.get('type'), track: sp.get('track'), city: sp.get('city'), view: sp.get('view'), viewerId: viewer?.id || null }, db),
    viewer ? eligibilityOf(viewer.id, db) : Promise.resolve(null),
    viewer ? getOrCreateInviteCode(viewer.id).catch(() => null) : Promise.resolve(null),
  ])
  // The app's "Invite A Colleague" band shares this personal link.
  const inviteLink = viewer ? (inviteCode ? `${NATIONAL_ORIGIN}/invite/${inviteCode}` : `${NATIONAL_ORIGIN}/join?ref=CONTEST-INVITE`) : null
  return NextResponse.json({
    enabled: board.ready, ...board, signedIn: !!viewer, eligibility, inviteLink,
    // Weekly challenge: after the 25th new entries count for their week only.
    entry: board.contest ? entryOpenness(board.contest) : null,
    rules: { minFollowers: eligibility?.minFollowers ?? MIN_FOLLOWERS, maxAsks: MAX_ASKS, minTrackEntries: MIN_TRACK_ENTRIES, maxEntries: MAX_ENTRIES_PER_CONTEST, minWeekEntries: MIN_WEEK_ENTRIES },
  }, { headers: NO_STORE })
}
