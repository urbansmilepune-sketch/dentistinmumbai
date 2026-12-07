// PATCH /api/communities/<id>  edit name, about, rules, kind, privacy (admin only)
import { NextRequest, NextResponse } from 'next/server'
import { readCommunityInput, updateCommunity } from '@/lib/communities'
import { communityCtx, fail } from '@/lib/communityApi'

export const dynamic = 'force-dynamic'

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await communityCtx((await params).id)
  if (ctx instanceof NextResponse) return ctx
  if (ctx.role !== 'admin') return fail('Only the admin can edit the community.', 403)
  const input = readCommunityInput(await request.json().catch(() => null))
  if (!input.ok) return fail(input.error, 400)
  if (!(await updateCommunity(ctx.community, input.value))) return fail('Could not save. Please try again.', 500)
  return NextResponse.json({ success: true })
}
