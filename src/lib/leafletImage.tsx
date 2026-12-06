// Draws a patient leaflet as a PNG (6 Dec 2026). Used by
// /api/dentist/leaflets/image. Satori: every div with more than one child
// needs display: flex.
import { ImageResponse } from 'next/og'
import type { LeafletText } from '@/lib/leaflets'
import { loadFonts } from '@/lib/shareCards'
import { logoDataUri, type LeafletClinic } from '@/lib/leafletsServer'

const W = 1080
const PAD = 72
const INK = '#0F1923'
const BLUE = '#0B6FB8'

function lines(text: string, size: number, width: number): number {
  const perLine = Math.max(10, Math.floor(width / (size * 0.52)))
  return Math.max(1, Math.ceil(text.length / perLine))
}

export async function leafletImage(t: LeafletText, info: LeafletClinic): Promise<ImageResponse> {
  const [logo, fonts] = await Promise.all([logoDataUri(info.logo), loadFonts()])

  const body = 34, inner = W - PAD * 2
  const pointsH = t.points.reduce((h, p) => h + lines(p, body, inner - 70) * body * 1.4 + 22, 0)
  const H = Math.round(250 + lines(t.title, 60, inner) * 74 + (t.intro ? lines(t.intro, body, inner) * body * 1.45 + 30 : 0) + pointsH
    + (t.call ? lines(t.call, 30, inner - 60) * 42 + 90 : 0) + 190)

  const el = (
    <div style={{ width: W, height: H, display: 'flex', flexDirection: 'column', background: '#fff', fontFamily: 'Inter', color: INK }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 28, padding: `40px ${PAD}px`, background: '#EFF6FF', borderBottom: `6px solid ${BLUE}` }}>
        {logo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={logo} width={120} height={120} style={{ objectFit: 'contain', borderRadius: 16, background: '#fff' }} alt="" />
          : <div style={{ display: 'flex', width: 120, height: 120, borderRadius: 60, background: BLUE, color: '#fff', fontSize: 56, fontWeight: 800, alignItems: 'center', justifyContent: 'center' }}>{info.name.replace(/^Dr\.?\s*/i, '').slice(0, 1).toUpperCase()}</div>}
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
          <div style={{ display: 'flex', fontSize: 44, fontWeight: 800 }}>{info.name}</div>
          {info.doctor && <div style={{ display: 'flex', fontSize: 30, color: '#334155', marginTop: 6 }}>{info.doctor}</div>}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', padding: `48px ${PAD}px 0`, flex: 1 }}>
        <div style={{ display: 'flex', fontSize: 60, fontWeight: 800, lineHeight: 1.2 }}>{t.title}</div>
        {t.intro && <div style={{ display: 'flex', fontSize: body, color: '#475569', marginTop: 18, lineHeight: 1.45 }}>{t.intro}</div>}
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 36, gap: 22 }}>
          {t.points.map((p, i) => (
            <div key={i} style={{ display: 'flex', gap: 22, alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', flex: 'none', width: 48, height: 48, borderRadius: 24, background: BLUE, color: '#fff', fontSize: 26, fontWeight: 800, alignItems: 'center', justifyContent: 'center' }}>{i + 1}</div>
              <div style={{ display: 'flex', flex: 1, fontSize: body, lineHeight: 1.4 }}>{p}</div>
            </div>
          ))}
        </div>
        {t.call && (
          <div style={{ display: 'flex', marginTop: 40, padding: '26px 30px', background: '#FFFBEB', border: '3px solid #FCD34D', borderRadius: 20, fontSize: 30, fontWeight: 800, color: '#78350F', lineHeight: 1.4 }}>{t.call}</div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', padding: `30px ${PAD}px 40px`, marginTop: 40, borderTop: '2px solid #E2E8F0' }}>
        {info.phone && <div style={{ display: 'flex', fontSize: 34, fontWeight: 800, color: BLUE }}>{`Call or WhatsApp: ${info.phone}`}</div>}
        {info.address && <div style={{ display: 'flex', fontSize: 26, color: '#64748B', marginTop: 8 }}>{info.address.slice(0, 120)}</div>}
      </div>
    </div>
  )
  return new ImageResponse(el, {
    width: W, height: H,
    ...(fonts.length ? { fonts } : {}),
    headers: { 'Cache-Control': 'private, no-store' },
  })
}
