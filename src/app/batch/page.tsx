import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect, notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import Avatar from '@/components/national/home/Avatar'
import FollowButton from '@/components/national/FollowButton'
import { adminDb, getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { loadBatch, collegeSuggestions, loadTeacherTags, type BatchPerson } from '@/lib/batch'
import { getOrCreateInviteCode } from '@/lib/invites'
import { CollegeForm, TeacherBox, RemoveTeacher } from '@/components/national/love2/BatchClient'

// dentistinindia.in/batch (6 Dec 2026, features dentists will love, round
// 2): "these are my people". My college and BDS year, my batchmates, others
// from my college, and the teachers who trained me.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'My Batch | DentistIn India' }, robots: { index: false, follow: false } }

export default async function BatchPage() {
  if (!(await isNationalRequest())) redirect('/api/auth/india-handoff?next=home')
  const viewer = await getViewerDentist()
  if (!viewer) redirect('/for-dentists/login?next=%2Fbatch')
  if (!viewer.is_active) notFound()
  const db = adminDb()
  const { data: me } = await db.from('dentists').select('college, graduation_year').eq('id', viewer.id).maybeSingle()
  const college = (me?.college as string | null) || null
  const year = (me?.graduation_year as number | null) ?? null
  const [batch, suggestions, tags, code] = await Promise.all([
    loadBatch({ id: viewer.id, college, year }, db),
    collegeSuggestions(db),
    loadTeacherTags(viewer.id, db),
    getOrCreateInviteCode(viewer.id).catch(() => null),
  ])
  const ids = [...batch.batchmates, ...batch.collegeMates].map(p => p.id)
  const { data: f } = ids.length
    ? await db.from('dentist_follows').select('following_id').eq('follower_id', viewer.id).in('following_id', ids)
    : { data: [] }
  const following = new Set(((f || []) as Array<{ following_id: string }>).map(r => r.following_id))
  const inviteUrl = code ? `https://dentistinindia.in/invite/${code}` : 'https://dentistinindia.in/for-dentists'

  const person = (p: BatchPerson, i: number) => (
    <div key={p.id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '10px 0', borderTop: i ? '1px solid #F1F5F9' : 'none' }}>
      <Link href={`/professional/${p.slug}`} style={{ display: 'inline-flex' }} aria-label={p.name}><Avatar name={p.name} photo={p.photo} size={42} /></Link>
      <div style={{ flex: 1, minWidth: 0 }}>
        <Link href={`/professional/${p.slug}`} style={{ display: 'block', fontSize: 15, fontWeight: 700, color: '#0F1923', textDecoration: 'none' }}>{p.name}</Link>
        <span style={{ display: 'block', fontSize: 12.5, color: '#64748B' }}>{[p.line, p.year && p.year !== year ? `Batch of ${p.year}` : null].filter(Boolean).join(' · ')}</span>
      </div>
      <FollowButton slug={p.slug} initialFollowing={following.has(p.id)} compact />
    </div>
  )

  const shareText = `I'm on DentistIn, the network for dentists across India.${college ? ` Looking for everyone from ${college}${year ? `, batch of ${year}` : ''}.` : ''} Join here and find our batch: ${inviteUrl}`

  return (
    <NationalShell>
      <main style={{ maxWidth: 720, margin: '0 auto', padding: '20px 16px 64px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <h1 style={{ ...ui.h1, fontSize: 24, margin: 0 }}>My Batch</h1>
          <p style={{ ...ui.sub, fontSize: 14 }}>Your college, your batchmates and the teachers who trained you.</p>
        </div>

        <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ ...ui.h2, margin: 0 }}>{college ? 'My College' : 'Which College Are You From?'}</h2>
          <CollegeForm college={college} year={year} suggestions={suggestions} />
        </section>

        {college && (
          <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <h2 style={{ ...ui.h2, margin: '0 0 6px' }}>{year ? `Batch of ${year}` : 'My Batchmates'}</h2>
            {!year && <p style={{ fontSize: 14, color: '#475569', margin: 0 }}>Add your BDS passing-out year above to see your batchmates.</p>}
            {year && batch.batchmates.length === 0 && (
              <div style={{ fontSize: 14, color: '#475569', lineHeight: 1.6 }}>
                Nobody from your batch is here yet. You&apos;re the first. Send the batch WhatsApp group a link:
                <div style={{ marginTop: 8 }}>
                  <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 40, padding: '0 14px', borderRadius: 10, background: '#15803D', color: '#fff', fontWeight: 700, fontSize: 13.5, textDecoration: 'none' }}>Invite My Batch on WhatsApp</a>
                </div>
              </div>
            )}
            {batch.batchmates.map(person)}
          </section>
        )}

        {college && batch.collegeMates.length > 0 && (
          <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <h2 style={{ ...ui.h2, margin: '0 0 6px' }}>Others from {college}</h2>
            {batch.collegeMates.map(person)}
          </section>
        )}

        <section id="teachers" style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ ...ui.h2, margin: 0 }}>Teachers Who Trained Me</h2>
          {!tags.enabled ? (
            <p style={{ fontSize: 14, color: '#475569', margin: 0 }}>Tagging teachers opens soon.</p>
          ) : (
            <>
              <p style={{ fontSize: 13.5, color: '#475569', margin: 0, lineHeight: 1.5 }}>Tag the dentist who taught you. They get a thank-you, and it shows on both your profiles.</p>
              {tags.myTeachers.map(t => (
                <div key={t.id} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  {t.teacher
                    ? <Link href={`/professional/${t.teacher.slug}`} style={{ display: 'inline-flex' }}><Avatar name={t.teacher.name} photo={t.teacher.photo} size={40} /></Link>
                    : <Avatar name={t.teacherName || 'Teacher'} photo={null} size={40} />}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {t.teacher
                      ? <Link href={`/professional/${t.teacher.slug}`} style={{ fontSize: 15, fontWeight: 700, color: '#0F1923', textDecoration: 'none' }}>{t.teacher.name}</Link>
                      : <span style={{ fontSize: 15, fontWeight: 700, color: '#0F1923' }}>{t.teacherName} <span style={{ fontSize: 12, fontWeight: 600, color: '#64748B' }}>· not on DentistIn yet</span></span>}
                    {t.note && <span style={{ display: 'block', fontSize: 13, color: '#475569' }}>“{t.note}”</span>}
                  </div>
                  {!t.teacher && (
                    <a href={`https://wa.me/?text=${encodeURIComponent(`Respected ${t.teacherName}, I tagged you on DentistIn as the teacher who trained me. Many of your students are here. Please join us: ${inviteUrl}`)}`} target="_blank" rel="noreferrer" style={{ fontSize: 13, fontWeight: 700, color: '#15803D', textDecoration: 'none' }}>Invite</a>
                  )}
                  <RemoveTeacher id={t.id} />
                </div>
              ))}
              {tags.myTeachers.length < 10 && <TeacherBox />}
            </>
          )}
        </section>
      </main>
    </NationalShell>
  )
}
