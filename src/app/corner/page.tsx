import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect, notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import Avatar from '@/components/national/home/Avatar'
import { CornerComposer, CornerReplyBox, CornerReport, CornerDelete } from '@/components/national/love/CornerForms'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { loadCorner, type CornerAuthor } from '@/lib/corner'
import { alertWhen } from '@/components/national/AlertLine'

// dentistinindia.in/corner (6 Dec 2026, features dentists will love):
// Difficult Patient Corner. Dentists only, anonymous by default, never
// indexed. See src/lib/corner.ts.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Difficult Patient Corner | DentistIn India', robots: { index: false, follow: false } }

function Who({ a, at }: { a: CornerAuthor; at: string }) {
  const face = a.anonymous
    ? <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: '50%', background: '#E2E8F0', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>🦷</span>
    : <Avatar name={a.name} photo={a.photo} size={34} />
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
      {face}
      <div>
        {a.slug ? <Link href={`/professional/${a.slug}`} style={{ fontWeight: 700, fontSize: 14, color: '#0F1923', textDecoration: 'none' }}>{a.name}</Link> : <span style={{ fontWeight: 700, fontSize: 14 }}>{a.name}</span>}
        <div style={{ fontSize: 12, color: '#64748B' }}>{alertWhen(at)}</div>
      </div>
    </div>
  )
}

export default async function CornerPage() {
  if (!(await isNationalRequest())) redirect('/api/auth/india-handoff?next=home')
  const viewer = await getViewerDentist()
  if (!viewer) redirect('/for-dentists/login?next=%2Fcorner')
  if (!viewer.is_active) notFound()
  const { posts, enabled } = await loadCorner(viewer.id)

  return (
    <NationalShell>
      <main style={{ maxWidth: 680, margin: '0 auto', padding: '20px 16px 64px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <h1 style={{ ...ui.h1, fontSize: 24, margin: 0 }}>Difficult Patient Corner</h1>
          <p style={{ ...ui.sub, fontSize: 14 }}>Every dentist has these days. Ask colleagues how they would handle a tough patient, a payment problem, a complaint or a stressful week. Dentists only, never shown to patients or Google.</p>
        </div>
        <div style={{ ...ui.card, background: '#FFFBEB', borderColor: '#FDE68A', fontSize: 13.5, color: '#78350F', lineHeight: 1.6 }}>
          <b>House rules:</b> no patient names, photos, phone numbers or anything that could identify them. Be kind: the person asking is having a hard day. This is support between colleagues, not legal or medical advice.
        </div>
        {!enabled ? (
          <div style={{ ...ui.card, fontSize: 14, color: '#475569' }}>The corner opens in a few days. Please check back soon.</div>
        ) : (
          <>
            <section style={ui.card}><CornerComposer /></section>
            {posts.length === 0 && <div style={{ ...ui.card, fontSize: 14, color: '#475569' }}>No posts yet. Your question could help many colleagues who face the same thing quietly.</div>}
            {posts.map(p => (
              <article key={p.id} style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <Who a={p.author} at={p.at} />
                <p style={{ margin: 0, fontSize: 15, color: '#0F1923', lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{p.body}</p>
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
                  <CornerReplyBox postId={p.id} />
                  <span style={{ marginLeft: 'auto' }}>{p.author.mine ? <CornerDelete postId={p.id} /> : <CornerReport postId={p.id} />}</span>
                </div>
              </article>
            ))}
          </>
        )}
      </main>
    </NationalShell>
  )
}
