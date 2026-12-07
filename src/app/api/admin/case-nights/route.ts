// Admin › Case Night (6 Dec 2026, features dentists will love, round 2).
// GET: upcoming and recent nights + the default next slot.
// POST {caseRef, hostRef, startsAt, minutes, note}: schedule a night.
// PATCH {id, status}: cancel or restore.
import { NextResponse, type NextRequest } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { loadAdminNights, nextDefaultSlot } from '@/lib/caseNights'
import { caseFromRef, dentistFromRef } from '@/lib/adminRefs'

export const dynamic = 'force-dynamic'

export async function GET() {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const r = await loadAdminNights(db)
  return NextResponse.json({ ...r, defaultSlot: nextDefaultSlot() })
}

export async function POST(req: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const c = await caseFromRef(db, String(body.caseRef || ''))
  if (!c) return NextResponse.json({ error: 'No case found for that link.' }, { status: 404 })
  const host = body.hostRef ? await dentistFromRef(db, String(body.hostRef)) : null
  if (body.hostRef && !host) return NextResponse.json({ error: 'No dentist found for that host link or slug.' }, { status: 404 })
  const starts = Date.parse(String(body.startsAt || ''))
  if (!Number.isFinite(starts) || starts < Date.now() - 3600000) return NextResponse.json({ error: 'Pick a start time in the future.' }, { status: 400 })
  const minutes = Math.min(120, Math.max(10, Math.round(Number(body.minutes) || 30)))
  const note = String(body.note || '').trim().slice(0, 300) || null
  const { error } = await db.from('case_nights').insert({
    case_id: c.id, host_id: host?.id || c.dentist_id, starts_at: new Date(starts).toISOString(), minutes, note,
  })
  if (error) return NextResponse.json({ error: 'Could not save. Has the round 2 SQL been run?' }, { status: 500 })
  return NextResponse.json({ ok: true })
}

export async function PATCH(req: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const status = body.status === 'cancelled' ? 'cancelled' : 'scheduled'
  if (!body.id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  await db.from('case_nights').update({ status }).eq('id', String(body.id))
  return NextResponse.json({ ok: true })
}
