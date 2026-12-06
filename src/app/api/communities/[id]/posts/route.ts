// POST /api/communities/<id>/posts  { kind, title, body, photos, poll, tags, consent, eventAt, eventPlace }
import { NextRequest, NextResponse } from 'next/server'
import { createPost, readPostInput } from '@/lib/communities'
import { communityCtx, fail } from '@/lib/communityApi'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await communityCtx((await params).id)
  if (ctx instanceof NextResponse) return ctx
  const input = readPostInput(await request.json().catch(() => null))
  if (!input.ok) return fail(input.error, 400)
  const res = await createPost(ctx.community, ctx.viewer.id, ctx.role, input.value)
  if (!res.ok) return fail(res.error, res.status)
  return NextResponse.json({ success: true, id: res.id })
}
