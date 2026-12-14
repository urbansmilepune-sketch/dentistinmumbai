import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import { adminDb, getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { ASK_EXAMPLES } from '@/lib/askDentistIn'
import { STATE_COUNCILS, canUseDentistTools, loadVerifyInfo } from '@/lib/verification'
import VerifiedBadge from '@/components/national/VerifiedBadge'
import VerifyForm from '@/app/verify/VerifyForm'
import AskForm from './AskForm'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: { absolute: 'Ask DentistIn | Dentist In India' },
  robots: { index: false, follow: false },
}

// Ask DentistIn v1 (1 Dec 2026): ask box + the dentist's recent questions.
export default async function AskPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  if (!(await isNationalRequest())) notFound()
  const sp = await searchParams
  const initial = typeof sp.q === 'string' ? sp.q.slice(0, 500) : ''
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next={initial ? `/ask?q=${encodeURIComponent(initial)}` : '/ask'} title="Ask DentistIn is for dentists" />

  // Dentists only (1 Dec 2026): verified, or a council registration number
  // on file waiting for our check. Anyone else gives their number first.
  const verify = await loadVerifyInfo(viewer.id)
  const allowed = canUseDentistTools(verify)

  const { data: mine } = await adminDb().from('ask_questions')
    .select('id, question, status, created_at').eq('dentist_id', viewer.id).neq('status', 'failed')
    .order('created_at', { ascending: false }).limit(10)

  return (
    <NationalShell badge="Ask">
      <main style={{ ...ui.page, maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div>
          <h1 style={ui.h1}>Ask DentistIn</h1>
          <p style={ui.sub}>Ask a clinical question. You get a short answer built only from published research on PubMed, with every point linked to its source. If the research doesn&apos;t answer it, we say so.</p>
          <div style={{ marginTop: 10, fontSize: 13, color: '#475569', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {verify.state === 'verified'
              ? <><VerifiedBadge size="sm" /> Free for verified dentists</>
              : verify.state === 'pending'
                ? <>Your registration is waiting for our check. <Link href="/verify" style={{ color: '#1D4ED8', fontWeight: 700 }}>Status</Link></>
                : null}
          </div>
        </div>
        {allowed ? (
          <section style={ui.card}>
            <AskForm initial={initial} examples={ASK_EXAMPLES} />
          </section>
        ) : (
          <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ ...ui.h2, marginBottom: 0 }}>First, confirm you are a dentist</h2>
            <p style={{ margin: 0, fontSize: 14.5, color: '#475569' }}>Ask DentistIn is free for dentists. Add your State Dental Council registration once and you can ask straight away while we check it.</p>
            {verify.note && <p style={{ margin: 0, fontSize: 14, color: '#991B1B' }}><b>We could not verify the last number.</b> {verify.note}</p>}
            <VerifyForm councils={STATE_COUNCILS} initialCouncil={verify.councilState} initialReg={verify.regNumber} next={initial ? `/ask?q=${encodeURIComponent(initial)}` : '/ask'} />
          </section>
        )}
        {(mine || []).length > 0 && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2 style={{ ...ui.h2, marginBottom: 4 }}>Your Questions</h2>
            {(mine || []).map((m: any) => (
              <Link key={m.id} href={`/ask/${m.id}`} style={{ ...ui.card, padding: 12, textDecoration: 'none', color: '#0F1923', fontSize: 14.5, display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <span style={{ minWidth: 0 }}>{m.question}</span>
                <span style={{ fontSize: 12, color: m.status === 'answered' ? '#166534' : '#92400E', whiteSpace: 'nowrap' }}>{m.status === 'answered' ? 'Answered' : 'No strong evidence'}</span>
              </Link>
            ))}
          </section>
        )}
        <p style={{ fontSize: 12.5, color: '#64748B', margin: 0 }}>Information to support your clinical judgment, not a substitute for it. Always check doses and the patient&apos;s history yourself.</p>
      </main>
    </NationalShell>
  )
}
