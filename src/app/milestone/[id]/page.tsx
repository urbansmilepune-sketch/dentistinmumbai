import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import Avatar from '@/components/national/home/Avatar'
import CongratsButton from '@/components/national/milestones/CongratsButton'
import MilestoneShare from '@/components/national/milestones/MilestoneShare'
import ProofMark from '@/components/national/milestones/ProofMark'
import { adminDb, cityDomainOf, cityNameOf, getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { drName } from '@/lib/dentistName'
import { shownPhoto } from '@/lib/networkPrivacy'
import { loadMilestone } from '@/lib/milestones'

// A shared milestone (6 Dec 2026). The link in a WhatsApp status opens this:
// the milestone, the dentist, Congratulate for signed-in dentists, and the
// clinic's booking link for patients. Dentists-only milestones and birthdays
// are shown to signed-in dentists only.
export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const x = await loadMilestone(id)
  if (!x || x.m.audience !== 'everyone' || x.m.kind === 'birthday') return { title: { absolute: 'Milestone | DentistIn India' }, robots: { index: false, follow: false } }
  const title = `${drName(x.d.name)}: ${x.m.title}`
  const img = `${NATIONAL_ORIGIN}/api/og/milestone/${x.m.id}`
  return {
    title: { absolute: title },
    description: 'Celebrating a milestone on DentistIn India.',
    robots: { index: false, follow: true },
    openGraph: { title, type: 'website', siteName: 'DentistIn India', url: `${NATIONAL_ORIGIN}/milestone/${x.m.id}`, images: [{ url: img, width: 1200, height: 630, type: 'image/png', alt: title }] },
    twitter: { card: 'summary_large_image', title, images: [img] },
  }
}

export default async function MilestonePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!(await isNationalRequest())) redirect(`${NATIONAL_ORIGIN}/milestone/${encodeURIComponent(id)}`)
  const x = await loadMilestone(id)
  if (!x) notFound()
  const { m, d } = x
  const viewer = await getViewerDentist()
  const isOwner = !!viewer && viewer.id === d.id
  if ((m.audience !== 'everyone' || m.kind === 'birthday') && !viewer) notFound()
  const { data: cg } = await adminDb().from('milestone_congrats').select('dentist_id').eq('milestone_id', m.id)
  const count = (cg || []).length
  const done = !!viewer && (cg || []).some(r => r.dentist_id === viewer.id)
  const name = drName(d.name)
  const domain = d.account_type && d.account_type !== 'dentist' ? null : cityDomainOf(d.city)
  const city = cityNameOf(d.city)

  return (
    <NationalShell>
      <main style={{ maxWidth: 560, margin: '0 auto', padding: '20px 16px 64px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <section style={{ background: '#1877F2', color: '#fff', borderRadius: 18, padding: '24px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.1em', color: '#FFD27A' }}>CELEBRATING</div>
          {m.years ? <div style={{ fontFamily: 'var(--font-heading)', fontSize: 64, fontWeight: 800, lineHeight: 1 }}>{m.years}</div> : null}
          <h1 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 22, lineHeight: 1.25 }}>{m.kind === 'birthday' ? `${name}'s Birthday` : m.title}</h1>
          {m.kind === 'number' && <div style={{ background: '#fff', borderRadius: 8, padding: '2px 4px 2px 0' }}><ProofMark proof={m.proof} /></div>}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
            <Avatar name={name} photo={shownPhoto(d)} size={44} />
            <div style={{ textAlign: 'left' }}>
              <Link href={`/professional/${d.slug}`} style={{ color: '#fff', fontWeight: 800, textDecoration: 'none' }}>{name}</Link>
              <div style={{ fontSize: 13, color: '#CFE4F6' }}>{[d.clinic_name, city].filter(Boolean).join(' · ')}</div>
            </div>
          </div>
          {m.note && <p style={{ margin: '4px 0 0', fontSize: 15, lineHeight: 1.55, color: '#fff', whiteSpace: 'pre-line', maxWidth: 440 }}>&ldquo;{m.note}&rdquo;</p>}
          {count > 0 && <div style={{ fontSize: 13, color: '#E3EFFA' }}>{count} colleague{count === 1 ? '' : 's'} {m.kind === 'birthday' ? 'wished' : 'congratulated'}</div>}
        </section>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          {viewer && !isOwner && <CongratsButton milestoneId={m.id} initialDone={done} birthday={m.kind === 'birthday'} />}
          {isOwner && m.audience === 'everyone' && m.kind !== 'birthday' && <MilestoneShare id={m.id} title={m.title} dentistId={d.id} />}
          {domain && <a href={`https://${domain}/dentist/${d.slug}`} style={ui.btn}>Book an Appointment</a>}
          <Link href={`/professional/${d.slug}`} style={ui.btnGhost}>See Profile</Link>
        </div>
      </main>
    </NationalShell>
  )
}
