// POST /api/help/offer { requestId, note } — offer to help a colleague.
import { NextRequest, NextResponse, after } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { addAlert } from '@/lib/networkAlerts'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { requestId?: string; note?: string } | null
  const requestId = String(json?.requestId || '')
  if (!/^[0-9a-f-]{36}$/i.test(requestId)) return NextResponse.json({ error: 'Request not found.' }, { status: 400 })
  const db = adminDb()
  const { data: r } = await db.from('help_requests').select('id, dentist_id, status').eq('id', requestId).maybeSingle()
  if (!r || r.status !== 'open') return NextResponse.json({ error: 'This request is closed.' }, { status: 400 })
  if (r.dentist_id === viewer.id) return NextResponse.json({ error: 'This is your own request.' }, { status: 400 })
  const note = String(json?.note || '').replace(/\s+/g, ' ').trim().slice(0, 300) || null
  const { error } = await db.from('help_offers').insert({ request_id: requestId, dentist_id: viewer.id, note })
  if (error) {
    if (error.code === '23505') return NextResponse.json({ ok: true, already: true })
    return NextResponse.json({ error: 'Could not send. Please try again.' }, { status: 500 })
  }
  after(() => addAlert({ recipientId: r.dentist_id, actorId: viewer.id, kind: 'help_offer', snippet: note }))
  return NextResponse.json({ ok: true })
}
