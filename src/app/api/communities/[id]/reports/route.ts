// POST /api/communities/<id>/reports  { kind: 'post'|'reply', targetId, decision: 'remove'|'keep'|'remove_member' }
import { NextRequest, NextResponse } from 'next/server'
import { isUuid, resolveReport } from '@/lib/communities'
import { communityCtx, fail } from '@/lib/communityApi'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await communityCtx((await params).id)
  if (ctx instanceof NextResponse) return ctx
  const b = await request.json().catch(() => null) as { kind?: unknown; targetId?: unknown; decision?: unknown } | null
  const kind = b?.kind === 'reply' ? 'reply' : b?.kind === 'post' ? 'post' : null
  const decision = b?.decision === 'remove' || b?.decision === 'keep' || b?.decision === 'remove_member' ? b.decision : null
  if (!kind || !decision || !isUuid(b?.targetId)) return fail('Pick what to do.', 400)
  const res = await resolveReport(ctx.community, { kind, targetId: b!.targetId as string }, decision, ctx.viewer.id, ctx.role)
  if (!res.ok) return fail(res.error || 'Not allowed.', 403)
  return NextResponse.json({ success: true })
}
