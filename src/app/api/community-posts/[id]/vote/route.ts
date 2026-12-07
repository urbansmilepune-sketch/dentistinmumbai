// POST /api/community-posts/<id>/vote  { option }  one vote per member (can change it)
import { NextRequest, NextResponse } from 'next/server'
import { vote } from '@/lib/communities'
import { fail, postCtx } from '@/lib/communityApi'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await postCtx((await params).id)
  if (ctx instanceof NextResponse) return ctx
  const b = await request.json().catch(() => null) as { option?: unknown } | null
  const res = await vote(ctx.post, ctx.viewer.id, ctx.role, Number(b?.option))
  if (!res.ok) return fail(res.error || 'Could not vote.', 400)
  return NextResponse.json({ success: true })
}
