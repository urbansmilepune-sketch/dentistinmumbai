import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import CommunityCardView from '@/components/national/communities/CommunityCardView'
import { c } from '@/components/national/communities/styles'
import { getViewerDentist, isNationalRequest } from '@/lib/national'
import { canStart, communitiesEnabled, communitiesReady, myCommunities, suggestedCommunities } from '@/lib/communities'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Communities | DentistIn India' }, robots: { index: false, follow: false } }

// /communities: my communities (with new-post counts) and suggestions by
// city, college and people you follow (6 Dec 2026, mockup screen 1).
export default async function CommunitiesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  if (!(await isNationalRequest()) || !communitiesEnabled()) notFound()
  const sp = await searchParams
  const q = typeof sp.q === 'string' ? sp.q.slice(0, 60) : ''
  const viewer = await getViewerDentist()
  const ready = await communitiesReady()
  const [mine, suggested, start] = ready ? await Promise.all([
    viewer ? myCommunities(viewer.id) : Promise.resolve([]),
    suggestedCommunities(viewer ? { id: viewer.id, city: viewer.city } : null, q || null),
    viewer ? canStart(viewer.id) : Promise.resolve({ ok: false, reason: null as string | null }),
  ]) : [[], [], { ok: false, reason: null as string | null }]

  return (
    <NationalShell badge="Communities">
      <main style={{ maxWidth: 760, margin: '0 auto', padding: '24px 16px 64px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: '0 0 6px', fontSize: 28, fontWeight: 800, color: '#0F1923', fontFamily: 'var(--font-heading)' }}>Communities</h1>
            <p style={{ margin: 0, fontSize: 15, color: '#475569', lineHeight: 1.55 }}>Study clubs, college batches and city groups run by dentists. Cases and questions stay searchable, and only verified dentists and students are inside.</p>
          </div>
          {viewer && start.ok && <Link href="/communities/new" style={c.btn}>+ Start One</Link>}
        </div>
        {!ready && <p style={{ ...c.card, margin: 0 }}>Communities open soon.</p>}
        {viewer && !start.ok && start.reason && mine.length === 0 && (
          <p style={{ margin: 0, fontSize: 13.5, color: '#475569', background: '#F4F7FB', borderRadius: 10, padding: '10px 12px' }}>{start.reason}</p>
        )}

        <form action="/communities" style={{ display: 'flex', gap: 8 }}>
          <label htmlFor="cm-q" style={{ position: 'absolute', left: -9999 }}>Search communities</label>
          <input id="cm-q" name="q" defaultValue={q} placeholder="Search communities, cities, colleges" style={{ ...c.input, flex: 1 }} />
          <button type="submit" style={c.btn}>Search</button>
        </form>

        {mine.length > 0 && !q && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ margin: 0, ...c.section }}>My Communities</h2>
            {mine.map(card => <CommunityCardView key={card.id} card={card} signedIn={!!viewer} />)}
          </section>
        )}

        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ margin: 0, ...c.section }}>{q ? `Results For "${q}"` : 'Suggested For You'}</h2>
          {!q && viewer && <p style={{ margin: '-4px 0 0', ...c.muted }}>Based on your city, your college and the dentists you follow</p>}
          {ready && suggested.length === 0 && (
            <div style={{ ...c.card, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <b style={{ fontSize: 15 }}>{q ? 'No community matches that.' : 'No communities to suggest yet.'}</b>
              <span style={{ fontSize: 14, color: '#475569' }}>Run a study club or an alumni WhatsApp group? Start it here and bring your members with one link.</span>
            </div>
          )}
          {suggested.map(card => <CommunityCardView key={card.id} card={card} signedIn={!!viewer} />)}
        </section>
        {!viewer && (
          <p style={{ margin: 0, fontSize: 14, color: '#475569' }}>
            <Link href="/for-dentists/login?next=/communities" style={{ color: '#1877F2', fontWeight: 700 }}>Sign in</Link> to see your communities and join new ones.
          </p>
        )}
      </main>
    </NationalShell>
  )
}
