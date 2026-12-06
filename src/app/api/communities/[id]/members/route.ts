// POST /api/communities/<id>/members  { dentistId, action }
// action: approve | decline | remove (admin, moderators) or make_moderator | make_member | make_admin (admin)
import { NextRequest, NextResponse } from 'next/server'
import { isUuid, memberAction, type MemberActionKind } from '@/lib/communities'
import { communityCtx, fail } from '@/lib/communityApi'

export const dynamic = 'force-dynamic'
const ACTIONS: MemberActionKind[] = ['approve', 'decline', 'make_moderator', 'make_member', 'make_admin', 'remove']

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await communityCtx((await params).id)
  if (ctx instanceof NextResponse) return ctx
  const body = await request.json().catch(() => null) as { dentistId?: unknown; action?: unknown } | null
  const action = ACTIONS.find(a => a === body?.action)
  if (!isUuid(body?.dentistId) || !action) return fail('Pick a member and an action.', 400)
  const res = await memberAction(ctx.community, body!.dentistId as string, action, ctx.viewer.id, ctx.role)
  if (!res.ok) return fail(res.error || 'Not allowed.', 403)
  return NextResponse.json({ success: true })
}
