// POST /api/case-night/rsvp { nightId, on }: "Remind Me" for a Case Night
// (6 Dec 2026, round 2). The phone alert goes out 10 minutes before.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'

const UUID = /^[0-9a-f-]{36}$/i

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { nightId?: string; on?: boolean } | null
  if (!json?.nightId || !UUID.test(json.nightId)) return NextResponse.json({ error: 'Case Night not found.' }, { status: 400 })
  const db = adminDb()
  const { data: night, error } = await db.from('case_nights').select('id, status, starts_at').eq('id', json.nightId).maybeSingle()
  if (error) return NextResponse.json({ error: isMissingColumnError(error) ? 'Case Night opens soon.' : 'Could not save.' }, { status: 503 })
  if (!night || night.status !== 'scheduled') return NextResponse.json({ error: 'Case Night not found.' }, { status: 404 })
  if (json.on === false) {
    await db.from('case_night_rsvps').delete().eq('night_id', night.id).eq('dentist_id', viewer.id)
    return NextResponse.json({ ok: true, on: false })
  }
  const { error: insErr } = await db.from('case_night_rsvps').upsert({ night_id: night.id, dentist_id: viewer.id }, { onConflict: 'night_id,dentist_id', ignoreDuplicates: true })
  if (insErr) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
  return NextResponse.json({ ok: true, on: true })
}
