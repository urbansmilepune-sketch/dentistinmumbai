// PATCH  /api/network-post-replies/<id> { body }  the author edits their reply (7 Dec 2026)
// DELETE /api/network-post-replies/<id>           the author deletes their reply
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { cleanEdit, editOwnRow } from '@/lib/editOwn'

export const dynamic = 'force-dynamic'

export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { body?: unknown } | null
  const text = cleanEdit(json?.body, 1000, 2)
  if (!text.ok) return NextResponse.json({ error: text.error }, { status: 400 })
  const res = await editOwnRow(adminDb(), { table: 'network_post_replies', id, authorCol: 'dentist_id', authorId: viewer.id, textCol: 'body', body: text.body })
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ ok: true, body: res.body, editedAt: res.editedAt })
}

export async function DELETE(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Reply not found.' }, { status: 404 })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const db = adminDb()
  const { data, error } = await db.from('network_post_replies').delete()
    .eq('id', id).eq('dentist_id', viewer.id).select('post_id')
  if (error) return NextResponse.json({ error: 'Could not delete. Please try again.' }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Reply not found.' }, { status: 404 })
  const postId = (data[0] as { post_id: string }).post_id
  const { count } = await db.from('network_post_replies').select('id', { count: 'exact', head: true }).eq('post_id', postId)
  await db.from('network_posts').update({ reply_count: count ?? 0 }).eq('id', postId)
  return NextResponse.json({ ok: true, replyCount: count ?? 0 })
}
