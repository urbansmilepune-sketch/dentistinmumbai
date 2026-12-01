import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import { adminDb, getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { NATIONAL_ORIGIN } from '@/config/cities'
import type { AskAnswer } from '@/lib/askDentistIn'
import AnswerActions from './AnswerActions'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Ask DentistIn | Dentist In India',
  robots: { index: false, follow: false },
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// One Ask DentistIn answer. Any signed-in dentist can open it (the asker
// may share it with colleagues); only the asker gets Attach / Helpful.
export default async function AskAnswerPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isNationalRequest())) notFound()
  const { id } = await params
  if (!UUID.test(id)) notFound()
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next={`/ask/${id}`} title="Ask DentistIn is for dentists" />

  const db = adminDb()
  const { data: row } = await db.from('ask_questions').select('*').eq('id', id).maybeSingle()
  if (!row || row.status === 'failed' || row.status === 'hidden') notFound()
  const isOwner = row.dentist_id === viewer.id
  const answered = row.status === 'answered'
  const a = (row.answer || { short: '', points: [], caveat: '', sources: [], cases: [] }) as AskAnswer

  let myCases: Array<{ id: string; title: string }> = []
  if (isOwner && answered) {
    const { data } = await db.from('cases').select('id, title').eq('dentist_id', viewer.id)
      .in('status', ['approved', 'pending']).order('created_at', { ascending: false }).limit(20)
    myCases = (data || []) as typeof myCases
  }

  return (
    <NationalShell badge="Ask">
      <main style={{ ...ui.page, maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <Link href="/ask" style={{ fontSize: 14, color: '#1D4ED8', fontWeight: 600, textDecoration: 'none' }}>← Ask another question</Link>
        <h1 style={{ ...ui.h1, fontSize: 24 }}>{row.question}</h1>

        {answered ? (
          <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0F1923', lineHeight: 1.45 }}>{a.short}</p>
            <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {a.points.map((p, i) => (
                <li key={i} style={{ fontSize: 15, color: '#334155', lineHeight: 1.55 }}>
                  {p.text}{' '}
                  {p.refs.map(r => <a key={r} href={`#src-${r}`} style={{ fontSize: 11.5, fontWeight: 800, color: '#1D4ED8', textDecoration: 'none', verticalAlign: 'super', marginRight: 2 }}>[{r}]</a>)}
                </li>
              ))}
            </ul>
            {a.caveat && <p style={{ margin: 0, fontSize: 13.5, color: '#92400E' }}>{a.caveat}</p>}
          </section>
        ) : (
          <section style={{ ...ui.card, background: '#FFFBEB', borderColor: '#FDE68A', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <p style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#0F1923' }}>No strong evidence found</p>
            <p style={{ margin: 0, fontSize: 14.5, color: '#475569' }}>We searched PubMed but the research we found doesn&apos;t answer this clearly, so we won&apos;t guess. Colleagues who have treated cases like this are the best next step.</p>
          </section>
        )}

        <AnswerActions id={row.id} isOwner={isOwner} answered={answered} question={row.question} short={a.short}
          link={`${NATIONAL_ORIGIN}/ask/${row.id}`} myCases={myCases} helpful={!!row.helpful} />

        {a.sources.length > 0 && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2 style={{ ...ui.h2, marginBottom: 0 }}>Sources</h2>
            <ol style={{ margin: 0, paddingLeft: 22, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {a.sources.map(s => (
                <li key={s.n} id={`src-${s.n}`} style={{ fontSize: 14, color: '#334155', lineHeight: 1.5 }}>
                  <a href={`https://pubmed.ncbi.nlm.nih.gov/${s.pmid}/`} target="_blank" rel="noopener noreferrer" style={{ color: '#0F1923', fontWeight: 600 }}>{s.title}</a>
                  <span style={{ color: '#64748B' }}> · {s.journal}{s.year ? `, ${s.year}` : ''}{s.types.filter(t => t !== 'Journal Article').length ? ` · ${s.types.filter(t => t !== 'Journal Article').join(', ')}` : ''}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {a.cases.length > 0 && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2 style={{ ...ui.h2, marginBottom: 0 }}>Similar cases on DentistIn</h2>
            {a.cases.map(c => (
              <Link key={c.id} href={`/cases/${c.slug}`} style={{ ...ui.card, padding: 12, textDecoration: 'none', color: '#0F1923', fontSize: 14.5, display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <span style={{ minWidth: 0, fontWeight: 600 }}>{c.title}</span>
                <span style={{ fontSize: 12.5, color: '#64748B', whiteSpace: 'nowrap' }}>{c.replies} {c.replies === 1 ? 'reply' : 'replies'}</span>
              </Link>
            ))}
          </section>
        )}

        <p style={{ fontSize: 12.5, color: '#64748B', margin: 0, borderLeft: '3px solid #E2E8F0', paddingLeft: 10 }}>
          Information to support your clinical judgment, not a substitute for it. Built by AI from PubMed abstracts, which can be summarised wrongly: open the sources before acting, and always check doses and the patient&apos;s history yourself.
        </p>
      </main>
    </NationalShell>
  )
}
