// Posted photos with the dentistIN mark (9 Dec 2026, TikTok-watermark idea).
//
// Ashish: "when someone posted photos and someone wants to download or save
// then mark must be there". Photos are shown as they were uploaded, but
// every save, download or share of a posted photo goes through here and
// gets a small dentistIN mark plus a link back stamped in the bottom-right
// corner. The website also blocks the browser's own "Save image" on these
// photos (ProtectedPhoto), so the marked copy is the one people get.
// A screenshot can't be stopped by any website or app.
//
// Sources (the ?src= value):
//   case:<case_photos.id>             a case photo
//   post:<network_posts.id>:<n>       photo n (from 0) of a Home post
//   cpost:<community_posts.id>:<n>    photo n of a community post
//   contest:<contest_entries.id>      a Photo of the Month entry
// Who may get one: the same signed-in dentists who can see the photo.
//
// Drawn by next/og like the share cards (every <div> with more than one
// child needs display: flex).

import { ImageResponse } from 'next/og'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Brand, SHORT_HOST, loadFonts } from '@/lib/shareCards'
import { loadBlockedIds } from '@/lib/blocks'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_W = 1600

/** Width and height of a JPEG or PNG, read from its header. */
export function imageSize(buf: Buffer): { w: number; h: number } | null {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue }
      const marker = buf[i + 1]
      if (marker === 0xd8 || marker === 0x01 || marker === 0xff || (marker >= 0xd0 && marker <= 0xd7)) { i += marker === 0xff ? 1 : 2; continue }
      const len = buf.readUInt16BE(i + 2)
      // Start-of-frame markers carry the size (not DHT C4, JPG C8, DAC CC).
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) }
      }
      i += 2 + len
    }
  }
  return null
}

async function fetchPhoto(url: string): Promise<Photo | null> {
  if (!/^https:\/\//i.test(url)) return null
  // Cloudinary: ask for a JPEG no wider than 1600 px (WebP can't be drawn).
  if (url.includes('res.cloudinary.com/') && url.includes('/image/upload/')) {
    url = url.replace('/image/upload/', `/image/upload/f_jpg,q_85,w_${MAX_W},c_limit/`)
  }
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) }).catch(() => null)
  if (!res || !res.ok) return null
  const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
  if (type !== 'image/jpeg' && type !== 'image/png') return null
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length > 10_000_000) return null
  return photoFromBytes(buf, type)
}

export function photoFromBytes(buf: Buffer, type: 'image/jpeg' | 'image/png'): Photo | null {
  const size = imageSize(buf)
  if (!size || !size.w || !size.h) return null
  return { data: `data:${type};base64,${buf.toString('base64')}`, ...size }
}

type Photo = { data: string; w: number; h: number }

/** Draws the photo with the mark. link is printed without https://. */
export async function markedImage(photoUrl: string, link: string, fileName: string): Promise<ImageResponse | null> {
  const photo = await fetchPhoto(photoUrl)
  return photo ? drawMarked(photo, link, fileName) : null
}

