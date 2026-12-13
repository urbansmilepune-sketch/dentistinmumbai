import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import ApplicantsManager from '@/components/national/jobs/ApplicantsManager'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { jobsEnabled, loadApplicants } from '@/lib/jobs'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Applicants | DentistIn India' }, robots: { index: false, follow: false } }

// One of the clinic's jobs with its applicants (dentist jobs board, 4 Dec 2026).
export default async function JobApplicantsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ posted?: string }> }) {
  if (!(await isNationalRequest())) notFound()
  if (!jobsEnabled()) notFound()
  const { id } = await params
  const sp = await searchParams
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next={`/jobs/mine/${id}`} title="Sign in to see your applicants" />
  const res = await loadApplicants(viewer.id, id)
  if (!res) notFound()
  const posted = typeof sp.posted === 'string' && /^\d+$/.test(sp.posted) ? Number(sp.posted) : null
  return (
    <NationalShell badge="Jobs">
      <main style={{ ...ui.page, maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Link href="/jobs/mine" style={{ fontSize: 14, fontWeight: 600, color: '#1D4ED8', textDecoration: 'none' }}>← My Jobs</Link>
        <ApplicantsManager job={res.job} applicants={res.applicants} posted={posted} />
      </main>
    </NationalShell>
  )
}
