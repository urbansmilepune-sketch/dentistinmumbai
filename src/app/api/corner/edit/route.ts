// POST /api/corner/edit { postId, body, topic } — the asker fixes a question
// the team sent back (or one still waiting). It goes back for the check.
import { NextRequest, NextResponse, after } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { aiPrecheck, isTopic, isUuid, privacyProblem } from '@/lib/corner'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { postId?: string; body?: string; topic?: string } | null
  if (!isUuid(json?.postId)) return NextResponse.json({ error: 'Question not found.' }, { status: 400 })
  if (!isTopic(json?.topic)) return NextResponse.json({ error: 'Pick a topic.' }, { status: 400 })
  const body = String(json?.body || '').replace(/\r\n/g, '\n').trim()
  if (body.length < 20) return NextResponse.json({ error: 'Tell colleagues a little more (at least 20 characters).' }, { status: 400 })
  if (body.length > 2000) return NextResponse.json({ error: 'Keep it under 2,000 characters.' }, { status: 400 })
  const problem = privacyProblem(body)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  const db = adminDb()
  const { data, error } = await db.from('corner_posts')
    .update({ body, topic: json!.topic, status: 'pending', review_note: null, ai_note: null })
    .eq('id', json!.postId!).eq('dentist_id', viewer.id).in('status', ['pending', 'sent_back']).select('id')
  if (error) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Question not found.' }, { status: 404 })
  after(() => aiPrecheck(json!.postId!, body, db))
  return NextResponse.json({ ok: true })
}
