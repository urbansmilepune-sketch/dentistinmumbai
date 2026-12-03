import type { Metadata } from 'next'
import Link from 'next/link'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import VerifiedBadge from '@/components/national/VerifiedBadge'
import Avatar from '@/components/national/home/Avatar'
import { isNationalRequest, ui } from '@/lib/national'
import { getSpecialty } from '@/lib/dentalSpecialties'
import { loadOpinion, markOpened } from '@/lib/opinions'
import ReplyForm from './ReplyForm'

export const dynamic = 'force-dynamic'
// The link is private to one colleague: never indexed, and the preview
// WhatsApp shows says nothing about the case.
export const metadata: Metadata = {
  title: { absolute: 'A colleague asked for your opinion | DentistIn India' },
  description: 'Read it and reply in one tap. No sign-up needed.',
  robots: { index: false, follow: false },
}

const BOT = /whatsapp|facebookexternalhit|facebot|bot|crawler|spider|preview|slurp|curl|wget/i

// /opinion/<token>: the private link in an "Ask colleagues" message.
export default async function OpinionPage({ params }: { params: Promise<{ token: string }> }) {
  if (!(await isNationalRequest())) notFound()
  const { token } = await params
  const v = await loadOpinion(token)

  const shell = (body: React.ReactNode) => (
    <NationalShell badge="Opinion">
      <main style={{ ...ui.page, maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 16 }}>{body}</main>
    </NationalShell>
  )
  if (!v) {
    return shell(
      <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h1 style={{ ...ui.h1, fontSize: 22 }}>This link is not valid any more</h1>
        <p style={ui.sub}>The case may have been removed. Dentists across India share real cases and second opinions on DentistIn India.</p>
        <Link href="/join" style={ui.btn}>See DentistIn India</Link>
      </section>,
    )
  }

  const ua = (await headers()).get('user-agent') || ''
  if (!BOT.test(ua) && !v.repliedAt) await markOpened(v.id)

  const joinHref = `/join${v.asker.inviteCode ? `?ref=${encodeURIComponent(v.asker.inviteCode)}` : ''}`
  const topicHref = v.caseTopic ? v.caseTopic.href : v.askTopic ? `/ask/${v.askTopic.id}` : '/'
  const spec = v.caseTopic ? getSpecialty(v.caseTopic.specialty || '') : null
  const a = v.askTopic?.answer

  const afterPublic = (
    <>
      <p style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#166534' }}>Thank you. Your reply is posted under your name.</p>
      <p style={{ margin: 0, fontSize: 14, color: '#475569' }}>{v.asker.name} and other dentists can see it and mark it helpful.</p>
      <Link href={`/for-dentists/login?next=${encodeURIComponent(topicHref)}`} style={ui.btnGhost}>See the Discussion</Link>
    </>
  )
  const afterPrivate = v.recipient.member ? (
    <>
      <p style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#166534' }}>Thank you. {v.asker.name} has your opinion.</p>
      <p style={{ margin: 0, fontSize: 14, color: '#475569' }}>Only {v.asker.name} can see it, because we haven&apos;t verified your registration yet. Verified dentists&apos; replies show publicly with their name and earn helpful marks.</p>
      <Link href="/for-dentists/login?next=%2Fverify" style={ui.btn}>Get My Verified Badge</Link>
    </>
  ) : (
    <>
      <p style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#166534' }}>Thank you. {v.asker.name} has your opinion.</p>
      <p style={{ margin: 0, fontSize: 14, color: '#475569' }}>Join DentistIn India free to see other dentists&apos; replies, get credit for your answers, and ask colleagues about your own cases. Ask DentistIn gives cited research answers too.</p>
      <Link href={joinHref} style={ui.btn}>Join Free (5 Minutes)</Link>
    </>
  )

  return shell(
    <>
      <section style={{ ...ui.card, display: 'flex', alignItems: 'center', gap: 12, background: '#F8FAFC' }}>
        <Avatar name={v.asker.name} photo={v.asker.photo} size={48} />
        <div style={{ minWidth: 0, lineHeight: 1.45 }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: '#0F1923', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {v.asker.name} {v.asker.verified && <VerifiedBadge size="sm" />}
          </div>
          <div style={{ fontSize: 13.5, color: '#475569' }}>asked for your opinion{v.asker.city ? ` · ${v.asker.city}` : ''}</div>
        </div>
      </section>
      {v.note && <p style={{ margin: 0, fontSize: 15, color: '#0F1923', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 12, padding: '10px 14px' }}>&ldquo;{v.note}&rdquo;</p>}

      {v.caseTopic && (
        <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {spec && <span style={ui.pill(spec.bg, spec.color)}>{spec.label}</span>}
          <h1 style={{ ...ui.h1, fontSize: 22, margin: 0 }}>{v.caseTopic.title}</h1>
          {v.caseTopic.question && <p style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#92400E' }}>{v.caseTopic.question}</p>}
          {v.caseTopic.photos.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
              {v.caseTopic.photos.map((p, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={p.url} alt={p.kind.includes('xray') ? 'X-ray' : 'Clinical Photo'} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 10, border: '1px solid #E2E8F0' }} />
              ))}
            </div>
          )}
          {v.caseTopic.description && <p style={{ margin: 0, fontSize: 14.5, color: '#334155', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{v.caseTopic.description}</p>}
          <p style={{ margin: 0, fontSize: 12, color: '#64748B' }}>Shared with you privately by {v.asker.name}, with the patient&apos;s consent. Please don&apos;t forward it.</p>
        </section>
      )}

      {v.askTopic && a && (
        <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span style={ui.pill('#EFF6FF', '#1D4ED8')}>Ask DentistIn Question</span>
          <h1 style={{ ...ui.h1, fontSize: 22, margin: 0 }}>{v.askTopic.question}</h1>
          {v.askTopic.answered ? (
            <>
              <p style={{ margin: 0, fontSize: 15.5, fontWeight: 700, color: '#0F1923' }}>Research summary: {a.short}</p>
              <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {a.points.map((p, i) => <li key={i} style={{ fontSize: 14.5, color: '#334155', lineHeight: 1.5 }}>{p.text}</li>)}
              </ul>
              <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>From {a.sources.length} PubMed source{a.sources.length === 1 ? '' : 's'}.</p>
            </>
          ) : (
            <p style={{ margin: 0, fontSize: 14.5, color: '#475569' }}>Ask DentistIn found no strong research on this, so {v.asker.name} is asking colleagues what they do in practice.</p>
          )}
        </section>
      )}

      <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {v.repliedAt ? (
          <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#166534' }}>You have already replied. Thank you!</p>
        ) : v.expired ? (
          <p style={{ margin: 0, fontSize: 15, color: '#92400E' }}>This link has expired. Ask {v.asker.name} to send a new one.</p>
        ) : (
          <>
            <p style={{ margin: 0, fontSize: 13.5, color: '#475569' }}>
              {v.recipient.verified
                ? 'Your reply is posted in the discussion under your name, with your verified badge.'
                : `Only ${v.asker.name} sees your reply. No sign-up needed.`}
            </p>
            <ReplyForm token={v.token} askName={!v.recipient.member} defaultName={v.recipient.member ? '' : v.recipient.name}
              after={{ public: afterPublic, private: afterPrivate }} />
          </>
        )}
      </section>
      <p style={{ margin: 0, fontSize: 12, color: '#64748B', textAlign: 'center' }}>DentistIn India · dentists only, no paid rankings · reply STOP on WhatsApp to stop these requests</p>
    </>,
  )
}
