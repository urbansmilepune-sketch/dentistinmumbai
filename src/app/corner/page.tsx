import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect, notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import Avatar from '@/components/national/home/Avatar'
import VerifiedBadge from '@/components/national/VerifiedBadge'
import { CornerComposer, CornerReplyBox, CornerReport, CornerDelete, CornerHelpful, CornerEdit } from '@/components/national/love/CornerForms'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { loadCorner, cornerAccess, TOPICS, STUDENT_FILTER, type CornerAuthor, type CornerPost } from '@/lib/corner'
import { alertWhen } from '@/components/national/AlertLine'

// dentistinindia.in/corner: Ask Anonymously (12 Dec 2026), grown out of the
// Difficult Patient Corner. Dentists only, questions always anonymous, every
// question checked by the team first, never indexed. See src/lib/corner.ts.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Ask Anonymously | dentistIN' }, robots: { index: false, follow: false } }

type SP = { t?: string; q?: string }

function Who({ a, at }: { a: CornerAuthor; at: string }) {
  const face = a.anonymous
    ? <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: '50%', background: '#0F172A', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 700, flex: 'none' }}>?</span>
    : <Avatar name={a.name} photo={a.photo} size={34} />
  const meta = [a.line, alertWhen(at)].filter(Boolean).join(' · ')
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
      {face}
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          {a.slug ? <Link href={`/professional/${a.slug}`} style={{ fontWeight: 700, fontSize: 14, color: '#0F172A', textDecoration: 'none' }}>{a.name}</Link> : <span style={{ fontWeight: 700, fontSize: 14 }}>{a.name}</span>}
          {a.verified && <VerifiedBadge size="sm" label={a.verified === 'student' ? 'Verified Student' : 'Verified'} />}
        </div>
        <div style={{ fontSize: 12, color: '#64748B' }}>{meta}</div>
      </div>
    </div>
  )
}

const tag: React.CSSProperties = { alignSelf: 'flex-start', fontSize: 12, fontWeight: 700, color: '#1877F2', background: '#E8F1FE', borderRadius: 6, padding: '2px 8px' }

