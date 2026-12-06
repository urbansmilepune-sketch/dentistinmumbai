// POST /api/corner { body, anonymous } — post in the Difficult Patient Corner.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { privacyProblem } from '@/lib/corner'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { body?: string; anonymous?: boolean } | null
  const body = String(json?.body || '').replace(/\r\n/g, '\n').trim()
  if (body.length < 20) return NextResponse.json({ error: 'Tell colleagues a little more (at least 20 characters).' }, { status: 400 })
  if (body.length > 2000) return NextResponse.json({ error: 'Keep it under 2,000 characters.' }, { status: 400 })
  const problem = privacyProblem(body)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  const db = adminDb()
  const { count, error: cErr } = await db.from('corner_posts').select('id', { count: 'exact', head: true })
    .eq('dentist_id', viewer.id).gte('created_at', new Date(Date.now() - 86400000).toISOString())
  if (cErr && isMissingColumnError(cErr)) return NextResponse.json({ error: 'The corner opens after a quick update.' }, { status: 503 })
  if ((count ?? 0) >= 3) return NextResponse.json({ error: 'You can post 3 times a day here. Please try tomorrow.' }, { status: 429 })
  const { error } = await db.from('corner_posts').insert({ dentist_id: viewer.id, body, anonymous: json?.anonymous !== false })
  if (error) return NextResponse.json({ error: 'Could not post. Please try again.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
