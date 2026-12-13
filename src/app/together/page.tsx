import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { communitiesEnabled } from '@/lib/communities'
import { mdsLive } from '@/lib/mdsDaily'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Together | DentistIn India' }, robots: { index: false, follow: false } }

// /together (7 Dec 2026): every "dentists helping dentists" feature in one
// list, the same as the app's Together screen.
export default async function TogetherPage() {
  if (!(await isNationalRequest())) notFound()
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next="/together" title="Together" />
  const items = [
    { href: '/brief', icon: '☕', title: '2-Minute Brief', line: 'One case, one tip and one question a day' },
    ...(communitiesEnabled() ? [{ href: '/communities', icon: '👥', title: 'Communities', line: 'Study clubs, batches and city groups' }] : []),
    ...((await mdsLive()) ? [{ href: '/mds', icon: '📝', title: 'Daily MDS Questions', line: '2 questions a day and a Weekly Case' }] : []),
    { href: '/milestones', icon: '🎉', title: 'Milestones', line: 'Birthdays, clinic anniversaries and career firsts' },
    { href: '/case-night', icon: '🌙', title: 'Case Night', line: 'One case, one senior, every Thursday 9 PM' },
    { href: '/seniors', icon: '🎓', title: 'Our Seniors', line: 'Experienced dentists who share a case every month' },
    { href: '/mentors', icon: '🧭', title: 'Find a Mentor', line: 'Find a senior to ask, or become one' },
    { href: '/batch', icon: '🏫', title: 'My Batch', line: 'Find your batchmates and tag the teacher who trained you' },
    { href: '/boards', icon: '🏆', title: 'Top Helpers', line: 'Dentists whose answers helped the most' },
    { href: '/corner', icon: '💬', title: 'Ask Anonymously', line: 'Honest questions, no name. Real dentists answer' },
    { href: '/help', icon: '🤝', title: 'Help in a Crisis', line: 'Borrow equipment or get a day covered' },
    { href: '/year', icon: '📅', title: 'Year in Review', line: 'Your year on DentistIn, ready to share' },
  ]
  return (
    <NationalShell badge="Together">
      <main style={{ ...ui.page, maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h1 style={ui.h1}>Together</h1>
        <p style={ui.sub}>Dentists helping dentists: learn, celebrate and grow with colleagues across India.</p>
        <section style={{ ...ui.card, padding: '4px 16px' }}>
          {items.map((x, i) => (
            <Link key={x.href} href={x.href} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '12px 0', borderTop: i ? '1px solid #F1F5F9' : 'none', textDecoration: 'none', color: '#0F1923' }}>
              <span aria-hidden="true" style={{ fontSize: 22, width: 28, textAlign: 'center' }}>{x.icon}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 15, fontWeight: 700 }}>{x.title}</span>
                <span style={{ display: 'block', fontSize: 13, color: '#64748B' }}>{x.line}</span>
              </span>
              <span aria-hidden="true" style={{ color: '#94A3B8' }}>›</span>
            </Link>
          ))}
        </section>
      </main>
    </NationalShell>
  )
}
