// POST /api/corner { body, topic } — ask a question in Ask Anonymously
// (12 Dec 2026, was the Difficult Patient Corner). Only verified dentists and
// college-ID-verified students. Always anonymous to other dentists. Waits for
// the team's check (Admin > Anonymous Questions); an AI pre-check note is
// written for the reviewer. See src/lib/corner.ts.
import { NextRequest, NextResponse, after } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { aiPrecheck, cornerAccess, isTopic, privacyProblem } from '@/lib/corner'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { body?: string; topic?: string } | null
  const body = String(json?.body || '').replace(/\r\n/g, '\n').trim()
  // Older app builds send no topic: they post from the Difficult Patient Corner screen.
  const topic = json?.topic == null ? 'difficult_patients' : json.topic
  if (!isTopic(topic)) return NextResponse.json({ error: 'Pick a topic.' }, { status: 400 })
  if (body.length < 20) return NextResponse.json({ error: 'Tell colleagues a little more (at least 20 characters).' }, { status: 400 })
  if (body.length > 2000) return NextResponse.json({ error: 'Keep it under 2,000 characters.' }, { status: 400 })
  const problem = privacyProblem(body)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  const db = adminDb()
  const access = await cornerAccess(viewer.id, db)
  if (!access.canAsk) return NextResponse.json({ error: access.reason }, { status: 403 })
  const { count, error: cErr } = await db.from('corner_posts').select('id', { count: 'exact', head: true })
    .eq('dentist_id', viewer.id).gte('created_at', new Date(Date.now() - 86400000).toISOString())
  if (cErr && isMissingColumnError(cErr)) return NextResponse.json({ error: 'Ask Anonymously opens after a quick update.' }, { status: 503 })
  if ((count ?? 0) >= 3) return NextResponse.json({ error: 'You can ask 3 questions a day. Please try tomorrow.' }, { status: 429 })
  const { data, error } = await db.from('corner_posts').insert({ dentist_id: viewer.id, body, topic, anonymous: true, status: 'pending' }).select('id').single()
  if (error) {
    if (isMissingColumnError(error) || error.code === '23514') return NextResponse.json({ error: 'Ask Anonymously opens after a quick update.' }, { status: 503 })
    return NextResponse.json({ error: 'Could not send. Please try again.' }, { status: 500 })
  }
  after(() => aiPrecheck(data.id, body, db))
  return NextResponse.json({ ok: true, pending: true })
}
