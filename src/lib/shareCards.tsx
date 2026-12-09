// Share card pictures for dentistinindia.in (growth work, Nov 2026).
//
// These are the images WhatsApp, LinkedIn, Instagram and others show when a
// case or an expert profile link is shared. They are drawn by next/og
// (Satori), which only understands flexbox: every <div> with more than one
// child needs display: flex.
//
// Privacy rule: a case card never shows a clinical photo, X-ray, patient
// detail or the case text. Cases are for dentists only, but a link preview
// is seen by everyone in a WhatsApp group. The card is made from the title,
// specialty, city and the dentist's name. A profile card uses only the
// dentist's own profile photo and the public counts from their profile.

import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { cloneElement } from 'react'
import { ImageResponse } from 'next/og'
import QRCode from 'qrcode'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { getSpecialty } from '@/lib/dentalSpecialties'
import { drName } from '@/lib/dentistName'
import { adminDb, cityNameOf, initialsOf, isFoundingDentist } from '@/lib/national'
import { caseSlug, isCaseUuid, shortIdFromSlug, uuidRangeForShortId } from '@/lib/caseSlug'

export type CardFormat = 'og' | 'story'

export const CARD_SIZE: Record<CardFormat, { width: number; height: number }> = {
  og: { width: 1200, height: 630 },
  story: { width: 1080, height: 1920 },
}

export function cardFormat(req: Request): CardFormat {
  return new URL(req.url).searchParams.get('format') === 'story' ? 'story' : 'og'
}

// WhatsApp and Facebook re-fetch rarely anyway; a day at the CDN keeps the
// cost tiny and still picks up new counts.
const CACHE = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'

// Brand colours (Ashish, 8 Dec 2026): only #1877F2, #EF8232 and #0F172A,
// plus white and greys.
const INK = '#0F172A'
const PANEL = '#1E293B'
const SOFT = '#CBD5E1'
const BLUE = '#1877F2'

/** dentistinindia.in, without https://, for links printed on a card. */
export const SHORT_HOST = NATIONAL_ORIGIN.replace(/^https?:\/\//, '')

function clip(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t
}

// The real dentistIN wordmark (white with the orange i), read once per
// server instance. If the file is missing the card falls back to text.
let logoData: string | null | undefined
function logoSrc(): string | null {
  if (logoData === undefined) {
    try {
      logoData = 'data:image/png;base64,' + readFileSync(join(process.cwd(), 'public/brand/dentistin-logo-on-dark.png')).toString('base64')
    } catch (e) {
      console.warn('[shareCards] logo not found, using text', e)
      logoData = null
    }
  }
  return logoData
}

/** The dentistIN wordmark for a dark or blue background. size = cap height in px. */
export function Brand({ size }: { size: number }) {
  const src = logoSrc()
  const h = Math.round(size * 1.3)
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} width={h * 5} height={h} alt="dentistIN" style={{ width: h * 5, height: h }} />
  }
  return (
    <div style={{ display: 'flex', fontSize: size, fontWeight: 800, color: '#fff' }}>
      <span>dentist</span>
      <span style={{ color: '#EF8232' }}>IN</span>
    </div>
  )
}

// ── Link strip (9 Dec 2026) ────────────────────────────────────────────
// Every card ends in a blue strip with a short link and a QR code, so a
// picture forwarded on its own (WhatsApp status, Instagram story, a saved
// image) still leads back to dentistIN. Same idea as the TikTok watermark.

export interface CardLink {
  /** Printed without https://, e.g. dentistinindia.in/c/a1bab95a */
  link: string
  /** Small line above the link. */
  label: string
}

async function qrSrc(link: string): Promise<string | null> {
  try {
    return await QRCode.toDataURL(`https://${link}`, { margin: 1, width: 320, color: { dark: '#0F172A', light: '#FFFFFF' } })
  } catch {
    return null
  }
}

