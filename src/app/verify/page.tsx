import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import VerifiedBadge from '@/components/national/VerifiedBadge'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { STATE_COUNCILS, loadVerifyInfo } from '@/lib/verification'
import VerifyForm from './VerifyForm'
import StudentIdBox from './StudentIdBox'
import { loadStudentIdInfo } from '@/lib/colleges'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: { absolute: 'Get Verified | Dentist In India' },
  robots: { index: false, follow: false },
}

// /verify — the dentist's verified-badge status and the council form.
export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (!(await isNationalRequest())) notFound()
  const sp = await searchParams
  const next = typeof sp.next === 'string' && sp.next.startsWith('/') && !sp.next.startsWith('//') ? sp.next : undefined
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next="/verify" title="Get Your Verified Dentist Badge" />
  const v = await loadVerifyInfo(viewer.id)
  // Students verify with their college ID card (12 Dec 2026), not a council number.
  if (viewer.student) {
    const s = await loadStudentIdInfo(viewer.id)
    return (
      <NationalShell badge="Verify">
        <main style={{ ...ui.page, maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <h1 style={ui.h1}>Verified Student</h1>
            <p style={ui.sub}>Upload your college ID card once. When our team approves it, you become a verified student: you can join student contests, show up in your college&apos;s ranking and ask in Ask Anonymously.</p>
          </div>
          <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <StudentIdBox initial={{ ready: s.ready, status: s.status, verified: s.verified, note: s.note, college: s.college }} next={next} />
          </section>
        </main>
      </NationalShell>
    )
  }

  return (
    <NationalShell badge="Verify">
      <main style={{ ...ui.page, maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <h1 style={ui.h1}>Verified Dentist Badge</h1>
          <p style={ui.sub}>The badge shows next to your name on Ask DentistIn, cases and your profile. It tells colleagues and patients that we checked your State Dental Council registration.</p>
        </div>
        {v.state === 'verified' ? (
          <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div><VerifiedBadge /></div>
            <p style={{ margin: 0, fontSize: 15, color: '#334155' }}>You are verified{v.councilState ? ` with the ${v.councilState} State Dental Council` : ''}{v.regNumber ? ` (reg. no. ${v.regNumber})` : ''}.</p>
            <Link href={next || '/ask'} style={ui.btn}>{next ? 'Continue' : 'Ask DentistIn a Question'}</Link>
          </section>
        ) : (
          <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {v.state === 'pending' && (
              <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 10, padding: '10px 12px', fontSize: 14, color: '#92400E' }}>
                <b>Waiting for our check.</b> Registration number {v.regNumber}{v.councilState ? `, ${v.councilState}` : ''}. You can already use Ask DentistIn. {!v.councilState && 'Add your state below so we can check faster.'}
              </div>
            )}
            {v.note && (
              <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 10, padding: '10px 12px', fontSize: 14, color: '#991B1B' }}>
                <b>We could not verify the last number.</b> {v.note}
              </div>
            )}
            <VerifyForm councils={STATE_COUNCILS} initialCouncil={v.councilState} initialReg={v.regNumber} next={next} />
          </section>
        )}
      </main>
    </NationalShell>
  )
}
