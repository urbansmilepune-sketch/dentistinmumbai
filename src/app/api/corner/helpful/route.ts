// POST /api/corner/helpful { postId } — mark a question Helpful, or take it back.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { isUuid } from '@/lib/corner'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { postId?: string } | null
  if (!isUuid(json?.postId)) return NextResponse.json({ error: 'Not found.' }, { status: 400 })
  const db = adminDb()
  const postId = json!.postId!
  const { data: post } = await db.from('corner_posts').select('id, status').eq('id', postId).maybeSingle()
  if (!post || post.status !== 'live') return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  const { data: had } = await db.from('corner_helpful').select('post_id').eq('post_id', postId).eq('dentist_id', viewer.id).maybeSingle()
  const { error } = had
    ? await db.from('corner_helpful').delete().eq('post_id', postId).eq('dentist_id', viewer.id)
    : await db.from('corner_helpful').insert({ post_id: postId, dentist_id: viewer.id })
  if (error) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
  const { count } = await db.from('corner_helpful').select('post_id', { count: 'exact', head: true }).eq('post_id', postId)
  await db.from('corner_posts').update({ helpful_count: count ?? 0 }).eq('id', postId)
  return NextResponse.json({ ok: true, helped: !had, count: count ?? 0 })
}
