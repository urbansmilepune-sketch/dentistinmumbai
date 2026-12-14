import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import { adminDb, getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { NATIONAL_ORIGIN } from '@/config/cities'
import type { AskAnswer } from '@/lib/askDentistIn'
import { drName } from '@/lib/dentistName'
import { findInviter, getOrCreateInviteCode, normalizeInviteCode } from '@/lib/invites'
import { loadAskedFor } from '@/lib/opinions'
import VerifiedBadge from '@/components/national/VerifiedBadge'
import AskColleagues from '@/components/national/AskColleagues'
import Avatar from '@/components/national/home/Avatar'
import RememberInvite from '@/app/invite/[code]/RememberInvite'
import AnswerActions from './AnswerActions'
import AskShare from './AskShare'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ by?: string }> }

// Share preview (1 Dec 2026): the answer card picture, never the asker's
// name. ?by=<invite code> adds "Shared by Dr X ✓ Verified dentist".
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { id } = await params
  const by = normalizeInviteCode((await searchParams).by)
  const base: Metadata = { title: { absolute: 'Ask DentistIn | Dentist In India' }, robots: { index: false, follow: false } }
  if (!UUID.test(id)) return base
  const { data: row } = await adminDb().from('ask_questions').select('question, status, source_count').eq('id', id).maybeSingle()
  if (!row || (row.status !== 'answered' && row.status !== 'no_evidence')) return base
  const title = String(row.question).slice(0, 110)
  const description = row.status === 'answered'
    ? `Research answer from ${row.source_count} PubMed source${row.source_count === 1 ? '' : 's'}, on Ask DentistIn. Free for verified dentists.`
    : 'Ask DentistIn: cited research answers for verified dentists. Free.'
  const image = `${NATIONAL_ORIGIN}/api/og/ask/${id}${by ? `?by=${by}` : ''}`
  return {
    ...base,
    title: { absolute: `${title} | Ask DentistIn` },
    description,
    openGraph: { title, description, url: `${NATIONAL_ORIGIN}/ask/${id}${by ? `?by=${by}` : ''}`, siteName: 'DentistIn India', type: 'article', images: [{ url: image, width: 1200, height: 630, type: 'image/png', alt: title }] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  }
}

