// POST /api/network-posts/<id>/replies — reply to a Question or Update post.
import { NextRequest, NextResponse, after } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { addAlert } from '@/lib/networkAlerts'
import { cleanTagIds, saveTags } from '@/lib/tags'

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })

  const json = await request.json().catch(() => null) as { body?: string; productId?: string; tagged_ids?: unknown } | null
  const body = String(json?.body || '').replace(/\r\n/g, '\n').trim()
  if (body.length < 2) return NextResponse.json({ error: 'Write a reply first.' }, { status: 400 })
  if (body.length > 1000) return NextResponse.json({ error: 'Keep replies under 1,000 characters.' }, { status: 400 })

  const db = adminDb()
  const { data: post } = await db.from('network_posts').select('id, dentist_id, reply_count, status').eq('id', id).maybeSingle()
  if (!post || post.status !== 'live') return NextResponse.json({ error: 'Post not found.' }, { status: 404 })

  // A product answer on a "which product" question (recommendations step 2).
  let productId: string | null = null
  if (json?.productId && /^[0-9a-f-]{36}$/i.test(json.productId)) {
    const { data: p } = await db.from('products').select('id, status').eq('id', json.productId).maybeSingle()
    if (!p || p.status !== 'live') return NextResponse.json({ error: 'That product is not listed.' }, { status: 400 })
    productId = p.id
  }
  const row: Record<string, string> = { post_id: id, dentist_id: viewer.id, body }
  if (productId) row.product_id = productId
  const { data, error } = await db.from('network_post_replies').insert(row).select('id, created_at').single()
  if (error || !data) return NextResponse.json({ error: 'Could not reply. Please try again.' }, { status: 500 })
  // Recount instead of +1 so two replies at once can't drift the number.
  const { count } = await db.from('network_post_replies').select('id', { count: 'exact', head: true }).eq('post_id', id)
  await db.from('network_posts').update({ reply_count: count ?? (post.reply_count || 0) + 1 }).eq('id', id)
  // @mentions (Tag Colleagues, 9 Dec 2026): a mentioned author gets "mentioned you" instead of "replied".
  const tagIds = cleanTagIds(json?.tagged_ids, viewer.id)
  after(async () => {
    const mentioned = tagIds.length
      ? await saveTags({ taggerId: viewer.id, target: 'post_reply', targetId: data.id, postId: id, ids: tagIds, snippet: body })
      : []
    if (!mentioned.includes(post.dentist_id)) await addAlert({ recipientId: post.dentist_id, actorId: viewer.id, kind: 'post_reply', postId: id, commentId: data.id, snippet: body })
  })
  return NextResponse.json({ ok: true, id: data.id, created_at: data.created_at })
}
