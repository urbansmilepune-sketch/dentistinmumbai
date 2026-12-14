import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect, notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import Avatar from '@/components/national/home/Avatar'
import CaseNightCard from '@/components/national/love2/CaseNightCard'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { loadNextNight, loadPastNights, nightWhen } from '@/lib/caseNights'

// dentistinindia.in/case-night (6 Dec 2026, features dentists will love,
// round 2): one case, one senior, one evening a week. See src/lib/caseNights.ts.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Case Night | DentistIn India' }, robots: { index: false, follow: false } }

export default async function CaseNightPage() {
  if (!(await isNationalRequest())) redirect('/api/auth/india-handoff?next=home')
  const viewer = await getViewerDentist()
  if (!viewer) redirect('/for-dentists/login?next=%2Fcase-night')
  if (!viewer.is_active) notFound()
  const [{ enabled, night }, past] = await Promise.all([loadNextNight(viewer.id), loadPastNights(8)])

  return (
    <NationalShell>
      <main style={{ maxWidth: 720, margin: '0 auto', padding: '20px 16px 64px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <h1 style={{ ...ui.h1, fontSize: 24, margin: 0 }}>Case Night</h1>
          <p style={{ ...ui.sub, fontSize: 14, lineHeight: 1.6 }}>
            Every week, one evening, one case, one senior dentist, about 30 minutes. Read the case before, then join the replies at the time: ask, suggest and learn together. Tap Remind Me and your phone gets an alert 10 minutes before.
          </p>
        </div>
        {night ? <CaseNightCard night={night} big /> : (
          <div style={{ ...ui.card, fontSize: 14, color: '#475569', lineHeight: 1.6 }}>
            {enabled ? 'The next Case Night will be announced here soon.' : 'Case Night starts soon. Please check back in a few days.'}
          </div>
        )}
        {past.length > 0 && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2 style={{ ...ui.h2, margin: 0 }}>Past Case Nights</h2>
            {past.map(n => (
              <Link key={n.id} href={n.caseHref} style={{ ...ui.card, display: 'flex', gap: 12, alignItems: 'center', textDecoration: 'none', color: '#0F1923' }}>
                <Avatar name={n.host.name} photo={n.host.photo} size={38} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 15, fontWeight: 700 }}>{n.caseTitle}</span>
                  <span style={{ display: 'block', fontSize: 12.5, color: '#64748B' }}>{nightWhen(n.startsAt)} · {n.host.name} · {n.replies} repl{n.replies === 1 ? 'y' : 'ies'}</span>
                </span>
              </Link>
            ))}
          </section>
        )}
      </main>
    </NationalShell>
  )
}