function Question({ p, canAnswer, own }: { p: CornerPost; canAnswer: boolean; own?: boolean }) {
  return (
    <article style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10, ...(own && p.status === 'sent_back' ? { borderColor: '#FCA5A5' } : {}) }}>
      {own && p.status === 'pending' && <div style={{ fontSize: 13, fontWeight: 700, color: '#92400E' }}>Being checked. Usually live within a few hours. Only you can see it now.</div>}
      {own && p.status === 'sent_back' && (
        <div style={{ fontSize: 13.5, color: '#991B1B' }}><b>Sent back, please edit.</b> {p.reviewNote} Nobody else has seen it.</div>
      )}
      <Who a={p.author} at={p.at} />
      <span style={tag}>{p.topicLabel}</span>
      <p style={{ margin: 0, fontSize: 15, color: '#0F172A', lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{p.body}</p>
      {own ? (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {p.status === 'sent_back' && <CornerEdit postId={p.id} body={p.body} topic={p.topic} />}
          <CornerDelete postId={p.id} />
        </div>
      ) : (
        <>
          {p.replies.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {p.replies.map(r => (
                <div key={r.id} style={{ background: '#F8FAFC', borderRadius: 10, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <Who a={r.author} at={r.at} />
                  <p style={{ margin: 0, fontSize: 14, color: '#334155', lineHeight: 1.55, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{r.body}</p>
                  {!r.author.mine && <div><CornerReport replyId={r.id} /></div>}
                </div>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <CornerHelpful postId={p.id} count={p.helpful} helped={p.helpedByMe} />
            {canAnswer && <CornerReplyBox postId={p.id} />}
            <span style={{ marginLeft: 'auto' }}>{p.author.mine ? <CornerDelete postId={p.id} /> : <CornerReport postId={p.id} />}</span>
          </div>
        </>
      )}
    </article>
  )
}

export default async function CornerPage({ searchParams }: { searchParams: Promise<SP> }) {
  if (!(await isNationalRequest())) redirect('/api/auth/india-handoff?next=home')
  const viewer = await getViewerDentist()
  if (!viewer) redirect('/for-dentists/login?next=%2Fcorner')
  if (!viewer.is_active) notFound()
  const sp = await searchParams
  const topic = sp.t === STUDENT_FILTER || TOPICS.some(t => t.key === sp.t) ? sp.t! : null
  const q = String(sp.q || '').slice(0, 80)
  const [{ posts, mine, enabled, ready }, access] = await Promise.all([loadCorner(viewer.id, { topic, q }), cornerAccess(viewer.id)])
  const href = (t: string | null) => `/corner${t ? `?t=${t}` : ''}`
  const chips: Array<{ key: string | null; label: string }> = [{ key: null, label: 'All' }, ...TOPICS.slice(0, 8).map(t => ({ key: t.key as string, label: t.label })), { key: STUDENT_FILTER, label: 'For Students' }, ...TOPICS.slice(8).map(t => ({ key: t.key as string, label: t.label }))]

  return (
    <NationalShell>
      <main style={{ maxWidth: 680, margin: '0 auto', padding: '20px 16px 64px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <h1 style={{ ...ui.h1, fontSize: 24, margin: 0 }}>Ask Anonymously</h1>
          <p style={{ ...ui.sub, fontSize: 14 }}>Ask what you&apos;d never ask by name: clinic income, fees, staff, career doubts, mistakes, difficult patients. Only verified dentists and verified students ask and answer. Never shown to patients or Google.</p>
        </div>
        {!enabled ? (
          <div style={{ ...ui.card, fontSize: 14, color: '#475569' }}>Ask Anonymously opens in a few days. Please check back soon.</div>
        ) : (
          <>
            {ready && access.canAsk && <section style={ui.card}><CornerComposer /></section>}
            {ready && !access.canAsk && (
              <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>Verify To Ask And Answer</div>
                <p style={{ ...ui.sub, fontSize: 14 }}>{access.reason}</p>
                <div><Link href="/verify?next=%2Fcorner" style={ui.btn}>{viewer.student ? 'Verify My College ID' : 'Get Verified'}</Link></div>
              </section>
            )}
            {!ready && <div style={{ ...ui.card, fontSize: 14, color: '#475569' }}>New questions open after a quick update. You can read and answer below.</div>}
            {mine.map(p => <Question key={p.id} p={p} canAnswer={false} own />)}
            <form action="/corner" method="get" style={{ display: 'flex', gap: 8 }}>
              {topic && <input type="hidden" name="t" value={topic} />}
              <input name="q" defaultValue={q} aria-label="Search Questions" placeholder='Search, e.g. "first year income"' style={{ flex: 1, minWidth: 0, minHeight: 44, border: '1px solid #CBD5E1', borderRadius: 10, padding: '0 12px', fontSize: 16, fontFamily: 'var(--font-body)' }} />
              <button type="submit" style={ui.btnGhost}>Search</button>
            </form>
            <nav aria-label="Topics" style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
              {chips.map(c => <Link key={c.label} href={href(c.key)} style={{ ...ui.chip(topic === c.key), flex: 'none' }}>{c.label}</Link>)}
            </nav>
            {posts.length === 0 && <div style={{ ...ui.card, fontSize: 14, color: '#475569' }}>{q ? 'No questions match that search yet.' : 'No questions here yet. Your question could help many colleagues who wonder the same thing quietly.'}</div>}
            {posts.map(p => <Question key={p.id} p={p} canAnswer={!ready || access.canAsk} />)}
            <div style={{ ...ui.card, background: '#F8FAFC', fontSize: 13, color: '#475569', lineHeight: 1.6 }}>
              <b>House rules:</b> no names of patients, dentists, teachers, clinics or colleges. Be kind: the person asking may be having a hard time. This is support between colleagues, not legal or medical advice.
            </div>
          </>
        )}
      </main>
    </NationalShell>
  )
}
