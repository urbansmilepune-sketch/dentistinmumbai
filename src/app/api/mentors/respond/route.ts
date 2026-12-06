// POST /api/mentors/respond { id, action } — the mentor accepts or declines
// a request; either side can end an active mentorship.
import { NextRequest, NextResponse, after } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { addAlert } from '@/lib/networkAlerts'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { id?: string; action?: string } | null
  const id = String(json?.id || '')
  const action = json?.action
  if (!/^[0-9a-f-]{36}$/i.test(id) || !['accept', 'decline', 'end'].includes(String(action))) return NextResponse.json({ error: 'Not found.' }, { status: 400 })
  const db = adminDb()
  const { data: m } = await db.from('mentorships').select('id, mentor_id, mentee_id, status').eq('id', id).maybeSingle()
  if (!m) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  const isMentor = m.mentor_id === viewer.id
  if (!isMentor && m.mentee_id !== viewer.id) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  let status: string
  if (action === 'end') {
    if (m.status !== 'active' && !(m.status === 'pending' && !isMentor)) return NextResponse.json({ error: 'Nothing to end.' }, { status: 400 })
    status = 'ended'
  } else {
    if (!isMentor || m.status !== 'pending') return NextResponse.json({ error: 'Only the mentor can answer a request.' }, { status: 400 })
    status = action === 'accept' ? 'active' : 'declined'
  }
  const { error } = await db.from('mentorships').update({ status, responded_at: new Date().toISOString() }).eq('id', id)
  if (error) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
  if (status === 'active') after(() => addAlert({ recipientId: m.mentee_id, actorId: viewer.id, kind: 'mentor_accepted' }))
  return NextResponse.json({ ok: true, status })
}
