// Shared request helpers for the community API routes (6 Dec 2026).
import { NextResponse } from 'next/server'
import { adminDb, getViewerDentist, type ViewerDentist } from '@/lib/national'
import { communitiesEnabled, loadCommunity, loadPost, roleIn, type CommunityRow, type Role } from '@/lib/communities'

export const NO_STORE = { 'Cache-Control': 'no-store' }

export function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE })
}

export type Ctx = { viewer: ViewerDentist; community: CommunityRow; role: Role | null }

/** Signed-in dentist + the community (by id or slug) + their role in it. */
export async function communityCtx(idOrSlug: string): Promise<Ctx | NextResponse> {
  if (!communitiesEnabled()) return fail('Communities open soon.', 503)
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return fail('Please sign in again.', 401)
  const community = await loadCommunity(idOrSlug)
  if (!community || community.status !== 'live') return fail('Community not found.', 404)
  const role = await roleIn(community.id, viewer.id)
  return { viewer, community, role }
}

/** Same, starting from a post id. The post must belong to a live community. */
export async function postCtx(postId: string): Promise<(Ctx & { post: any }) | NextResponse> { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!communitiesEnabled()) return fail('Communities open soon.', 503)
  const post = await loadPost(postId)
  if (!post || post.status === 'removed') return fail('Post not found.', 404)
  const ctx = await communityCtx(post.community_id)
  if (ctx instanceof NextResponse) return ctx
  return { ...ctx, post }
}

export { adminDb }
