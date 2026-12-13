import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect, notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import Avatar from '@/components/national/home/Avatar'
import { MentorSetup, AskMentor } from '@/components/national/love/MentorForms'
import { ActionButton } from '@/components/national/love/LoveButtons'
import { adminDb, getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { SPECIALTIES, getSpecialty } from '@/lib/dentalSpecialties'
import { canMentor, loadMentors, loadMyMentorships } from '@/lib/mentors'
import { messagesEnabled } from '@/lib/dentistMessages'

// dentistinindia.in/mentors (6 Dec 2026, features dentists will love):
// "A senior to ask". Students and young dentists find a mentor in their
// field and send a short request; registration-checked dentists can switch
// on Mentor. See src/lib/mentors.ts.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Find a Mentor | DentistIn India' }, robots: { index: false, follow: false } }

export default async function MentorsPage({ searchParams }: { searchParams: Promise<{ [k: string]: string | string[] | undefined }> }) {
  if (!(await isNationalRequest())) redirect('/api/auth/india-handoff?next=home')
  const viewer = await getViewerDentist()
  if (!viewer) redirect('/for-dentists/login?next=%2Fmentors')
  if (!viewer.is_active) notFound()
  const sp = await searchParams
  const topic = SPECIALTIES.some(s => s.slug === sp.topic) ? String(sp.topic) : null
  const db = adminDb()
  const [{ data: me }, { data: myProfile }, list, mine] = await Promise.all([
    db.from('dentists').select('verified_at, is_verified, account_type').eq('id', viewer.id).maybeSingle(),
    db.from('mentor_profiles').select('topics, note, open, max_mentees').eq('dentist_id', viewer.id).maybeSingle(),
    loadMentors({ topic, city: viewer.city, excludeId: viewer.id }, db),
    loadMyMentorships(viewer.id, db),
  ])
  const eligible = canMentor(me)
  const requests = mine.filter(m => m.iAmMentor && m.status === 'pending')
  const active = mine.filter(m => m.status === 'active')
  const waiting = mine.filter(m => !m.iAmMentor && m.status === 'pending')
  const asked = new Set(mine.filter(m => !m.iAmMentor).map(m => m.other.id))
  const topics = SPECIALTIES.map(s => ({ slug: s.slug, label: s.label }))
  const dm = messagesEnabled()

  const person = (o: { slug: string; name: string; photo: string | null; line: string }) => (
    <Link href={`/professional/${o.slug}`} style={{ display: 'flex', gap: 10, alignItems: 'center', textDecoration: 'none', color: '#0F1923', minWidth: 0 }}>
      <Avatar name={o.name} photo={o.photo} size={42} />
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'block', fontWeight: 700, fontSize: 14.5 }}>{o.name}</span>
        <span style={{ display: 'block', fontSize: 12.5, color: '#64748B' }}>{o.line}</span>
      </span>
    </Link>
  )

  return (
    <NationalShell>
      <main style={{ maxWidth: 720, margin: '0 auto', padding: '20px 16px 64px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <h1 style={{ ...ui.h1, fontSize: 24, margin: 0 }}>A Senior to Ask</h1>
          <p style={{ ...ui.sub, fontSize: 14 }}>Pick a mentor in your field for quick questions. Mentors are registration-checked dentists who offered to help.</p>
        </div>
        {!list.enabled && <div style={{ ...ui.card, fontSize: 14, color: '#475569' }}>Mentors open in a few days. Please check back soon.</div>}

        {requests.length > 0 && (
          <section id="requests" style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 12, borderColor: '#FDE68A', background: '#FFFBEB', scrollMarginTop: 80 }}>
            <h2 style={{ ...ui.h2, margin: 0 }}>Asking You to Mentor Them</h2>
            {requests.map(r => (
              <div key={r.id} style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid #FDE68A', paddingTop: 10 }}>
                {person(r.other)}
                {r.topic && <span style={{ fontSize: 12.5, fontWeight: 700, color: '#92400E' }}>{r.topic}</span>}
                <p style={{ margin: 0, fontSize: 14, color: '#334155', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{r.intro}</p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <ActionButton url="/api/mentors/respond" body={{ id: r.id, action: 'accept' }} label="Accept" kind="primary" />
                  <ActionButton url="/api/mentors/respond" body={{ id: r.id, action: 'decline' }} label="Not Now" />
                </div>
              </div>
            ))}
          </section>
        )}

        {(active.length > 0 || waiting.length > 0) && (
          <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ ...ui.h2, margin: 0 }}>My Mentors and Mentees</h2>
            {active.map(m => (
              <div key={m.id} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
                {person(m.other)}
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: '#DCFCE7', color: '#166534' }}>{m.iAmMentor ? 'Your Mentee' : 'Your Mentor'}</span>
                  {dm && <Link href={`/messages/to/${m.other.slug}`} style={{ ...ui.btnGhost, minHeight: 38, fontSize: 13.5 }}>Message</Link>}
                  <ActionButton url="/api/mentors/respond" body={{ id: m.id, action: 'end' }} label="End" confirmText="End this mentorship?" />
                </div>
              </div>
            ))}
            {waiting.map(m => (
              <div key={m.id} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
                {person(m.other)}
                <span style={{ fontSize: 12, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: '#FEF3C7', color: '#78350F' }}>Waiting for Answer</span>
              </div>
            ))}
          </section>
        )}

        {eligible && (
          <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ ...ui.h2, margin: 0 }}>{myProfile?.open ? 'You Are a Mentor' : 'Help a Young Dentist'}</h2>
            <p style={{ margin: 0, fontSize: 14, color: '#475569', lineHeight: 1.55 }}>
              {myProfile?.open
                ? `Topics: ${(myProfile.topics || []).map((t: string) => getSpecialty(t)?.label || t).join(', ')}. You decide who to accept, and you can pause any time.`
                : 'Share what you know with students and young dentists. You choose your topics, how many mentees, and who to accept. Your profile shows a Mentor title.'}
            </p>
            <MentorSetup topics={topics} initial={myProfile ? { topics: myProfile.topics || [], note: myProfile.note || '', open: !!myProfile.open, max: myProfile.max_mentees || 5 } : null} />
          </section>
        )}

        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ ...ui.h2, margin: 0 }}>Find a Mentor</h2>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Link href="/mentors" style={ui.chip(!topic)}>All</Link>
            {SPECIALTIES.map(s => <Link key={s.slug} href={`/mentors?topic=${s.slug}`} style={ui.chip(topic === s.slug)}>{s.label}</Link>)}
          </div>
          {list.enabled && list.mentors.length === 0 && (
            <div style={{ ...ui.card, fontSize: 14, color: '#475569', lineHeight: 1.6 }}>No mentors for this topic yet. {eligible ? 'Be the first: tap Become a Mentor above.' : 'New mentors join every week.'}</div>
          )}
          {list.mentors.map(m => (
            <div key={m.id} style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
                {person({ slug: m.slug, name: m.name, photo: m.photo, line: [m.line, m.years ? `${m.years}+ years` : ''].filter(Boolean).join(' · ') })}
                <span style={{ fontSize: 12, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: '#EFF6FF', color: '#1D4ED8', whiteSpace: 'nowrap' }}>Mentor{m.mentees ? ` · ${m.mentees}` : ''}</span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {m.topicLabels.map(t => <span key={t} style={{ fontSize: 12, fontWeight: 600, padding: '3px 9px', borderRadius: 999, background: '#F1F5F9', color: '#334155' }}>{t}</span>)}
              </div>
              {m.note && <p style={{ margin: 0, fontSize: 14, color: '#334155', fontStyle: 'italic' }}>&ldquo;{m.note}&rdquo;</p>}
              {asked.has(m.id)
                ? <span style={{ fontSize: 13, color: '#64748B' }}>You already asked {m.name}.</span>
                : m.full ? <span style={{ fontSize: 13, color: '#64748B' }}>Full right now.</span>
                : <AskMentor mentorId={m.id} name={m.name} topics={m.topics.map(t => ({ slug: t, label: getSpecialty(t)?.label || t }))} />}
            </div>
          ))}
        </section>
      </main>
    </NationalShell>
  )
}
