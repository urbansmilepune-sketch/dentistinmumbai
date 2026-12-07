// GET  /api/communities?q=   my communities + suggestions (signed-in dentist)
// POST /api/communities      start a community (verified dentists, up to 2)
// Dentist communities (6 Dec 2026, src/lib/communities.ts).
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { canStart, communitiesEnabled, createCommunity, myCommunities, readCommunityInput, suggestedCommunities } from '@/lib/communities'
import { fail, NO_STORE } from '@/lib/communityApi'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  if (!communitiesEnabled()) return NextResponse.json({ enabled: false, mine: [], suggested: [] }, { headers: NO_STORE })
  const viewer = await getViewerDentist()
  const q = request.nextUrl.searchParams.get('q')
  const [mine, suggested, start] = await Promise.all([
    viewer ? myCommunities(viewer.id) : Promise.resolve([]),
    suggestedCommunities(viewer ? { id: viewer.id, city: viewer.city } : null, q),
    viewer ? canStart(viewer.id) : Promise.resolve({ ok: false, reason: 'Sign in to start a community.' }),
  ])
  return NextResponse.json({ enabled: true, signedIn: !!viewer, mine, suggested, canStart: start.ok, startReason: start.reason }, { headers: NO_STORE })
}

export async function POST(request: NextRequest) {
  if (!communitiesEnabled()) return fail('Communities open soon.', 503)
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return fail('Please sign in again.', 401)
  const input = readCommunityInput(await request.json().catch(() => null))
  if (!input.ok) return fail(input.error, 400)
  const res = await createCommunity(viewer.id, input.value)
  if (!res.ok) return fail(res.error, res.status)
  return NextResponse.json({ success: true, slug: res.community.slug, id: res.community.id })
}
