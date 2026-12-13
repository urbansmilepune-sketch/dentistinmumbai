import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import EnterForm from '@/components/national/contests/EnterForm'
import { adminDb, getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { contestsEnabled, contestTypes, currentContest, eligibilityOf, enterableCases, entryOpenness, GENDERS, monthLabel, weekName } from '@/lib/contests'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Enter a contest | DentistIn India' }, robots: { index: false, follow: false } }

// /contests/enter?type=  entry checklist (badge + 100 followers) and the
// submission form for the type (mockup screen 1, 5 Dec 2026).
export default async function EnterPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  if (!(await isNationalRequest())) notFound()
  if (!contestsEnabled()) notFound()
  const sp = await searchParams
  const viewer = await getViewerDentist()
  if (!viewer) redirect(`/for-dentists/login?next=${encodeURIComponent(`/contests/enter${sp.type ? `?type=${sp.type}` : ''}`)}`)
  const db = adminDb()
  const { types } = await contestTypes(db)
  const type = types.find(t => t.slug === sp.type) || types[0]
  if (!type) notFound()
  const contest = await currentContest(type.slug, db)
  const [el, cases] = await Promise.all([
    eligibilityOf(viewer.id, db),
    contest && type.submission === 'case' ? enterableCases(viewer.id, contest, db) : Promise.resolve([]),
  ])
  const { open, weekOnly } = entryOpenness(contest)
  const check = (ok: boolean, text: string) => (
    <li style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 15 }}>
      <span aria-hidden style={{ fontWeight: 800, color: ok ? '#15803D' : '#B45309' }}>{ok ? '✓' : '○'}</span>
      <span>{text}</span>
    </li>
  )

  return (
    <NationalShell badge="Contests">
      <main style={{ ...ui.page, maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Link href={`/contests?type=${type.slug}`} style={{ fontSize: 14, color: '#1D4ED8' }}>← Back to leaderboard</Link>
        <h1 style={ui.h1}>Enter {type.name}{contest ? ` · ${monthLabel(contest.month)}` : ''}</h1>
        <nav aria-label="Contest" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {types.map(t => <Link key={t.slug} href={`/contests/enter?type=${t.slug}`} style={ui.chip(t.slug === type.slug)}>{t.name}</Link>)}
        </nav>
        <ul style={{ ...ui.card, listStyle: 'none', margin: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {check(el.verified, el.verified ? 'Verification badge' : 'Verification badge: not yet')}
          {check(el.prizeReady, el.prizeReady ? `${el.followers} verified followers: prize-ready` : `Race to 100: ${el.followers} of 100 verified followers (needed to win a prize, not to enter)`)}
        </ul>
        {!el.verified && <Link href="/verify?next=/contests/enter" style={ui.btn}>Get Verified</Link>}
        {el.verified && !el.canEnter && <p style={ui.sub}>{el.missing}</p>}
        {weekOnly && <p style={{ ...ui.sub, background: '#FDF0E6', borderRadius: 10, padding: '10px 12px', color: '#0F172A' }}>Entries for this month are closed. If you enter now, it counts for this week&apos;s {weekName(type.name)} only.</p>}
        {!open && <p style={ui.sub}>Entries for this month are closed. The next contest opens on the 1st.</p>}
        {open && el.canEnter && (
          <EnterForm type={{ slug: type.slug, submission: type.submission }} cases={cases} genders={GENDERS.map(g => ({ ...g }))} gender={el.gender} />
        )}
        {type.reward_text && <p style={{ ...ui.sub, fontSize: 14 }}><b>Rewards.</b> {type.reward_text}</p>}
      </main>
    </NationalShell>
  )
}
