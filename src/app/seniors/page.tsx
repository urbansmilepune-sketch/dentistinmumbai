import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect, notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import Avatar from '@/components/national/home/Avatar'
import FollowButton from '@/components/national/FollowButton'
import { adminDb, getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { loadSeniors, loadSeniorCases } from '@/lib/seniors'

// dentistinindia.in/seniors (6 Dec 2026, features dentists will love, round
// 2): the senior dentists the team invited, and their newest cases.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Our Seniors | DentistIn India' }, robots: { index: false, follow: false } }

export default async function SeniorsPage() {
  if (!(await isNationalRequest())) redirect('/api/auth/india-handoff?next=home')
  const viewer = await getViewerDentist()
  if (!viewer) redirect('/for-dentists/login?next=%2Fseniors')
  if (!viewer.is_active) notFound()
  const db = adminDb()
  const [{ enabled, seniors }, cases] = await Promise.all([loadSeniors(db), loadSeniorCases({ limit: 12, days: 120 }, db)])
  const { data: f } = seniors.length
    ? await db.from('dentist_follows').select('following_id').eq('follower_id', viewer.id).in('following_id', seniors.map(s => s.id))
    : { data: [] }
  const following = new Set(((f || []) as Array<{ following_id: string }>).map(r => r.following_id))

  return (
    <NationalShell>
      <main style={{ maxWidth: 720, margin: '0 auto', padding: '20px 16px 64px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <h1 style={{ ...ui.h1, fontSize: 24, margin: 0 }}>Our Seniors</h1>
          <p style={{ ...ui.sub, fontSize: 14 }}>Senior dentists who share a case with the community every month. Follow them, learn from their cases and ask in the replies.</p>
        </div>
        {!enabled || seniors.length === 0 ? (
          <div style={{ ...ui.card, fontSize: 14, color: '#475569', lineHeight: 1.6 }}>Our first seniors join soon. Their cases will show here.</div>
        ) : (
          <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 2 }}>
            {seniors.map((s, i) => (
              <div key={s.id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '10px 0', borderTop: i ? '1px solid #F1F5F9' : 'none' }}>
                <Link href={`/professional/${s.slug}`} style={{ display: 'inline-flex' }} aria-label={s.name}><Avatar name={s.name} photo={s.photo} size={46} /></Link>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Link href={`/professional/${s.slug}`} style={{ display: 'block', fontSize: 15, fontWeight: 700, color: '#0F1923', textDecoration: 'none' }}>{s.name}</Link>
                  <span style={{ display: 'block', fontSize: 12.5, color: '#64748B' }}>{s.line}</span>
                </div>
                {s.id !== viewer.id && <FollowButton slug={s.slug} initialFollowing={following.has(s.id)} compact />}
              </div>
            ))}
          </section>
        )}
        {cases.length > 0 && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2 style={{ ...ui.h2, margin: 0 }}>Their Newest Cases</h2>
            {cases.map(c => (
              <Link key={c.id} href={c.href} style={{ ...ui.card, display: 'flex', gap: 12, alignItems: 'center', textDecoration: 'none', color: '#0F1923' }}>
                <Avatar name={c.senior.name} photo={c.senior.photo} size={38} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 15, fontWeight: 700 }}>{c.title}</span>
                  <span style={{ display: 'block', fontSize: 12.5, color: '#64748B' }}>{c.senior.name}{c.specialty ? ` · ${c.specialty}` : ''} · {c.replies} repl{c.replies === 1 ? 'y' : 'ies'}</span>
                </span>
              </Link>
            ))}
          </section>
        )}
      </main>
    </NationalShell>
  )
}
