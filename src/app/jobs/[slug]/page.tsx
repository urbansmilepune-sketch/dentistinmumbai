import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import ApplyBox from '@/components/national/jobs/ApplyBox'
import ReportJob from '@/components/national/jobs/ReportJob'
import { ClinicMark, PAY_GREEN } from '@/components/national/jobs/JobCard'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { adminDb, getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { applyBlockReason, fmtDate, jobPostingJsonLd, jobsEnabled, loadJob, myApplication } from '@/lib/jobs'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const job = jobsEnabled() ? await loadJob(decodeURIComponent(slug)) : null
  if (!job) return { title: { absolute: 'Job not found | DentistIn India' }, robots: { index: false, follow: false } }
  const title = `${job.title} job at ${job.clinicName}, ${job.place} | DentistIn India`
  const description = `${job.title} at ${job.clinicName}, ${job.place}. ${job.jobTypeLabel}, ${job.timeLine}. Salary ${job.payLine}. Apply free on DentistIn.`
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `${NATIONAL_ORIGIN}${job.href}` },
    // Closed jobs leave Google straight away.
    robots: { index: job.open, follow: true },
    openGraph: { title, description, type: 'website', siteName: 'DentistIn India', url: `${NATIONAL_ORIGIN}${job.href}` },
  }
}

// One job (dentist jobs board, 4 Dec 2026). Public, with JobPosting data so
// Google can show it in job search. Apply needs a free sign-in.
export default async function JobPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await isNationalRequest())) notFound()
  if (!jobsEnabled()) notFound()
  const { slug } = await params
  const db = adminDb()
  const job = await loadJob(decodeURIComponent(slug), db)
  if (!job) notFound()
  const viewer = await getViewerDentist()
  if (viewer && viewer.id !== job.poster.id) {
    const { data: blocks } = await db.from('dentist_blocks').select('blocker_id')
      .or(`and(blocker_id.eq.${viewer.id},blocked_id.eq.${job.poster.id}),and(blocker_id.eq.${job.poster.id},blocked_id.eq.${viewer.id})`).limit(2)
    if ((blocks || []).length) notFound()
  }
  const isOwner = !!viewer && viewer.id === job.poster.id
  const applied = viewer && !isOwner ? await myApplication(db, job.id, viewer.id) : null

  const obs = job.observership
  const block = viewer ? applyBlockReason(job.role, obs?.openTo, viewer.student ? 'student' : 'dentist') : null
  const state = !viewer ? { kind: 'signin' as const, next: job.href }
    : isOwner ? { kind: 'owner' as const, jobId: job.id }
    : applied ? { kind: 'applied' as const, conversationId: applied.conversationId, status: applied.status, appId: applied.id, observership: !!obs, startLine: applied.startDate ? fmtDate(applied.startDate) : undefined }
    : !job.open ? { kind: 'closed' as const, reason: obs ? 'This observership is not taking requests now.' : 'This job is no longer taking applications.' }
    : block ? { kind: 'closed' as const, reason: block }
    : { kind: 'apply' as const, jobId: job.id, clinic: job.clinicName, observership: !!obs }

  const row = (icon: string, text: string) => (
    <div style={{ display: 'flex', gap: 10, fontSize: 15, color: '#334155', lineHeight: 1.5 }}><span aria-hidden>{icon}</span><span>{text}</span></div>
  )

  return (
    <NationalShell badge="Jobs">
      {job.open && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jobPostingJsonLd(job)).replace(/</g, '\\u003c') }} />
      )}
      <main style={{ ...ui.page, maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Link href="/jobs" style={{ fontSize: 14, fontWeight: 600, color: '#1D4ED8', textDecoration: 'none' }}>← All Jobs</Link>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <ClinicMark name={job.clinicName} photo={job.poster.photo} size={52} />
          <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
              {job.clinicName}
              {job.poster.verified && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, background: '#D9EDFB', color: '#1877F2', borderRadius: 6, padding: '1px 6px' }}>Verified</span>}
            </div>
            <div style={{ fontSize: 14, color: '#475569' }}>
              {job.place} · {job.poster.slug ? <Link href={`/professional/${job.poster.slug}`} style={{ color: '#1D4ED8' }}>{job.poster.name}</Link> : job.poster.name}
            </div>
          </div>
        </div>
        <div>
          <h1 style={{ ...ui.h1, marginBottom: 4 }}>{job.title}</h1>
          <div style={{ fontWeight: 800, fontSize: 18, color: PAY_GREEN }}>{job.payLine}</div>
          {!job.open && <div style={{ marginTop: 8, ...ui.pill('#FEF3C7', '#92400E') }}>{job.status === 'filled' ? 'Position filled' : job.status === 'paused' ? 'Paused' : 'Closed'}</div>}
        </div>
        <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {row('🕘', `${job.jobTypeLabel}${obs ? ' per visit' : ''} · ${job.daysLine}, ${job.hoursLine}`)}
          {row('🦷', `${job.roleLabel}${job.specialty !== 'general' ? ` · ${job.specialtyLabel}` : ' · General'}`)}
          {obs && row('👤', `Open to ${obs.openToLabel.toLowerCase()}${obs.seats ? ` · ${obs.seats} seat${obs.seats === 1 ? '' : 's'} a month` : ''}`)}
          {!obs && job.experienceLabel && row('🎓', `Experience: ${job.experienceLabel}`)}
          {row('📍', job.place)}
          {row('👥', `${job.applicants} applied · posted ${job.postedAgo.toLowerCase()}`)}
        </section>
        {job.about && <p style={{ ...ui.sub, whiteSpace: 'pre-wrap', color: '#334155' }}>{job.about}</p>}
        {obs && (
          <section style={{ ...ui.card, fontSize: 14, color: '#334155', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <b>Clinic rules</b>
            <span>✓ No photos of patients</span><span>✓ Watch only, no treatment</span><span>✓ Patients are asked before an observer sits in</span>
            {!obs.free && <span style={{ marginTop: 4 }}>The fee is paid to the clinic directly. dentistIN takes nothing.</span>}
          </section>
        )}
        <ApplyBox initial={state} />
        <p style={{ margin: 0, fontSize: 13, color: '#64748B' }}>{obs ? 'dentistIN never charges anyone to request an observership.' : 'DentistIn never charges dentists to apply.'}</p>
        {!isOwner && <ReportJob jobId={job.id} signedIn={!!viewer} />}
      </main>
    </NationalShell>
  )
}
