// POST /api/communities/<id>/join  { code? }  join (Open, or with the invite link) or ask to join
import { NextRequest, NextResponse } from 'next/server'
import { joinCommunity } from '@/lib/communities'
import { communityCtx, fail } from '@/lib/communityApi'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await communityCtx((await params).id)
  if (ctx instanceof NextResponse) return ctx
  const body = await request.json().catch(() => null) as { code?: unknown } | null
  const code = typeof body?.code === 'string' ? body.code.trim().toUpperCase().slice(0, 16) : null
  const res = await joinCommunity(ctx.community, ctx.viewer.id, code)
  if (!res.ok) return fail(res.error, res.status)
  return NextResponse.json({ success: true, state: res.state, slug: ctx.community.slug })
}
