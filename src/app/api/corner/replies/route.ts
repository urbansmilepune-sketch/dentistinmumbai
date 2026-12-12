// POST /api/corner/replies { postId, body, anonymous } — answer a question in
// Ask Anonymously. Only verified dentists and college-ID-verified students.
// Answers show the name unless they tick "without my name".
import { NextRequest, NextResponse, after } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { addAlert } from '@/lib/networkAlerts'
import { cornerAccess, privacyProblem } from '@/lib/corner'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { postId?: string; body?: string; anonymous?: boolean } | null
  const postId = String(json?.postId || '')
  if (!/^[0-9a-f-]{36}$/i.test(postId)) return NextResponse.json({ error: 'Post not found.' }, { status: 400 })
  const body = String(json?.body || '').replace(/\r\n/g, '\n').trim()
  if (body.length < 2) return NextResponse.json({ error: 'Write a reply first.' }, { status: 400 })
  if (body.length > 1000) return NextResponse.json({ error: 'Keep replies under 1,000 characters.' }, { status: 400 })
  const problem = privacyProblem(body)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  const db = adminDb()
  const access = await cornerAccess(viewer.id, db)
  if (!access.canAsk) return NextResponse.json({ error: access.reason }, { status: 403 })
  const { data: post } = await db.from('corner_posts').select('id, dentist_id, status').eq('id', postId).maybeSingle()
  if (!post || post.status !== 'live') return NextResponse.json({ error: 'Post not found.' }, { status: 404 })
  const { error } = await db.from('corner_replies').insert({ post_id: postId, dentist_id: viewer.id, body, anonymous: json?.anonymous === true })
  if (error) return NextResponse.json({ error: 'Could not reply. Please try again.' }, { status: 500 })
  const live = await db.from('corner_replies').select('id', { count: 'exact', head: true }).eq('post_id', postId).eq('status', 'live')
  const count = live.error ? (await db.from('corner_replies').select('id', { count: 'exact', head: true }).eq('post_id', postId)).count : live.count
  await db.from('corner_posts').update({ reply_count: count ?? 0 }).eq('id', postId)
  after(() => addAlert({ recipientId: post.dentist_id, actorId: viewer.id, kind: 'corner_reply', snippet: body }))
  return NextResponse.json({ ok: true })
}
