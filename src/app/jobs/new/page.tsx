import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import JobForm, { type JobFormValues } from '@/components/national/jobs/JobForm'
import { adminDb, cityNameOf, getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { JOB_OPTIONS, countOpenSeekers, jobsEnabled, loadJob, posterFor } from '@/lib/jobs'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Post a Job | DentistIn India' }, robots: { index: false, follow: false } }

// Post a Job (?edit=<job id> edits one of yours). Dentist jobs board, 4 Dec 2026.
export default async function NewJobPage({ searchParams }: { searchParams: Promise<{ edit?: string; role?: string }> }) {
  if (!(await isNationalRequest())) notFound()
  if (!jobsEnabled()) notFound()
  const sp = await searchParams
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next={sp.edit ? `/jobs/new?edit=${sp.edit}` : '/jobs/new'} title="Posting a job is for dentists with a clinic" />
  const db = adminDb()
  const { poster, reason } = await posterFor(viewer.id, db)

  let initial: JobFormValues | undefined
  let jobId: string | undefined
  if (sp.edit) {
    const job = await loadJob(sp.edit, db)
    if (!job || job.poster.id !== viewer.id) notFound()
    jobId = job.id
    initial = {
      role: job.role, specialty: job.specialty, experience: job.experience, jobType: job.jobType,
      workDays: job.workDays, startTime: job.startTime, endTime: job.endTime,
      payUnit: job.payUnit, payMin: String(job.payMin), payMax: String(job.payMax), negotiable: job.negotiable,
      about: job.about || '', whatsappAlerts: job.whatsappAlerts,
      obsOpenTo: job.observership?.openTo || 'both', obsDays: String(job.observership?.days || 3),
      obsSeats: job.observership?.seats ? String(job.observership.seats) : '',
      free: job.observership ? job.observership.free : true, fee: job.observership && !job.observership.free ? String(job.observership.fee) : '',
    }
  }

  return (
    <NationalShell badge="Jobs">
      <main style={{ ...ui.page, maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Link href="/jobs" style={{ fontSize: 14, fontWeight: 600, color: '#1D4ED8', textDecoration: 'none' }}>← All Jobs</Link>
        <h1 style={ui.h1}>{jobId ? 'Edit Job' : 'Post a Job'}</h1>
        {!poster ? (
          <div style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={ui.sub}>{reason}</p>
            <Link href="/jobs" style={{ ...ui.btnGhost, alignSelf: 'flex-start' }}>See Jobs</Link>
          </div>
        ) : (
          <JobForm
            options={JOB_OPTIONS}
            clinicLine={[poster.clinicName, poster.areaName, cityNameOf(poster.city)].filter(Boolean).join(', ')}
            initial={initial ?? (sp.role === 'observership' ? {
              role: 'observership', specialty: 'general', experience: 'any', jobType: 'part_time',
              workDays: [1, 2, 3, 4, 5, 6], startTime: '10:00', endTime: '14:00',
              payUnit: 'visit', payMin: '', payMax: '', negotiable: false, about: '', whatsappAlerts: true,
              obsOpenTo: 'both', obsDays: '3', obsSeats: '2', free: true, fee: '',
            } : undefined)}
            jobId={jobId}
            openSeekers={jobId ? undefined : await countOpenSeekers(poster.city, viewer.id, db)}
          />
        )}
      </main>
    </NationalShell>
  )
}