function LinkStrip({ link, label, qr, story }: CardLink & { qr: string | null; story: boolean }) {
  const k = story ? 1.5 : 1
  // The longest links (profiles) get smaller type so the QR always fits.
  const linkSize = story
    ? (link.length > 44 ? 19 : link.length > 26 ? 24 : 30) * k
    : (link.length > 44 ? 24 : link.length > 32 ? 30 : 32)
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24, flexShrink: 0, background: BLUE, color: '#fff', padding: `${16 * k}px ${story ? 96 : 56}px` }}>
      <div style={{ display: 'flex', flexDirection: 'column', flexShrink: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', fontSize: 20 * k, color: '#fff' }}>{label}</div>
        <div style={{ display: 'flex', fontSize: linkSize, fontWeight: 800, marginTop: 2 }}>{link}</div>
      </div>
      {qr && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={qr} width={78 * k} height={78 * k} alt="" style={{ width: 78 * k, height: 78 * k, borderRadius: 8 * k, flexShrink: 0 }} />
      )}
    </div>
  )
}

function Pill({ text, bg, color, size }: { text: string; bg: string; color: string; size: number }) {
  return (
    <div style={{ display: 'flex', fontSize: size, fontWeight: 700, background: bg, color, padding: `${size * 0.35}px ${size * 0.8}px`, borderRadius: 999 }}>
      {text}
    </div>
  )
}

function Avatar({ photo, initials, size }: { photo: string | null; initials: string; size: number }) {
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo} width={size} height={size} alt="" style={{ width: size, height: size, borderRadius: size, objectFit: 'cover', flexShrink: 0 }} />
  }
  return (
    <div style={{ display: 'flex', flexShrink: 0, width: size, height: size, borderRadius: size, background: '#FEF3C7', color: '#78350F', fontSize: size * 0.36, fontWeight: 800, alignItems: 'center', justifyContent: 'center' }}>
      {initials}
    </div>
  )
}

// Inter regular + extra bold (OFL, from @fontsource/inter), read once per
// server instance. If the files are missing the cards still render in the
// built-in font, just without bold.
type Font = { name: string; data: Buffer; weight: 400 | 800; style: 'normal' }
let fontsPromise: Promise<Font[]> | null = null
/** Inter for any next/og picture (cards, marked case photos). */
export function loadFonts(): Promise<Font[]> {
  if (!fontsPromise) {
    const dir = join(process.cwd(), 'src/assets/fonts')
    fontsPromise = Promise.all([
      readFile(join(dir, 'inter-400.woff')),
      readFile(join(dir, 'inter-800.woff')),
    ])
      .then(([regular, bold]): Font[] => [
        { name: 'Inter', data: regular, weight: 400, style: 'normal' },
        { name: 'Inter', data: bold, weight: 800, style: 'normal' },
      ])
      .catch((e) => {
        console.warn('[shareCards] fonts not found, using the default font', e)
        return []
      })
  }
  return fontsPromise
}

// The card body grows to fill what the link strip leaves. Satori fails on a
// style key set to undefined, so height is left out rather than cleared.
function withoutHeight(style: React.CSSProperties | undefined): React.CSSProperties {
  const rest = { ...(style || {}) }
  delete rest.height
  return rest
}

async function respond(el: React.ReactElement<{ style?: React.CSSProperties }>, format: CardFormat, strip?: CardLink): Promise<ImageResponse> {
  const [fonts, qr] = await Promise.all([loadFonts(), strip ? qrSrc(strip.link) : Promise.resolve(null)])
  const body = strip ? (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      {cloneElement(el, { style: { ...withoutHeight(el.props.style), flexGrow: 1, minHeight: 0, overflow: 'hidden' } })}
      <LinkStrip {...strip} qr={qr} story={format === 'story'} />
    </div>
  ) : el
  return new ImageResponse(body, {
    ...CARD_SIZE[format],
    ...(fonts.length ? { fonts } : {}),
    headers: { 'Cache-Control': CACHE },
  })
}

