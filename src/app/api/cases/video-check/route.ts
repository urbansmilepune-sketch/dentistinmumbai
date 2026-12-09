// GET /api/cases/video-check?url=...  (9 Dec 2026)
// The Post a Case form (website + app) asks this while the dentist pastes
// a video link: is it a YouTube / Instagram link we can play, and what is
// it called. Signed-in dentists only, so it isn't an open link checker.

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { checkCaseVideo, parseCaseVideo, VIDEO_LINK_HELP } from '@/lib/caseVideo'

export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const video = parseCaseVideo(request.nextUrl.searchParams.get('url'))
  if (!video) return NextResponse.json({ ok: false, error: VIDEO_LINK_HELP })
  const check = await checkCaseVideo(video)
  if (!check.ok) return NextResponse.json({ ok: false, error: check.error })
  return NextResponse.json({
    ok: true, provider: video.provider, label: video.label, url: video.url, thumb: video.thumb, title: check.title,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
