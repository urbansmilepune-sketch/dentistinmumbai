// GET /api/jobs/mine  the clinic's own jobs with applicant counts.
import { NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { jobsEnabled, myJobs, posterFor } from '@/lib/jobs'

export const dynamic = 'force-dynamic'

export async function GET() {
  if (!jobsEnabled()) return NextResponse.json({ enabled: false, jobs: [] })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const [jobs, post] = await Promise.all([myJobs(viewer.id), posterFor(viewer.id)])
  return NextResponse.json({ enabled: true, jobs, canPost: !!post.poster, postReason: post.reason }, { headers: { 'Cache-Control': 'no-store' } })
}
