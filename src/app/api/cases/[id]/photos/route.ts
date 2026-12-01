// POST /api/cases/[id]/photos — the author replaces photos on a case that
// admin sent back for new photos (1 Dec 2026, case-photo-privacy mockup).
//
// Body: { replace: [{ photo_id, url }], add: [{ url, kind }], remove: [photo_id], consent: true }
// New photos are uploaded first via /api/cases/upload-photo. Old URLs are
// kept in case_photo_archive (server-only), never shown again. The case
// then goes back to 'pending' for admin review; replies and likes stay.

import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'

const KINDS = new Set(['before', 'after', 'xray_before', 'xray_after'])
const isPhotoUrl = (u: unknown): u is string => typeof u === 'string' && /^https:\/\/res\.cloudinary\.com\//.test(u)

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id: caseId } = await ctx.params
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Sign in first' }, { status: 401 })

  let body: any
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }) }
  if (body?.consent !== true) return NextResponse.json({ error: 'Tick the consent box first' }, { status: 400 })
  const replace = (Array.isArray(body.replace) ? body.replace : []).filter((r: any) => typeof r?.photo_id === 'string' && isPhotoUrl(r?.url)).slice(0, 24) as { photo_id: string; url: string }[]
  const add = (Array.isArray(body.add) ? body.add : []).filter((a: any) => isPhotoUrl(a?.url) && KINDS.has(a?.kind)).slice(0, 12) as { url: string; kind: string }[]
  const remove = (Array.isArray(body.remove) ? body.remove : []).filter((x: unknown) => typeof x === 'string').slice(0, 24) as string[]
  if (!replace.length && !add.length && !remove.length) return NextResponse.json({ error: 'Replace, add or remove at least one photo' }, { status: 400 })

  const db = adminDb()
  const { data: row, error: caseErr } = await db.from('cases').select('id, dentist_id, status, sent_back_at').eq('id', caseId).maybeSingle()
  if (caseErr) return NextResponse.json({ error: 'Could not load the case' }, { status: 500 })
  if (!row || row.dentist_id !== viewer.id) return NextResponse.json({ error: 'Only the dentist who posted this case can change its photos' }, { status: 403 })
  if (row.status !== 'rejected' || !row.sent_back_at) return NextResponse.json({ error: 'This case is not waiting for new photos' }, { status: 400 })

  const { data: photos } = await db.from('case_photos').select('id, url, kind, display_order').eq('case_id', caseId)
  const byId = new Map((photos || []).map(p => [p.id as string, p]))
  if ([...replace.map(r => r.photo_id), ...remove].some(id => !byId.has(id))) return NextResponse.json({ error: 'Photo not found on this case' }, { status: 400 })
  const left = (photos || []).length - new Set(remove).size + add.length
  if (left < 1) return NextResponse.json({ error: 'Keep at least one photo on the case' }, { status: 400 })

  // Keep the old URLs out of sight, then swap.
  const archive = [
    ...replace.map(r => ({ photo_id: r.photo_id, case_id: caseId, url: byId.get(r.photo_id)!.url, reason: 'replaced' })),
    ...remove.map(id => ({ photo_id: id, case_id: caseId, url: byId.get(id)!.url, reason: 'removed' })),
  ]
  if (archive.length) {
    const { error } = await db.from('case_photo_archive').insert(archive)
    if (error) return NextResponse.json({ error: 'Could not save, please try again later' }, { status: 500 })
    // An admin eye cover belonged to the old photo: retire it so a later
    // cover starts from the new photo.
    await db.from('case_photo_archive').update({ reason: 'replaced' }).in('photo_id', archive.map(a => a.photo_id)).eq('reason', 'covered')
  }
  for (const r of replace) {
    const { error } = await db.from('case_photos').update({ url: r.url }).eq('id', r.photo_id)
    if (error) return NextResponse.json({ error: `Could not save: ${error.message}` }, { status: 500 })
  }
  if (remove.length) {
    const { error } = await db.from('case_photos').delete().in('id', remove)
    if (error) return NextResponse.json({ error: `Could not save: ${error.message}` }, { status: 500 })
  }
  if (add.length) {
    const maxOrder = Math.max(0, ...(photos || []).map(p => Number(p.display_order) || 0).filter(n => n < 100))
    const { error } = await db.from('case_photos').insert(add.map((a, i) => ({ case_id: caseId, url: a.url, kind: a.kind, display_order: maxOrder + 1 + i })))
    if (error) return NextResponse.json({ error: `Could not save: ${error.message}` }, { status: 500 })
  }

  const { error: upErr } = await db.from('cases')
    .update({ status: 'pending', sent_back_at: null, rejected_reason: null, patient_consent: true })
    .eq('id', caseId)
  if (upErr) return NextResponse.json({ error: `Could not send for review: ${upErr.message}` }, { status: 500 })
  return NextResponse.json({ success: true })
}
