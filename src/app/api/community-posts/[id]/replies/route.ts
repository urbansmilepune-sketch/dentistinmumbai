// POST /api/community-posts/<id>/replies  { body }  an opinion on a case, question or post
import { NextRequest, NextResponse } from 'next/server'
import { addReply } from '@/lib/communities'
import { fail, postCtx } from '@/lib/communityApi'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await postCtx((await params).id)
  if (ctx instanceof NextResponse) return ctx
  const b = await request.json().catch(() => null) as { body?: unknown } | null
  const res = await addReply(ctx.community, ctx.post, ctx.viewer.id, ctx.role, b?.body)
  if (!res.ok) return fail(res.error, res.status)
  return NextResponse.json({ success: true, id: res.id })
}