// One Ask DentistIn answer. Any signed-in dentist can open it (the asker
// may share it with colleagues); only the asker gets Attach / Helpful /
// Ask colleagues. Signed out (someone opened a shared card): the question,
// the bottom line and a "verify and ask your own" invite.
export default async function AskAnswerPage({ params, searchParams }: Props) {
  if (!(await isNationalRequest())) notFound()
  const { id } = await params
  if (!UUID.test(id)) notFound()
  const by = normalizeInviteCode((await searchParams).by)
  const viewer = await getViewerDentist()

  const db = adminDb()
  const { data: row } = await db.from('ask_questions').select('*').eq('id', id).maybeSingle()
  if (!row || row.status === 'failed' || row.status === 'hidden') notFound()
  if (!viewer) return <SharedTeaser id={id} row={row} by={by} />
  const isOwner = row.dentist_id === viewer.id
  const answered = row.status === 'answered'
  const a = (row.answer || { short: '', points: [], caveat: '', sources: [], cases: [] }) as AskAnswer

  // Colleagues' replies: public ones on the question's feed post, private
  // ones (non-members / not yet verified) for the asker only.
  const postId: string | null = (row as any).post_id || null
  const [{ data: replyRows }, asked, myCode] = await Promise.all([
    postId
      ? db.from('network_post_replies').select('id, body, created_at, dentists(name, slug, profile_photo, is_verified)').eq('post_id', postId).order('created_at', { ascending: true }).limit(50)
      : Promise.resolve({ data: [] as any[] }),
    isOwner ? loadAskedFor(viewer.id, { askId: row.id }) : Promise.resolve(null),
    getOrCreateInviteCode(viewer.id),
  ])
  const replies = (replyRows || []) as any[]
  const shareUrl = `${NATIONAL_ORIGIN}/ask/${row.id}${myCode ? `?by=${myCode}` : ''}`
  const shareText = answered
    ? `${row.question}\n\nAsk DentistIn (research answer, ${a.sources.length} PubMed source${a.sources.length === 1 ? '' : 's'}): ${a.short}\n\nFull answer with sources:`
    : `${row.question}\n\nAsk DentistIn found no strong research on this. What do you do in your practice?`

  let myCases: Array<{ id: string; title: string }> = []
  if (isOwner && answered) {
    const { data } = await db.from('cases').select('id, title').eq('dentist_id', viewer.id)
      .in('status', ['approved', 'pending']).order('created_at', { ascending: false }).limit(20)
    myCases = (data || []) as typeof myCases
  }

  return (
    <NationalShell badge="Ask">
      <main style={{ ...ui.page, maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <Link href="/ask" style={{ fontSize: 14, color: '#1D4ED8', fontWeight: 600, textDecoration: 'none' }}>← Ask Another Question</Link>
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

        <AskShare url={shareUrl} text={shareText} storyUrl={`/api/og/ask/${row.id}?format=story${myCode ? `&by=${myCode}` : ''}`} sharerId={viewer.id} />

        <AnswerActions id={row.id} isOwner={isOwner} answered={answered} question={row.question} short={a.short}
          link={`${NATIONAL_ORIGIN}/ask/${row.id}`} myCases={myCases} helpful={!!row.helpful} />

        {isOwner && asked && <AskColleagues askId={row.id} asked={asked} open={!answered && asked.length === 0} isAsk />}

        {replies.length > 0 && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2 style={{ ...ui.h2, marginBottom: 0 }}>What colleagues do</h2>
            {replies.map(r => (
              <div key={r.id} style={{ ...ui.card, padding: 12, display: 'flex', gap: 10 }}>
                <Avatar name={drName(r.dentists?.name, 'Dentist')} photo={r.dentists?.profile_photo || null} size={34} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {r.dentists?.slug ? <Link href={`/professional/${r.dentists.slug}`} style={{ color: '#0F1923', textDecoration: 'none' }}>{drName(r.dentists?.name)}</Link> : drName(r.dentists?.name, 'Dentist')}
                    {r.dentists?.is_verified && <VerifiedBadge size="sm" label="Verified" />}
                  </div>
                  <p style={{ margin: '2px 0 0', fontSize: 14.5, color: '#334155', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{r.body}</p>
                </div>
              </div>
            ))}
          </section>
        )}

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
            <h2 style={{ ...ui.h2, marginBottom: 0 }}>Similar Cases on DentistIn</h2>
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

// Signed-out view of a shared answer: question, bottom line, who shared it,
// and the way in. The cited points and sources stay for dentists.
async function SharedTeaser({ id, row, by }: { id: string; row: Record<string, any>; by: string | null }) {
  const sharer = by ? await findInviter(by) : null
  const answered = row.status === 'answered'
  const a = (row.answer || {}) as AskAnswer
  const ref = sharer && by ? by : null
  const joinHref = `/join?${ref ? `ref=${encodeURIComponent(ref)}&` : ''}next=${encodeURIComponent('/ask')}`
  return (
    <NationalShell badge="Ask">
      {ref && <RememberInvite code={ref} />}
      <main style={{ ...ui.page, maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {sharer && (
          <div style={{ ...ui.card, display: 'flex', alignItems: 'center', gap: 12, background: '#F8FAFC' }}>
            <Avatar name={drName(sharer.name)} photo={sharer.profile_photo || null} size={44} />
            <div style={{ minWidth: 0, lineHeight: 1.45 }}>
              <div style={{ fontSize: 13, color: '#475569' }}>Shared by</div>
              <div style={{ fontSize: 15.5, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {drName(sharer.name)} {sharer.is_verified && <VerifiedBadge size="sm" />}
              </div>
            </div>
          </div>
        )}
        <span style={ui.pill('#EFF6FF', '#1D4ED8')}>Ask DentistIn</span>
        <h1 style={{ ...ui.h1, fontSize: 24 }}>{row.question}</h1>
        <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {answered ? (
            <>
              <p style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0F1923', lineHeight: 1.45 }}>{a.short}</p>
              <div style={{ position: 'relative', borderRadius: 10, background: '#F8FAFC', border: '1px dashed #CBD5E1', padding: '14px 12px', fontSize: 14, color: '#475569' }}>
                🔒 {a.points?.length || 0} cited points and {a.sources?.length || 0} PubMed source{(a.sources?.length || 0) === 1 ? '' : 's'}, for verified dentists
              </div>
            </>
          ) : (
            <p style={{ margin: 0, fontSize: 15, color: '#475569' }}>Ask DentistIn found no strong research on this, so colleagues are weighing in.</p>
          )}
        </section>
        <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10, borderColor: '#BFDBFE' }}>
          <h2 style={{ ...ui.h2, marginBottom: 0 }}>Are you a dentist? Ask your own</h2>
          <p style={{ margin: 0, fontSize: 14.5, color: '#475569', lineHeight: 1.55 }}>
            Ask DentistIn gives short answers built only from published research, with every point linked to its source. Free for dentists registered with a State Dental Council.
          </p>
          <Link href={joinHref} style={{ ...ui.btn, minHeight: 50, fontSize: 16 }}>Verify and Ask My Question</Link>
          <Link href={`/for-dentists/login?next=${encodeURIComponent(`/ask/${id}`)}`} style={ui.btnGhost}>Already on DentistIn? Sign in</Link>
        </section>
        <p style={{ fontSize: 12.5, color: '#64748B', margin: 0 }}>For dentists. Information to support clinical judgment, not a substitute for it. Patients: please talk to your dentist.</p>
      </main>
    </NationalShell>
  )
}