/** Plain brand card, used when a case or profile can't be shown. */
export function brandCard(format: CardFormat): Promise<ImageResponse> {
  const story = format === 'story'
  return respond(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: INK, color: '#fff', padding: story ? 96 : 72, justifyContent: 'center', gap: 24 }}>
      <Brand size={story ? 84 : 64} />
      <div style={{ display: 'flex', fontSize: story ? 44 : 34, color: SOFT }}>Real cases and second opinions from dentists across India</div>
    </div>,
    format,
    { link: SHORT_HOST, label: 'Free for dentists across India' },
  )
}

// ── Case card ──────────────────────────────────────────────────────────

interface ShareCase {
  /** dentistinindia.in/case/<first 8 of the case id>, see src/app/case/[code]. */
  shortLink: string
  title: string
  specialtyLabel: string | null
  city: string | null
  dentistName: string
  photo: string | null
  founding: boolean
  verified: boolean
  replies: number
}

/** Loads an approved case by readable slug or old UUID. Null if not public. */
export async function loadCaseForShare(idOrSlug: string): Promise<ShareCase | null> {
  const db = adminDb()
  const select = 'id, title, specialty, status, comment_count, dentists!dentist_id(name, city, profile_photo, created_at, is_verified)'
  type Row = {
    id: string; title: string; specialty: string; status: string; comment_count: number | null
    dentists: { name: string; city: string | null; profile_photo: string | null; created_at: string | null; is_verified: boolean | null } | null
  }
  let row: Row | null = null
  if (isCaseUuid(idOrSlug)) {
    const { data } = await db.from('cases').select(select).eq('id', idOrSlug).maybeSingle()
    row = (data as unknown as Row) || null
  } else {
    const short = shortIdFromSlug(idOrSlug)
    if (!short) return null
    const { from, to } = uuidRangeForShortId(short)
    const { data } = await db.from('cases').select(select).gte('id', from).lte('id', to).limit(20)
    const rows = (data || []) as unknown as Row[]
    row = rows.find(r => caseSlug({ id: r.id, title: r.title, city: r.dentists?.city }) === idOrSlug) || (rows.length === 1 ? rows[0] : null)
  }
  // Only approved cases get a card: a pending or rejected title never leaks.
  if (!row || row.status !== 'approved') return null
  const d = row.dentists
  return {
    shortLink: `${SHORT_HOST}/case/${row.id.replace(/-/g, '').slice(0, 8).toLowerCase()}`,
    title: row.title,
    specialtyLabel: getSpecialty(row.specialty)?.label ?? null,
    city: cityNameOf(d?.city),
    dentistName: d?.name ? drName(d.name) : 'A verified dentist',
    photo: await safePhoto(d?.profile_photo),
    founding: isFoundingDentist(d?.created_at),
    verified: !!d?.is_verified,
    replies: row.comment_count || 0,
  }
}

export function caseCard(c: ShareCase, format: CardFormat): Promise<ImageResponse> {
  const story = format === 'story'
  const k = story ? 1.5 : 1
  const sub = [c.founding ? 'Founding Dentist' : null, c.verified ? 'Registration Verified' : null].filter(Boolean).join(' · ')
  return respond(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: INK, color: '#fff', padding: story ? 96 : '44px 56px 36px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Brand size={34 * k} />
        <div style={{ display: 'flex', fontSize: 22 * k, color: SOFT }}>Clinical Case</div>
      </div>
      <div style={{ display: 'flex', gap: 12, marginTop: story ? 220 : 34 }}>
        {c.specialtyLabel && <Pill text={c.specialtyLabel} bg={BLUE} color="#fff" size={22 * k} />}
        {c.city && <Pill text={c.city} bg="#334155" color="#fff" size={22 * k} />}
      </div>
      <div style={{ display: 'flex', fontSize: (c.title.length > 70 ? 46 : 54) * k, fontWeight: 800, lineHeight: 1.15, marginTop: 22 }}>
        {clip(c.title, story ? 120 : 95)}
      </div>
      {c.replies > 0 && (
        <div style={{ display: 'flex', fontSize: 26 * k, color: SOFT, marginTop: 14 }}>
          {`${c.replies} ${c.replies === 1 ? 'reply' : 'replies'} from dentists`}
        </div>
      )}
      <div style={{ display: 'flex', flexGrow: 1 }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        <Avatar photo={c.photo} initials={initialsOf(c.dentistName)} size={76 * k} />
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 32 * k, fontWeight: 800 }}>{clip(c.dentistName, 40)}</div>
          <div style={{ display: 'flex', fontSize: 22 * k, color: SOFT, marginTop: 4 }}>{sub || 'Dentist on dentistIN'}</div>
        </div>
      </div>
    </div>,
    format,
    { link: c.shortLink, label: 'See the full case free on dentistIN' },
  )
}

