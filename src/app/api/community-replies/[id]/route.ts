// PATCH  /api/community-replies/<id> { body }  the reply's author edits it (7 Dec 2026)
// DELETE /api/community-replies/<id>  the reply's author, or the admin/moderators
import { NextRequest, NextResponse } from 'next/server'
import { deleteReply, hasPhoneNumber, isUuid } from '@/lib/communities'
import { adminDb, communityCtx, fail } from '@/lib/communityApi'
import { cleanEdit, editOwnRow } from '@/lib/editOwn'

export const dynamic = 'force-dynamic'

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) return fail('Reply not found.', 404)
  const { data } = await adminDb().from('community_replies').select('community_id, status').eq('id', id).maybeSingle()
  if (!data || (data as { status: string }).status === 'removed') return fail('Reply not found.', 404)
  const ctx = await communityCtx((data as { community_id: string }).community_id)
  if (ctx instanceof NextResponse) return ctx
  const b = await request.json().catch(() => null) as { body?: unknown } | null
  const text = cleanEdit(b?.body, 2000, 2)
  if (!text.ok) return fail(text.error, 400)
  if (hasPhoneNumber(text.body)) return fail('Please remove the phone number. Use a private message instead.', 400)
  const res = await editOwnRow(adminDb(), { table: 'community_replies', id, authorCol: 'dentist_id', authorId: ctx.viewer.id, textCol: 'body', body: text.body })
  if (!res.ok) return fail(res.error, res.status)
  return NextResponse.json({ success: true, body: res.body, editedAt: res.editedAt })
}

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
