// PATCH /api/community-posts/<id>  { action: solve | unsolve | pin | unpin | delete | restore }
import { NextRequest, NextResponse } from 'next/server'
import { updatePost } from '@/lib/communities'
import { fail, postCtx } from '@/lib/communityApi'

export const dynamic = 'force-dynamic'

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await postCtx((await params).id)
  if (ctx instanceof NextResponse) return ctx
  const b = await request.json().catch(() => null) as { action?: unknown } | null
  const res = await updatePost(ctx.community, ctx.post, ctx.viewer.id, ctx.role, String(b?.action || ''))
  if (!res.ok) return fail(res.error || 'Not allowed.', 403)
  return NextResponse.json({ success: true })
}
