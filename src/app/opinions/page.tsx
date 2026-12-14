import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { loadAskedOfMe } from '@/lib/opinions'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Opinions asked of you | Dentist In India' }, robots: { index: false, follow: false } }

// /opinions — colleagues who asked this dentist for an opinion (last 14
// days). The "asked for your opinion" alert links here.
export default async function OpinionsPage() {
  if (!(await isNationalRequest())) notFound()
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next="/opinions" title="Opinions Colleagues Asked of You" />
  const rows = await loadAskedOfMe(viewer.id)
  return (
    <NationalShell badge="Opinions">
      <main style={{ ...ui.page, maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h1 style={ui.h1}>Colleagues Asked for Your Opinion</h1>
        {rows.length === 0 && <p style={ui.sub}>Nothing waiting. When a colleague asks you about a case, it shows here and on WhatsApp.</p>}
        {rows.map(r => (
          <Link key={r.token} href={`/opinion/${r.token}`} style={{ ...ui.card, padding: 14, textDecoration: 'none', color: '#0F1923', display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <span style={{ minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 13, color: '#475569' }}>{r.asker} asked</span>
              <span style={{ display: 'block', fontSize: 15, fontWeight: 700 }}>{r.topic}</span>
            </span>
            <span style={{ fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', color: r.repliedAt ? '#166534' : '#1D4ED8' }}>{r.repliedAt ? 'Replied ✓' : 'Reply →'}</span>
          </Link>
        ))}
      </main>
    </NationalShell>
  )
}
