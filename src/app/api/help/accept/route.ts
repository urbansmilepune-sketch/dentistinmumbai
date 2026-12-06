// POST /api/help/accept { offerId } — the asker accepts an offer. From now
// on both see each other's phone number on /help.
import { NextRequest, NextResponse, after } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { addAlert } from '@/lib/networkAlerts'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { offerId?: string } | null
  const offerId = String(json?.offerId || '')
  if (!/^[0-9a-f-]{36}$/i.test(offerId)) return NextResponse.json({ error: 'Offer not found.' }, { status: 400 })
  const db = adminDb()
  const { data: o } = await db.from('help_offers').select('id, request_id, dentist_id, status, help_requests!inner(dentist_id, status)').eq('id', offerId).maybeSingle()
  const req = (o as { help_requests?: { dentist_id: string; status: string } } | null)?.help_requests
  if (!o || !req || req.dentist_id !== viewer.id) return NextResponse.json({ error: 'Offer not found.' }, { status: 404 })
  if (o.status === 'accepted') return NextResponse.json({ ok: true })
  const { error } = await db.from('help_offers').update({ status: 'accepted' }).eq('id', offerId)
  if (error) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
  after(() => addAlert({ recipientId: o.dentist_id, actorId: viewer.id, kind: 'help_accepted' }))
  return NextResponse.json({ ok: true })
}
