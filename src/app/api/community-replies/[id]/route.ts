// DELETE /api/community-replies/<id>  the reply's author, or the admin/moderators
import { NextResponse } from 'next/server'
import { deleteReply, isUuid } from '@/lib/communities'
import { adminDb, communityCtx, fail } from '@/lib/communityApi'

export const dynamic = 'force-dynamic'

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) return fail('Reply not found.', 404)
  const { data } = await adminDb().from('community_replies').select('community_id').eq('id', id).maybeSingle()
  if (!data) return fail('Reply not found.', 404)
  const ctx = await communityCtx((data as { community_id: string }).community_id)
  if (ctx instanceof NextResponse) return ctx
  const res = await deleteReply(ctx.community, id, ctx.viewer.id, ctx.role)
  if (!res.ok) return fail(res.error || 'Not allowed.', 403)
  return NextResponse.json({ success: true })
}
