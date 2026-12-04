// GET  /api/jobs?city=&role=&spec=&exp=  open jobs, newest first (public; the app and /jobs use it)
// POST /api/jobs                         post a job (signed-in dentist with a clinic)
// Dentist jobs board (4 Dec 2026, src/lib/jobs.ts). Works with the website
// cookie session and the app's Bearer token (getViewerDentist).
import { NextRequest, NextResponse, after } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import {
  JOB_OPTIONS as OPTIONS_PAYLOAD,
  alertForNewJob, createJob, jobsEnabled, listOpenJobs, openJobCities, posterFor, readJobInput,
} from '@/lib/jobs'

export const dynamic = 'force-dynamic'
export const maxDuration = 120
const NO_STORE = { 'Cache-Control': 'no-store' }


export async function GET(request: NextRequest) {
  if (!jobsEnabled()) return NextResponse.json({ enabled: false, jobs: [], cities: [], options: OPTIONS_PAYLOAD }, { headers: NO_STORE })
  const sp = request.nextUrl.searchParams
  const viewer = await getViewerDentist()
  const db = adminDb()
  const [{ ready, jobs }, cities, post] = await Promise.all([
    listOpenJobs({ city: sp.get('city'), role: sp.get('role'), specialty: sp.get('spec'), experience: sp.get('exp') }, viewer?.id || null, db),
    openJobCities(db),
    viewer ? posterFor(viewer.id, db) : Promise.resolve({ poster: null, reason: 'Sign in to post a job.' }),
  ])
  return NextResponse.json({
    enabled: ready, jobs, cities, options: OPTIONS_PAYLOAD,
    signedIn: !!viewer, myCity: viewer?.city || null,
    canPost: !!post.poster, postReason: post.reason,
  }, { headers: NO_STORE })
}

export async function POST(request: NextRequest) {
  if (!jobsEnabled()) return NextResponse.json({ error: 'Jobs open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const input = readJobInput(await request.json().catch(() => null))
  if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 })
  const res = await createJob(viewer.id, input.value)
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  // Alerts to Open to Work dentists go out after the reply (at most one a day each).
  after(async () => {
    try { await alertForNewJob(res.job.id) } catch (err) { console.error('[jobs] alerts failed', (err as Error).message) }
  })
  return NextResponse.json({ success: true, job: res.job, matched: res.matched })
}
