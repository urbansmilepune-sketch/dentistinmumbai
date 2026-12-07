// POST /api/community-posts/<id>/helpful  { replyId, helpful }  the post's author marks a reply helpful
import { NextRequest, NextResponse } from 'next/server'
import { isUuid, setHelpful } from '@/lib/communities'
import { fail, postCtx } from '@/lib/communityApi'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await postCtx((await params).id)
  if (ctx instanceof NextResponse) return ctx
  const b = await request.json().catch(() => null) as { replyId?: unknown; helpful?: unknown } | null
  if (!isUuid(b?.replyId)) return fail('Reply not found.', 400)
  const res = await setHelpful(ctx.post, b!.replyId as string, ctx.viewer.id, b?.helpful !== false)
  if (!res.ok) return fail(res.error || 'Not allowed.', 403)
  return NextResponse.json({ success: true })
}
