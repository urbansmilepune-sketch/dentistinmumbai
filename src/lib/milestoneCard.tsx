// Milestone status card picture (6 Dec 2026), drawn by next/og like the
// other share cards (every <div> with more than one child needs display:
// flex). Kept apart from shareCards.tsx so other work on that file doesn't
// clash. Deep Blue #0B6FB8, made to sit on a WhatsApp status or Instagram
// story, with the clinic's booking link at the bottom.

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { CARD_SIZE, type CardFormat } from '@/lib/shareCards'
import { initialsOf } from '@/lib/national'

const BLUE = '#0B6FB8'
const GOLD = '#FFD27A'
const SOFT = '#CFE4F6'

type Font = { name: string; data: Buffer; weight: 400 | 800; style: 'normal' }
let fontsPromise: Promise<Font[]> | null = null
function loadFonts(): Promise<Font[]> {
  if (!fontsPromise) {
    const dir = join(process.cwd(), 'src/assets/fonts')
    fontsPromise = Promise.all([readFile(join(dir, 'inter-400.woff')), readFile(join(dir, 'inter-800.woff'))])
      .then(([regular, bold]): Font[] => [
        { name: 'Inter', data: regular, weight: 400, style: 'normal' },
        { name: 'Inter', data: bold, weight: 800, style: 'normal' },
      ])
      .catch(() => [])
  }
  return fontsPromise
}

function clip(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t
}

export interface ShareMilestone {
  years: number | null
  title: string
  name: string
  photo: string | null
  /** "Smile Studio · Pune" */
  place: string
  /** Shown at the bottom without https:// */
  link: string
  /** True when the link books an appointment. */
  book: boolean
}

export async function milestoneCard(p: ShareMilestone, format: CardFormat): Promise<ImageResponse> {
  const story = format === 'story'
  const k = story ? 1.6 : 1
  const fonts = await loadFonts()
  const avatar = p.photo
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={p.photo} width={88 * k} height={88 * k} alt="" style={{ width: 88 * k, height: 88 * k, borderRadius: 88 * k, objectFit: 'cover', border: `4px solid ${GOLD}` }} />
    : <div style={{ display: 'flex', width: 88 * k, height: 88 * k, borderRadius: 88 * k, background: '#fff', color: BLUE, fontSize: 32 * k, fontWeight: 800, alignItems: 'center', justifyContent: 'center' }}>{initialsOf(p.name)}</div>
  return new ImageResponse(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: BLUE, color: '#fff', padding: story ? 96 : 56, position: 'relative' }}>
      <div style={{ display: 'flex', position: 'absolute', width: 520 * k, height: 520 * k, borderRadius: 520 * k, border: `${70 * k}px solid #1580CC`, top: -260 * k, right: -240 * k }} />
      <div style={{ display: 'flex', fontSize: 30 * k, fontWeight: 800 }}>DentistIn</div>
      <div style={{ display: 'flex', flexGrow: 1 }} />
      <div style={{ display: 'flex', flexDirection: story ? 'column' : 'row', alignItems: story ? 'center' : 'flex-end', gap: story ? 24 : 40, textAlign: story ? 'center' : 'left' }}>
        {p.years ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: story ? 'center' : 'flex-start' }}>
            <div style={{ display: 'flex', fontSize: 22 * k, fontWeight: 800, letterSpacing: 4, color: GOLD }}>CELEBRATING</div>
            <div style={{ display: 'flex', fontSize: 190 * k, fontWeight: 800, lineHeight: 1 }}>{String(p.years)}</div>
            <div style={{ display: 'flex', fontSize: 34 * k, fontWeight: 800 }}>{p.years === 1 ? 'Year' : 'Years'}</div>
          </div>
        ) : null}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: story ? 'center' : 'flex-start', gap: 14, flexShrink: 1 }}>
          <div style={{ display: 'flex', fontSize: (p.title.length > 34 ? 40 : 48) * k, fontWeight: 800, lineHeight: 1.15, maxWidth: story ? 860 : 700 }}>{clip(p.title, 60)}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: 10 }}>
            {avatar}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', fontSize: 30 * k, fontWeight: 800 }}>{clip(p.name, 36)}</div>
              {p.place ? <div style={{ display: 'flex', fontSize: 24 * k, color: SOFT }}>{clip(p.place, 44)}</div> : null}
            </div>
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', flexGrow: 1 }} />
      <div style={{ display: 'flex', alignSelf: story ? 'center' : 'flex-start', background: '#fff', color: BLUE, borderRadius: 16, padding: `${12 * k}px ${20 * k}px`, fontSize: 24 * k, fontWeight: 800 }}>
        {p.book ? `Book: ${clip(p.link, 52)}` : clip(p.link, 60)}
      </div>
    </div>,
    { ...CARD_SIZE[format], ...(fonts.length ? { fonts } : {}), headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800' } },
  )
}
