import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import CommunityForm from '@/components/national/communities/CommunityForm'
import { c } from '@/components/national/communities/styles'
import { getViewerDentist, isNationalRequest } from '@/lib/national'
import { COMMUNITY_KINDS, DEFAULT_RULES, PRIVACY_OPTIONS, canStart, communitiesEnabled } from '@/lib/communities'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Start A Community | DentistIn India' }, robots: { index: false, follow: false } }

// /communities/new: verified dentists start a community (up to 2 each).
export default async function NewCommunityPage() {
  if (!(await isNationalRequest()) || !communitiesEnabled()) notFound()
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next="/communities/new" title="Communities are for dentists" />
  const start = await canStart(viewer.id)
  return (
    <NationalShell badge="Communities">
      <main style={{ maxWidth: 600, margin: '0 auto', padding: '24px 16px 64px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: '#0F1923', fontFamily: 'var(--font-heading)' }}>Start A Community</h1>
        {start.ok ? (
          <CommunityForm
            kinds={COMMUNITY_KINDS.map(k => ({ slug: k.slug, label: k.label }))}
            privacy={PRIVACY_OPTIONS.map(p => ({ slug: p.slug, label: p.label, line: p.line }))}
            city={viewer.city} defaultRules={DEFAULT_RULES}
          />
        ) : (
          <div style={{ ...c.card, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, fontSize: 15, color: '#334155', lineHeight: 1.55 }}>{start.reason}</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Link href="/communities" style={c.btnGhost}>Find A Community To Join</Link>
            </div>
          </div>
        )}
      </main>
    </NationalShell>
  )
}