// ── Profile card ───────────────────────────────────────────────────────

export interface ShareProfile {
  name: string
  headline: string
  city: string | null
  photo: string | null
  stats: Array<{ n: number; label: string }>
  badges: string[]
  slug: string
}

export function profileCard(p: ShareProfile, format: CardFormat): Promise<ImageResponse> {
  const story = format === 'story'
  const k = story ? 1.5 : 1
  // Zero counts are left off so a new dentist's card never says "0 cases".
  const stats = p.stats.filter(s => s.n > 0).slice(0, 3)
  return respond(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: INK, color: '#fff', padding: story ? 96 : '44px 56px 32px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Brand size={34 * k} />
        <div style={{ display: 'flex', fontSize: 22 * k, color: SOFT }}>Expert Profile</div>
      </div>
      <div style={{ display: 'flex', flexDirection: story ? 'column' : 'row', alignItems: story ? 'flex-start' : 'center', gap: 32, marginTop: story ? 200 : 30 }}>
        <Avatar photo={p.photo} initials={initialsOf(p.name)} size={(story ? 150 : 124) * k} />
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: (p.name.length > 24 ? 50 : 58) * k, fontWeight: 800, lineHeight: 1.1 }}>{clip(p.name, 40)}</div>
          <div style={{ display: 'flex', fontSize: 28 * k, color: SOFT, marginTop: 10 }}>
            {clip(`${p.headline}${p.city ? ' · ' + p.city : ''}`, 60)}
          </div>
        </div>
      </div>
      {stats.length > 0 && (
        <div style={{ display: 'flex', gap: 20, marginTop: story ? 40 : 26 }}>
          {stats.map(s => (
            <div key={s.label} style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, flexBasis: 0, background: PANEL, borderRadius: 20, padding: `${(story ? 20 : 14) * k}px ${24 * k}px` }}>
              <div style={{ display: 'flex', fontSize: (story ? 48 : 42) * k, fontWeight: 800 }}>{String(s.n)}</div>
              <div style={{ display: 'flex', fontSize: 22 * k, color: SOFT }}>{s.label}</div>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', flexGrow: 1 }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 12 }}>
          {p.badges.slice(0, 2).map(b => (
            <Pill key={b} text={b} bg={b === 'Founding Dentist' ? '#FEF3C7' : '#ECFDF5'} color={b === 'Founding Dentist' ? '#78350F' : '#065F46'} size={22 * k} />
          ))}
        </div>
      </div>
    </div>,
    format,
    { link: `${SHORT_HOST}/professional/${p.slug}`, label: 'See the full profile on dentistIN' },
  )
}

// ── Helpers ────────────────────────────────────────────────────────────

/**
 * Fetches a profile photo and returns it as a data URL, or null. The card
 * renderer fails outright on a broken or unsupported image, so anything
 * that isn't a small PNG or JPEG falls back to initials.
 */
export async function safePhoto(url: string | null | undefined): Promise<string | null> {
  if (!url || !/^https:\/\//i.test(url)) return null
  // Cloudinary uploads can be WebP, which the renderer can't read: ask for
  // a small square JPEG instead.
  if (url.includes('res.cloudinary.com/') && url.includes('/image/upload/')) {
    url = url.replace('/image/upload/', '/image/upload/f_jpg,q_80,w_320,h_320,c_fill,g_face/')
  }
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) })
    if (!res.ok) return null
    const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
    if (type !== 'image/jpeg' && type !== 'image/png') return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length > 3_000_000) return null
    return `data:${type};base64,${buf.toString('base64')}`
  } catch {
    return null
  }
}

