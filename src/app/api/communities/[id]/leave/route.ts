// POST /api/communities/<id>/leave  leave (or cancel a join request)
import { NextResponse } from 'next/server'
import { leaveCommunity } from '@/lib/communities'
import { communityCtx, fail } from '@/lib/communityApi'

export const dynamic = 'force-dynamic'

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await communityCtx((await params).id)
  if (ctx instanceof NextResponse) return ctx
  const res = await leaveCommunity(ctx.community, ctx.viewer.id)
  if (!res.ok) return fail(res.error || 'Could not leave.', 400)
  return NextResponse.json({ success: true })
}
