// /api/cases/[id]/video  (9 Dec 2026)
// PUT  { video_url, video_consent }  the case author adds, changes or
//      removes (empty video_url) the case's video link.
// POST                                someone pressed play: counts plays for
//      the Admin numbers. Best-effort; before the SQL runs it does nothing.

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { adminDb } from '@/lib/national'
import { checkCaseVideo, parseCaseVideo, saveCaseVideo, VIDEO_LINK_HELP } from '@/lib/caseVideo'

const UUID = /^[0-9a-f-]{36}$/i

export async function PUT(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!UUID.test(id)) return NextResponse.json({ error: 'Case not found' }, { status: 404 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const db = adminDb()
  const { data: dentist } = await db.from('dentists').select('id').eq('email', user.email).maybeSingle()
  const { data: row } = await db.from('cases').select('id, dentist_id').eq('id', id).maybeSingle()
  if (!dentist || !row || row.dentist_id !== dentist.id) return NextResponse.json({ error: 'Only the dentist who posted this case can change its video' }, { status: 403 })

  let payload: { video_url?: unknown; video_consent?: unknown }
  try { payload = await request.json() } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }) }

  const raw = typeof payload.video_url === 'string' ? payload.video_url.trim() : ''
  if (!raw) {
    const ok = await saveCaseVideo(db, id, null)
    return ok ? NextResponse.json({ success: true, video_url: null }) : NextResponse.json({ error: 'Videos are not switched on yet' }, { status: 503 })
  }
  const video = parseCaseVideo(raw)
  if (!video) return NextResponse.json({ error: VIDEO_LINK_HELP }, { status: 400 })
  if (payload.video_consent !== true) {
    return NextResponse.json({ error: 'Please confirm no patient face, name or voice can be identified in the video, or that you have the patient\'s written consent' }, { status: 400 })
  }
  const check = await checkCaseVideo(video)
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 })
  const ok = await saveCaseVideo(db, id, video.url)
  if (!ok) return NextResponse.json({ error: 'Videos are not switched on yet' }, { status: 503 })
  return NextResponse.json({ success: true, video_url: video.url })
}

export async function POST(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!UUID.test(id)) return NextResponse.json({ ok: false })
  await adminDb().rpc('case_video_play', { p_case_id: id }).then(() => {}, () => {})
  return NextResponse.json({ ok: true })
}