// ── Invite card ────────────────────────────────────────────────────────

export function inviteCard(p: { name: string; photo: string | null; line: string | null; code: string }, format: CardFormat): Promise<ImageResponse> {
  const story = format === 'story'
  const k = story ? 1.5 : 1
  return respond(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: INK, color: '#fff', padding: story ? 96 : '48px 56px 36px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Brand size={34 * k} />
        <div style={{ display: 'flex', fontSize: 22 * k, color: '#fff', fontWeight: 800 }}>YOU&apos;RE INVITED</div>
      </div>
      <div style={{ display: 'flex', flexDirection: story ? 'column' : 'row', alignItems: story ? 'flex-start' : 'center', gap: 32, marginTop: story ? 220 : 40 }}>
        <Avatar photo={p.photo} initials={initialsOf(p.name)} size={130 * k} />
        <div style={{ display: 'flex', flexDirection: 'column', flexShrink: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', fontSize: (story ? 54 : 46) * k, fontWeight: 800, lineHeight: 1.15 }}>{clip(`${p.name} invited you to dentistIN`, 70)}</div>
          {p.line && <div style={{ display: 'flex', fontSize: 26 * k, color: SOFT, marginTop: 12 }}>{clip(p.line, 60)}</div>}
        </div>
      </div>
      <div style={{ display: 'flex', flexGrow: 1 }} />
      <div style={{ display: 'flex', fontSize: 28 * k, color: SOFT }}>Real cases and second opinions from dentists across India. Free.</div>
    </div>,
    format,
    { link: `${SHORT_HOST}/invite/${p.code}`, label: 'Join free' },
  )
}

// ── Ask DentistIn answer card (1 Dec 2026) ────────────────────────────
// The question, the one-line research answer and the source count, plus
// who shared it (their verified badge if we checked their registration).
// Questions can't carry patient details: /api/ask refuses phone numbers,
// emails and ID numbers, and the AI refuses patient-identifying questions.

function clipWords(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max - 1)
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)).replace(/[,;:.\s]+$/, '') + '…'
}

export interface ShareAsk {
  question: string
  short: string
  sources: number
  answered: boolean
  sharer: { name: string; photo: string | null; verified: boolean } | null
}

export async function loadAskForShare(id: string, byCode: string | null): Promise<ShareAsk | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const db = adminDb()
  const { data: row } = await db.from('ask_questions').select('question, status, answer, source_count').eq('id', id).maybeSingle()
  if (!row || (row.status !== 'answered' && row.status !== 'no_evidence')) return null
  let sharer: ShareAsk['sharer'] = null
  if (byCode && /^[A-Z0-9]{4,12}$/.test(byCode)) {
    const { data: d } = await db.from('dentists').select('name, profile_photo, is_verified, is_active').eq('invite_code', byCode).maybeSingle()
    if (d && (d as any).is_active !== false) {
      sharer = { name: drName((d as any).name), photo: await safePhoto((d as any).profile_photo), verified: !!(d as any).is_verified }
    }
  }
  const a = (row.answer || {}) as { short?: string }
  return {
    question: String(row.question || ''),
    short: row.status === 'answered' ? String(a.short || '') : '',
    sources: Number(row.source_count) || 0,
    answered: row.status === 'answered',
    sharer,
  }
}

