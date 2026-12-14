import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { jobsEnabled, myJobs, posterFor } from '@/lib/jobs'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'My Jobs | DentistIn India' }, robots: { index: false, follow: false } }

const STATUS: Record<string, [string, string, string]> = {
  open: ['Open', '#DCFCE7', '#166534'], paused: ['Paused', '#FEF3C7', '#92400E'],
  filled: ['Filled', '#E0E7FF', '#3730A3'], closed: ['Closed', '#F1F5F9', '#475569'],
}

// The clinic's own jobs (dentist jobs board, 4 Dec 2026).
export default async function MyJobsPage() {
  if (!(await isNationalRequest())) notFound()
  if (!jobsEnabled()) notFound()
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next="/jobs/mine" title="My Jobs is for dentists" />
  const [jobs, post] = await Promise.all([myJobs(viewer.id), posterFor(viewer.id)])
  return (
    <NationalShell badge="Jobs">
      <main style={{ ...ui.page, maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <h1 style={{ ...ui.h1, margin: 0 }}>My Jobs</h1>
          {post.poster && <Link href="/jobs/new" style={ui.btn}>Post a Job</Link>}
        </div>
        {jobs.length === 0 ? (
          <div style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={ui.sub}>{post.poster ? 'You haven’t posted a job yet. Need an associate, consultant or locum? Post one free; Open to Work dentists in your city get an alert.' : post.reason}</p>
            <Link href="/jobs" style={{ ...ui.btnGhost, alignSelf: 'flex-start' }}>See All Jobs</Link>
          </div>
        ) : jobs.map(j => {
          const st = STATUS[j.open ? 'open' : j.status === 'open' ? 'closed' : j.status] || STATUS.closed
          return (
            <Link key={j.id} href={`/jobs/mine/${j.id}`} style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 4, textDecoration: 'none', color: '#0F1923' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontWeight: 800, fontSize: 16 }}>{j.title}</span>
                <span style={ui.pill(st[1], st[2])}>{st[0]}</span>
              </div>
              <div style={{ fontSize: 14, color: '#475569' }}>{j.payLine} · {j.timeLine}</div>
              <div style={{ fontSize: 14, color: '#334155' }}>
                {j.applicants} applicant{j.applicants === 1 ? '' : 's'}{j.newApplicants ? <b style={{ color: '#1877F2' }}> · {j.newApplicants} new</b> : null} · posted {j.postedAgo.toLowerCase()}
              </div>
            </Link>
          )
        })}
      </main>
    </NationalShell>
  )
}
