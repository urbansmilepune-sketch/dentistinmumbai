// POST /api/mentors/request { mentorId, topic, intro } — ask a mentor.
// Max 3 pending requests at a time per dentist.
import { NextRequest, NextResponse, after } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { addAlert } from '@/lib/networkAlerts'
import { canMentor } from '@/lib/mentors'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { mentorId?: string; topic?: string; intro?: string } | null
  const mentorId = String(json?.mentorId || '')
  if (!/^[0-9a-f-]{36}$/i.test(mentorId) || mentorId === viewer.id) return NextResponse.json({ error: 'Mentor not found.' }, { status: 400 })
  const intro = String(json?.intro || '').replace(/\r\n/g, '\n').trim()
  if (intro.length < 10) return NextResponse.json({ error: 'Write a line or two about yourself and what you want to learn.' }, { status: 400 })
  if (intro.length > 600) return NextResponse.json({ error: 'Keep it under 600 characters.' }, { status: 400 })
  const db = adminDb()
  const [{ data: mp, error: mpErr }, { data: mentor }] = await Promise.all([
    db.from('mentor_profiles').select('open, max_mentees, topics').eq('dentist_id', mentorId).maybeSingle(),
    db.from('dentists').select('id, is_active, verified_at, is_verified, account_type').eq('id', mentorId).maybeSingle(),
  ])
  if (mpErr && isMissingColumnError(mpErr)) return NextResponse.json({ error: 'Mentors open after a quick update.' }, { status: 503 })
  if (!mp || !mp.open || !mentor || mentor.is_active === false || !canMentor(mentor)) return NextResponse.json({ error: 'This dentist is not taking mentees right now.' }, { status: 400 })
  const { data: blocks } = await db.from('dentist_blocks').select('blocker_id')
    .or(`and(blocker_id.eq.${viewer.id},blocked_id.eq.${mentorId}),and(blocker_id.eq.${mentorId},blocked_id.eq.${viewer.id})`).limit(1)
  if (blocks && blocks.length) return NextResponse.json({ error: 'This dentist is not taking mentees right now.' }, { status: 400 })
  const { count: pending } = await db.from('mentorships').select('id', { count: 'exact', head: true }).eq('mentee_id', viewer.id).eq('status', 'pending')
  if ((pending ?? 0) >= 3) return NextResponse.json({ error: 'You have 3 requests waiting. Wait for an answer before asking more mentors.' }, { status: 429 })
  const { count: active } = await db.from('mentorships').select('id', { count: 'exact', head: true }).eq('mentor_id', mentorId).eq('status', 'active')
  if ((active ?? 0) >= (mp.max_mentees || 5)) return NextResponse.json({ error: 'This mentor is full right now. Try another one.' }, { status: 400 })
  const topics: string[] = Array.isArray(mp.topics) ? mp.topics : []
  const topic = json?.topic && topics.includes(json.topic) ? json.topic : topics[0] || null
  const { error } = await db.from('mentorships').insert({ mentor_id: mentorId, mentee_id: viewer.id, topic, intro })
  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: 'You already asked this mentor.' }, { status: 400 })
    return NextResponse.json({ error: 'Could not send. Please try again.' }, { status: 500 })
  }
  after(() => addAlert({ recipientId: mentorId, actorId: viewer.id, kind: 'mentor_request', snippet: intro }))
  return NextResponse.json({ ok: true })
}
