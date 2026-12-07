// GET /api/app/community-posts/<id>  (React Native app, 7 Dec 2026): one
// community post with its replies, for members. Replying, voting, marking
// helpful and reporting use the website's /api/community-posts/* routes.
import { NextResponse } from 'next/server'
import { isManager, isMember, postWithReplies } from '@/lib/communities'
import { NO_STORE, postCtx } from '@/lib/communityApi'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await postCtx(id)
  if (ctx instanceof NextResponse) return ctx
  if (!isMember(ctx.role)) return NextResponse.json({ error: 'Join the community to see this post.' }, { status: 403 })
  const { post, replies } = await postWithReplies(ctx.post, ctx.viewer.id, ctx.role)
  return NextResponse.json({
    community: { id: ctx.community.id, slug: ctx.community.slug, name: ctx.community.name },
    role: ctx.role, manager: isManager(ctx.role), post, replies,
  }, { headers: NO_STORE })
}
