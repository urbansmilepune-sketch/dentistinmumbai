import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import { adminDb, getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { ASK_EXAMPLES } from '@/lib/askDentistIn'
import AskForm from './AskForm'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Ask DentistIn | Dentist In India',
  robots: { index: false, follow: false },
}

// Ask DentistIn v1 (1 Dec 2026): ask box + the dentist's recent questions.
export default async function AskPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  if (!(await isNationalRequest())) notFound()
  const sp = await searchParams
  const initial = typeof sp.q === 'string' ? sp.q.slice(0, 500) : ''
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next={initial ? `/ask?q=${encodeURIComponent(initial)}` : '/ask'} title="Ask DentistIn is for dentists" />

  const { data: mine } = await adminDb().from('ask_questions')
    .select('id, question, status, created_at').eq('dentist_id', viewer.id).neq('status', 'failed')
    .order('created_at', { ascending: false }).limit(10)

  return (
    <NationalShell badge="Ask">
      <main style={{ ...ui.page, maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div>
          <h1 style={ui.h1}>Ask DentistIn</h1>
          <p style={ui.sub}>Ask a clinical question. You get a short answer built only from published research on PubMed, with every point linked to its source. If the research doesn&apos;t answer it, we say so.</p>
        </div>
        <section style={ui.card}>
          <AskForm initial={initial} examples={ASK_EXAMPLES} />
        </section>
        {(mine || []).length > 0 && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2 style={{ ...ui.h2, marginBottom: 4 }}>Your questions</h2>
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