export function askCard(c: ShareAsk, format: CardFormat): Promise<ImageResponse> {
  const story = format === 'story'
  const k = story ? 1.5 : 1
  const answer = c.answered ? c.short : 'No strong evidence found. Colleagues weigh in instead.'
  return respond(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: INK, color: '#fff', padding: story ? 96 : '40px 56px 28px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Brand size={32 * k} />
        <Pill text="Ask dentistIN" bg={BLUE} color="#fff" size={20 * k} />
      </div>
      <div style={{ display: 'flex', fontSize: (c.question.length > 90 ? 38 : 46) * k, fontWeight: 800, lineHeight: 1.18, marginTop: story ? 200 : 24 }}>
        {clip(c.question, story ? 160 : 120)}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', background: PANEL, borderRadius: 18, padding: `${18 * k}px ${24 * k}px`, marginTop: 20 * k, borderLeft: `${6 * k}px solid ${BLUE}` }}>
        <div style={{ display: 'flex', fontSize: 18 * k, color: SOFT, fontWeight: 800 }}>{c.answered ? `RESEARCH ANSWER · ${c.sources} PUBMED SOURCE${c.sources === 1 ? '' : 'S'}` : 'RESEARCH ANSWER'}</div>
        <div style={{ display: 'flex', fontSize: 26 * k, lineHeight: 1.35, marginTop: 8 }}>{clipWords(answer, story ? 280 : 130)}</div>
      </div>
      <div style={{ display: 'flex', flexGrow: 1 }} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20 }}>
        {c.sharer ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <Avatar photo={c.sharer.photo} initials={initialsOf(c.sharer.name)} size={64 * k} />
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', fontSize: 26 * k, fontWeight: 800 }}>{clip(`Shared by ${c.sharer.name}`, 40)}</div>
              {c.sharer.verified ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 * k, fontSize: 20 * k, color: '#fff', marginTop: 4 }}>
                  <svg width={22 * k} height={22 * k} viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill={BLUE} /><path d="M6.5 12.5l3.5 3.5 7.5-8" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  <span>Verified Dentist</span>
                </div>
              ) : (
                <div style={{ display: 'flex', fontSize: 20 * k, color: SOFT, marginTop: 2 }}>Dentist on dentistIN</div>
              )}
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', fontSize: 22 * k, color: SOFT }}>Cited Answers for Verified Dentists</div>
        )}
      </div>
    </div>,
    format,
    { link: `${SHORT_HOST}/ask`, label: 'Ask your own question free' },
  )
}

// ── Year in Review card (6 Dec 2026) ───────────────────────────────────

export interface ShareYear {
  name: string
  photo: string | null
  year: number
  firstYear: boolean
  /** Biggest numbers first, zeros already left out; empty = no numbers. */
  stats: Array<{ n: number; label: string }>
  slug: string
}

export function yearCard(p: ShareYear, format: CardFormat): Promise<ImageResponse> {
  const story = format === 'story'
  const k = story ? 1.5 : 1
  const stats = p.stats.slice(0, story ? 4 : 3)
  return respond(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: INK, color: '#fff', padding: story ? 96 : '44px 56px 32px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Brand size={32 * k} />
        <Pill text={`My ${p.year}`} bg="#FEF3C7" color="#78350F" size={24 * k} />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 28, marginTop: story ? 160 : 26 }}>
        <Avatar photo={p.photo} initials={initialsOf(p.name)} size={(story ? 120 : 104) * k} />
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 26 * k, color: '#EF8232', fontWeight: 800 }}>
            {p.firstYear ? `My first year on dentistIN` : `My ${p.year} on dentistIN`}
          </div>
          <div style={{ display: 'flex', fontSize: (p.name.length > 24 ? 46 : 54) * k, fontWeight: 800, lineHeight: 1.1, marginTop: 6 }}>{clip(p.name, 40)}</div>
        </div>
      </div>
      {stats.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: story ? 'column' : 'row', gap: 20, marginTop: story ? 80 : 28 }}>
          {stats.map(s => (
            <div key={s.label} style={{ display: 'flex', flexDirection: 'column', flexGrow: story ? 0 : 1, flexBasis: story ? 'auto' : 0, flexShrink: 0, background: PANEL, borderRadius: 20, padding: `${(story ? 20 : 14) * k}px ${24 * k}px` }}>
              <div style={{ display: 'flex', fontSize: (story ? 56 : 48) * k, fontWeight: 800, color: '#fff' }}>{String(s.n)}</div>
              <div style={{ display: 'flex', fontSize: 22 * k, color: SOFT }}>{s.label}</div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ display: 'flex', fontSize: 34 * k, color: SOFT, marginTop: 40 }}>Learning and sharing with dentists across India</div>
      )}
    </div>,
    format,
    { link: `${SHORT_HOST}/year/${p.slug}`, label: 'See my year on dentistIN' },
  )
}

