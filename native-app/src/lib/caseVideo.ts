// Video links on cases (9 Dec 2026): the same link reader as the website's
// src/lib/caseVideo.ts. Keep the two in step.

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
    else if (parts[0] === 'watch') id = (/[?&]v=([^&#]+)/.exec(u.search) || [])[1] || ''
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
