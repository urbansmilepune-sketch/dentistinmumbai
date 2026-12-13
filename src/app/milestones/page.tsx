import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import SpecialDatesForm from '@/components/national/milestones/SpecialDatesForm'
import MilestoneShare from '@/components/national/milestones/MilestoneShare'
import CareerFirstForm from '@/components/national/milestones/CareerFirstForm'
import RemoveMilestone from '@/components/national/milestones/RemoveMilestone'
import ProudNumberForm from '@/components/national/milestones/ProudNumberForm'
import ProofMark from '@/components/national/milestones/ProofMark'
import { adminDb, getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { EMPTY_DATES, istDate, loadSpecialDates } from '@/lib/milestones'

// dentistinindia.in/milestones (Milestones part 1, 6 Dec 2026): the signed-in
// dentist's special dates and the milestones they have shared.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'My Milestones | DentistIn India' }, robots: { index: false, follow: false } }

export default async function MyMilestonesPage({ searchParams }: { searchParams: Promise<{ first?: string }> }) {
  const preset = (await searchParams).first || ''
  if (!(await isNationalRequest())) redirect('/api/auth/india-handoff?next=milestones')
  const viewer = await getViewerDentist()
  if (!viewer) redirect('/for-dentists/login?next=%2Fapi%2Fauth%2Findia-handoff%3Fnext%3Dmilestones')
  if (!viewer.is_active) notFound()
  const db = adminDb()
  const dates = await loadSpecialDates(viewer.id, db)
  const { data: rows } = dates
    ? await db.from('dentist_milestones').select('id, kind, title, occurred_on, audience, proof').eq('dentist_id', viewer.id).eq('status', 'shared')
      .order('occurred_on', { ascending: false }).limit(30)
    : { data: [] as Array<{ id: string; kind: string; title: string; occurred_on: string; audience: string; proof: string }> }
  const ids = (rows || []).map(r => r.id)
  const { data: cg } = ids.length ? await db.from('milestone_congrats').select('milestone_id').in('milestone_id', ids) : { data: [] as Array<{ milestone_id: string }> }

  return (
    <NationalShell>
      <main style={{ maxWidth: 640, margin: '0 auto', padding: '20px 16px 64px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <h1 style={ui.h1}>My Milestones</h1>
          <p style={ui.sub}>Like birthdays on social media, for your life as a dentist. Add your dates once. Each year on the day we prepare a post, and colleagues can congratulate you.</p>
        </div>
        {!dates ? (
          <section style={{ ...ui.card, background: '#FFFBEB', borderColor: '#FDE68A', fontSize: 14, color: '#78350F' }}>
            Milestones are switched on after a quick update. Please check back soon.
          </section>
        ) : (
          <>
          <section id="first" style={{ ...ui.card, scrollMarginTop: 80 }}>
            <h2 style={{ ...ui.h2, marginBottom: 4 }}>Add A Career First</h2>
            <p style={{ margin: '0 0 14px', fontSize: 13.5, color: '#64748B' }}>Finished internship, first job, opened your own clinic, first implant. Tell your colleagues.</p>
            <CareerFirstForm today={istDate()} dentistId={viewer.id} student={viewer.student} preset={preset} />
          </section>
          {!viewer.student && (
            <section id="number" style={{ ...ui.card, scrollMarginTop: 80 }}>
              <h2 style={{ ...ui.h2, marginBottom: 4 }}>A Number I&apos;m Proud Of</h2>
              <p style={{ margin: '0 0 14px', fontSize: 13.5, color: '#64748B' }}>300 aligner cases, 100 implants, 10 implants in one day. For dentists only.</p>
              <ProudNumberForm today={istDate()} />
            </section>
          )}
          <section style={ui.card}>
            <h2 style={ui.h2}>My Special Dates</h2>
            <SpecialDatesForm initial={dates ?? EMPTY_DATES} />
          </section>
          </>
        )}
        {(rows || []).length > 0 && (
          <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <h2 style={ui.h2}>Shared So Far</h2>
            {(rows || []).map(r => {
              const n = (cg || []).filter(c => c.milestone_id === r.id).length
              const birthday = r.kind === 'birthday'
              return (
                <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderTop: '1px solid #F1F5F9' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14.5, fontWeight: 700, color: '#0F1923' }}>{birthday ? 'Birthday' : r.title}{r.kind === 'number' && <ProofMark proof={r.proof} />}</div>
                    <div style={{ fontSize: 12.5, color: '#64748B' }}>
                      {new Date(`${r.occurred_on}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}
                      {` · ${n} ${birthday ? 'wished you' : 'congratulated'}`}
                    </div>
                  </div>
                  {!birthday && r.audience === 'everyone' && <MilestoneShare id={r.id} title={r.title} dentistId={viewer.id} compact />}
                  {!birthday && <RemoveMilestone id={r.id} />}
                </div>
              )
            })}
          </section>
        )}
        <section style={{ ...ui.card, fontSize: 13.5, color: '#475569', lineHeight: 1.6 }}>
          <strong style={{ color: '#0F1923' }}>Who sees what.</strong> Clinic anniversaries and years in practice show on your profile, so patients can see them too. Your birthday is only for colleagues who follow you, and only if you tick the box. Career firsts show on your profile too. Numbers you are proud of are for dentists only: they show on your profile only to signed-in dentists, and get no status card.
        </section>
        <Link href="/" style={{ ...ui.btnGhost, alignSelf: 'flex-start' }}>Back to Home</Link>
      </main>
    </NationalShell>
  )
}
