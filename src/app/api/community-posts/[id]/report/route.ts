// POST /api/community-posts/<id>/report  { reason, replyId? }  3 reports hide it until the admin decides
import { NextRequest, NextResponse } from 'next/server'
import { isUuid, report } from '@/lib/communities'
import { fail, postCtx } from '@/lib/communityApi'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await postCtx((await params).id)
  if (ctx instanceof NextResponse) return ctx
  const b = await request.json().catch(() => null) as { reason?: unknown; replyId?: unknown } | null
  const replyId = isUuid(b?.replyId) ? b!.replyId as string : null
  const res = await report(ctx.community, { postId: ctx.post.id, replyId }, ctx.viewer.id, ctx.role, b?.reason)
  if (!res.ok) return fail(res.error || 'Could not report.', 400)
  return NextResponse.json({ success: true })
}
