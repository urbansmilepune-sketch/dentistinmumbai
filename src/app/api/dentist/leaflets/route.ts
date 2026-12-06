// /api/dentist/leaflets (6 Dec 2026, patient leaflets).
//   PUT    { key, title, intro, points[], call }  save the clinic's version
//   DELETE ?key=                                  back to the standard sheet
// Owner and every clinic team member can use it (getClinicOwner).
import { NextRequest, NextResponse } from 'next/server'
import { getClinicOwner } from '@/lib/dentistSession'
import { adminDb, isMissingColumnError } from '@/lib/national'
import { getLeaflet, LEAFLET_LINE_MAX, LEAFLET_LINES_MAX, LEAFLET_TITLE_MAX } from '@/lib/leaflets'

const clean = (s: unknown, max: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

export async function PUT(request: NextRequest) {
  const clinic = await getClinicOwner()
  if (!clinic) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { key?: string; title?: string; intro?: string; points?: unknown; call?: string } | null
  const base = getLeaflet(String(json?.key || ''))
  if (!base) return NextResponse.json({ error: 'Leaflet not found.' }, { status: 400 })
  const points = (Array.isArray(json?.points) ? json!.points : []).map(p => clean(p, LEAFLET_LINE_MAX)).filter(Boolean).slice(0, LEAFLET_LINES_MAX)
  if (!points.length) return NextResponse.json({ error: 'Add at least one instruction.' }, { status: 400 })
  const row = {
    dentist_id: clinic.id, leaflet_key: base.key,
    title: clean(json?.title, LEAFLET_TITLE_MAX) || base.title,
    intro: clean(json?.intro, 200), points, call_text: clean(json?.call, 200),
    updated_at: new Date().toISOString(),
  }
  const { error } = await adminDb().from('clinic_leaflets').upsert(row, { onConflict: 'dentist_id,leaflet_key' })
  if (error) {
    if (isMissingColumnError(error)) return NextResponse.json({ error: 'Saving your own version opens after a quick update. You can still send the standard leaflet.' }, { status: 503 })
    return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}

export async function DELETE(request: NextRequest) {
  const clinic = await getClinicOwner()
  if (!clinic) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const key = request.nextUrl.searchParams.get('key') || ''
  if (!getLeaflet(key)) return NextResponse.json({ error: 'Leaflet not found.' }, { status: 400 })
  const { error } = await adminDb().from('clinic_leaflets').delete().eq('dentist_id', clinic.id).eq('leaflet_key', key)
  if (error && !isMissingColumnError(error)) return NextResponse.json({ error: 'Could not reset. Please try again.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
