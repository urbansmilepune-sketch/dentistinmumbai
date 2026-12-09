// Video links on cases (9 Dec 2026). Dentists paste a YouTube or Instagram
// Reel link into a case; the case page plays it. We host nothing: YouTube
// or Instagram serve the video, so it costs us nothing. A cheap test of
// whether dentists want video before we build real uploads.
//
// The cases.video_url column comes from
// case-video/1-run-in-supabase.sql. Every read and write here is
// best-effort: before that SQL runs, cases simply have no video.
//
// The same parser lives in native-app/src/lib/caseVideo.ts; keep the two
// in step.

import type { SupabaseClient } from '@supabase/supabase-js'

export type CaseVideo = {
  provider: 'youtube' | 'instagram'
  /** YouTube video id or Instagram shortcode. */
  id: string
  /** The clean link we store and show as "Open in YouTube / Instagram". */
  url: string
  /** What the player loads, only after the viewer taps play. */
  embedUrl: string
  /** Still picture for the play button (YouTube only). */
  thumb: string | null
  /** 'YouTube' or 'Instagram' for labels. */
  label: string
}

const YT_ID = /^[A-Za-z0-9_-]{11}$/
const IG_CODE = /^[A-Za-z0-9_-]{5,40}$/

/** Reads a pasted link. Returns null for anything but YouTube / Instagram. */
export function parseCaseVideo(raw: unknown): CaseVideo | null {
  if (typeof raw !== 'string') return null
  let s = raw.trim()
  if (!s || s.length > 500) return null
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`
  let u: URL
  try { u = new URL(s) } catch { return null }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, '')
  const parts = u.pathname.split('/').filter(Boolean)

  if (host === 'youtu.be' || host === 'youtube.com' || host === 'youtube-nocookie.com') {
    let id = ''
    if (host === 'youtu.be') id = parts[0] || ''
    else if (parts[0] === 'watch') id = u.searchParams.get('v') || ''
    else if (['shorts', 'embed', 'live', 'v'].includes(parts[0] || '')) id = parts[1] || ''
    if (!YT_ID.test(id)) return null
    return {
      provider: 'youtube', id, label: 'YouTube',
      url: `https://www.youtube.com/watch?v=${id}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`,
      thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    }
  }

  if (host === 'instagram.com' || host === 'instagr.am') {
    const kind = parts[0] || ''
    const code = parts[1] || ''
    if (!['reel', 'reels', 'p', 'tv'].includes(kind) || !IG_CODE.test(code)) return null
    const path = kind === 'p' ? 'p' : 'reel'
    return {
      provider: 'instagram', id: code, label: 'Instagram',
      url: `https://www.instagram.com/${path}/${code}/`,
      embedUrl: `https://www.instagram.com/${path}/${code}/embed/`,
      thumb: null,
    }
  }
  return null
}

export const VIDEO_LINK_HELP = 'Only YouTube and Instagram Reel links work. For a video on your phone, upload it to YouTube as Unlisted and paste that link.'

/**
 * Checks a YouTube link is public or unlisted (private and deleted videos
 * answer 401 / 404) and gets its title. Instagram has no open check, so it
 * passes on format alone. Network trouble never blocks a post.
 */
export async function checkCaseVideo(v: CaseVideo): Promise<{ ok: boolean; title: string | null; error?: string }> {
  if (v.provider !== 'youtube') return { ok: true, title: null }
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(v.url)}`, {
      signal: AbortSignal.timeout(4000), cache: 'no-store',
    })
    if (r.status === 401 || r.status === 403 || r.status === 404 || r.status === 400) {
      return { ok: false, title: null, error: 'This YouTube video is private or deleted, so other dentists can\'t watch it. Make it Public or Unlisted.' }
    }
    if (!r.ok) return { ok: true, title: null }
    const j = await r.json().catch(() => null) as { title?: string } | null
    return { ok: true, title: typeof j?.title === 'string' ? j.title.slice(0, 160) : null }
  } catch {
    return { ok: true, title: null }
  }
}

/** Saves (or clears) a case's video. False when the SQL hasn't run yet. */
export async function saveCaseVideo(db: SupabaseClient, caseId: string, url: string | null): Promise<boolean> {
  const { error } = await db.from('cases').update({ video_url: url }).eq('id', caseId)
  return !error
}

/** Which of these cases have a video. Empty before the SQL runs. */
export async function loadVideoCaseIds(db: SupabaseClient, ids: string[]): Promise<Set<string>> {
  const out = new Set<string>()
  if (!ids.length) return out
  try {
    const { data, error } = await db.from('cases').select('id').in('id', ids.slice(0, 500)).not('video_url', 'is', null)
    if (!error) for (const r of (data || []) as Array<{ id: string }>) out.add(r.id)
  } catch { /* column not there yet */ }
  return out
}

export type VideoAdminData = {
  /** case id -> video link, for the newest cases with a video. */
  urls: Record<string, string>
  /** All cases with a video link, any status. */
  withVideo: number
  /** Cases posted in the last 30 days, and how many of them have a video. */
  newCases30: number
  newWithVideo30: number
  /** Times someone pressed play, all cases. */
  plays: number
}

/** Admin > Cases: the numbers for the video test. Null before the SQL runs. */
export async function loadVideoAdmin(db: SupabaseClient): Promise<VideoAdminData | null> {
  try {
    const since = new Date(Date.now() - 30 * 86400000).toISOString()
    const [rows, all30, vid30] = await Promise.all([
      db.from('cases').select('id, video_url, video_plays').not('video_url', 'is', null).order('created_at', { ascending: false }).limit(1000),
      db.from('cases').select('id', { count: 'exact', head: true }).gte('created_at', since),
      db.from('cases').select('id', { count: 'exact', head: true }).gte('created_at', since).not('video_url', 'is', null),
    ])
    if (rows.error) return null
    const list = (rows.data || []) as Array<{ id: string; video_url: string; video_plays: number | null }>
    return {
      urls: Object.fromEntries(list.map(r => [r.id, r.video_url])),
      withVideo: list.length,
      newCases30: all30.count ?? 0,
      newWithVideo30: vid30.count ?? 0,
      plays: list.reduce((n, r) => n + (r.video_plays || 0), 0),
    }
  } catch {
    return null
  }
}