// ── Contest rank card (5 Dec 2026) ───────────────────────────────────
// "Ranked #3 in Endo, All India" for WhatsApp status and Instagram stories.
// Same privacy rule as the case card: the dentist's own profile photo and
// the entry title only, never a case photo or the contest photo.

export interface ShareContestRank {
  typeName: string; monthLabel: string; trackLabel: string
  rank: number; total: number; likes: number
  stage: 'entered' | 'ranked' | 'winner' | 'final'
  title: string; name: string; cityName: string | null; photo: string | null; verified: boolean
}

export function contestRankCard(c: ShareContestRank, format: CardFormat): Promise<ImageResponse> {
  const story = format === 'story'
  const k = story ? 1.5 : 1
  const GOLD = '#EF8232'
  const kicker = c.stage === 'winner' ? 'POPULAR WINNER' : c.stage === 'entered' ? 'I HAVE ENTERED' : c.stage === 'final' ? 'FINISHED' : 'RANKED'
  const big = c.stage === 'entered' ? c.typeName : `#${c.rank}`
  const line = c.stage === 'entered' ? c.trackLabel : `in ${c.trackLabel}`
  const foot = c.stage === 'entered'
    ? 'Just entered. Every verified like counts.'
    : `${c.likes} verified ${c.likes === 1 ? 'like' : 'likes'} · ${c.total} ${c.total === 1 ? 'entry' : 'entries'}`
  return respond(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: INK, color: '#fff', padding: story ? 96 : '40px 56px 28px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Brand size={34 * k} />
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', fontSize: 22 * k, color: SOFT, marginLeft: 24 }}>
          <span>{c.typeName}</span>
          <span>{c.monthLabel}</span>
        </div>
      </div>
      <div style={{ display: 'flex', fontSize: 30 * k, color: GOLD, fontWeight: 800, marginTop: story ? 240 : 24, letterSpacing: 2 }}>{kicker}</div>
      <div style={{ display: 'flex', fontSize: (c.stage === 'entered' ? 66 : story ? 150 : 110) * k, fontWeight: 800, lineHeight: 1.05, marginTop: 6 }}>{clip(big, 30)}</div>
      <div style={{ display: 'flex', fontSize: (story ? 46 : 40) * k, fontWeight: 800, marginTop: 4 }}>{clip(line, 40)}</div>
      <div style={{ display: 'flex', fontSize: 26 * k, color: SOFT, marginTop: story ? 20 : 12 }}>{clip(`“${c.title}”`, story ? 110 : 80)}</div>
      <div style={{ display: 'flex', flexGrow: 1 }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        <Avatar photo={c.photo} initials={initialsOf(c.name)} size={(story ? 84 : 64) * k} />
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 32 * k, fontWeight: 800 }}>{clip(c.name, 40)}</div>
          <div style={{ display: 'flex', fontSize: 22 * k, color: SOFT, marginTop: 4 }}>{[c.cityName, c.verified ? 'Verified Dentist' : null].filter(Boolean).join(' · ') || 'dentistinindia.in'}</div>
        </div>
      </div>
      <div style={{ display: 'flex', borderTop: '2px solid rgba(255,255,255,0.25)', paddingTop: (story ? 18 : 12) * k, marginTop: (story ? 28 : 16) * k, fontSize: 22 * k, color: SOFT }}>
        <span>{foot}</span>
      </div>
    </div>,
    format,
    { link: `${SHORT_HOST}/contests`, label: 'Verified dentists: like it on dentistIN' },
  )
}