export async function drawMarked(photo: Photo, link: string, fileName: string): Promise<ImageResponse> {
  const W = Math.min(photo.w, MAX_W)
  const H = Math.round((photo.h * W) / photo.w)
  // The mark: about a sixth of the photo's width, never too small to read.
  const unit = Math.max(Math.round(Math.min(W, H * 1.4) * 0.018), 12)
  const fonts = await loadFonts()
  return new ImageResponse(
    <div style={{ display: 'flex', width: '100%', height: '100%', position: 'relative', background: '#000' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.data} width={W} height={H} alt="" style={{ width: W, height: H }} />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', position: 'absolute', right: unit, bottom: unit, background: 'rgba(15,23,42,0.62)', borderRadius: unit * 0.7, padding: `${unit * 0.6}px ${unit * 0.8}px` }}>
        <Brand size={unit * 1.25} />
        <div style={{ display: 'flex', color: '#fff', fontSize: unit, fontWeight: 800, marginTop: unit * 0.3 }}>{link}</div>
      </div>
    </div>,
    {
      width: W,
      height: H,
      ...(fonts.length ? { fonts } : {}),
      headers: { 'Cache-Control': 'private, max-age=3600', 'Content-Disposition': `inline; filename="${fileName}"` },
    },
  )
}

const shortId = (id: string) => id.replace(/-/g, '').slice(0, 8).toLowerCase()

type Source = { url: string; link: string; name: string }
export type MarkResult = { ok: true; image: ImageResponse } | { ok: false; status: number; error: string }
const notFound = { ok: false as const, status: 404, error: 'Photo not found.' }

/** Finds the photo behind ?src= and checks the dentist may see it. */
async function resolve(db: SupabaseClient, dentistId: string, src: string): Promise<Source | MarkResult> {
  const [kind, id, nRaw] = src.split(':')
  if (!kind || !id || !UUID.test(id)) return notFound
  const n = Math.max(0, Math.min(Number(nRaw) || 0, 20))

  if (kind === 'case') {
    const { data: p } = await db.from('case_photos').select('url, case_id, cases!inner(id, dentist_id, status)').eq('id', id).maybeSingle()
    const c = (p as any)?.cases as { id: string; dentist_id: string; status: string } | undefined
    if (!p || !c) return notFound
    // Same rule as the case page: approved and in-review cases are open to
    // signed-in dentists, anything else only to its author.
    if (c.status !== 'approved' && c.status !== 'pending' && c.dentist_id !== dentistId) return notFound
    return { url: String((p as any).url || ''), link: `${SHORT_HOST}/case/${shortId(c.id)}`, name: `dentistin-case-${shortId(c.id)}.png` }
  }
  if (kind === 'post') {
    const { data: p } = await db.from('network_posts').select('id, dentist_id, status, photos').eq('id', id).maybeSingle()
    if (!p || p.status !== 'live') return notFound
    const blocked = await loadBlockedIds(db, dentistId)
    if (blocked.has(p.dentist_id)) return notFound
    const url = Array.isArray(p.photos) ? p.photos[n] : null
    if (!url) return notFound
    return { url, link: SHORT_HOST, name: `dentistin-post-${shortId(p.id)}-${n + 1}.png` }
  }
  if (kind === 'cpost') {
    const { data: p } = await db.from('community_posts').select('id, community_id, status, photos, communities!inner(slug, privacy, status)').eq('id', id).maybeSingle()
    const comm = (p as any)?.communities as { slug: string; privacy: string; status: string } | undefined
    if (!p || p.status !== 'live' || !comm || comm.status !== 'live') return notFound
    // Posts are for members only (same as the community page).
    const { data: m } = await db.from('community_members').select('role').eq('community_id', p.community_id).eq('dentist_id', dentistId).maybeSingle()
    if (!m || !['admin', 'moderator', 'member'].includes((m as any).role)) return { ok: false, status: 403, error: 'Join the community to save its photos.' }
    const url = Array.isArray(p.photos) ? p.photos[n] : null
    if (!url) return notFound
    return { url, link: `${SHORT_HOST}/c/${comm.slug}`, name: `dentistin-community-${shortId(p.id)}-${n + 1}.png` }
  }
  if (kind === 'contest') {
    const { data: e } = await db.from('contest_entries').select('id, status, photo_url').eq('id', id).maybeSingle()
    if (!e || e.status !== 'active' || !e.photo_url) return notFound
    return { url: e.photo_url, link: `${SHORT_HOST}/contests/e/${e.id}`, name: `dentistin-contest-${shortId(e.id)}.png` }
  }
  return notFound
}

/** The marked photo for ?src=, or an error. dentistId = the signed-in dentist. */
export async function markedPhoto(db: SupabaseClient, dentistId: string, src: string): Promise<MarkResult> {
  const r = await resolve(db, dentistId, src)
  if ('ok' in r) return r
  const image = await markedImage(r.url, r.link, r.name)
  return image ? { ok: true, image } : { ok: false, status: 422, error: 'This photo could not be prepared. Please try another one.' }
}
