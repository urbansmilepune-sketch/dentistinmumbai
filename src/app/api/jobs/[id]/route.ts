// GET   /api/jobs/<id or slug>   one job + the viewer's state (applied? owner?)
// PATCH /api/jobs/<id>           edit (owner)
// POST  /api/jobs/<id>           { action: 'pause' | 'resume' | 'renew' | 'close', reason?, hiredId? } (owner)
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { jobAction, jobsEnabled, loadJob, myApplication, readJobInput, updateJob, type JobAction } from '@/lib/jobs'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!jobsEnabled()) return NextResponse.json({ error: 'Jobs open soon.' }, { status: 503 })
  const { id } = await params
  const db = adminDb()
  const job = await loadJob(decodeURIComponent(id), db)
  if (!job) return NextResponse.json({ error: 'This job isn’t on DentistIn any more.' }, { status: 404 })
  const viewer = await getViewerDentist()
  const isOwner = !!viewer && viewer.id === job.poster.id
  const applied = viewer && !isOwner ? await myApplication(db, job.id, viewer.id) : null
  let applyReason: string | null = null
  if (!viewer) applyReason = 'Sign in to apply.'
  else if (isOwner) applyReason = 'This is your job.'
  else if (!job.open) applyReason = 'This job is no longer taking applications.'
  else if (viewer.student && job.role !== 'internship') applyReason = 'Students can apply to internships. This job needs a registered dentist.'
  return NextResponse.json({ job, isOwner, applied, canApply: !applyReason && !applied, applyReason }, { headers: NO_STORE })
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!jobsEnabled()) return NextResponse.json({ error: 'Jobs open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const { id } = await params
  const input = readJobInput(await request.json().catch(() => null))
  if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 })
  const res = await updateJob(viewer.id, id, input.value)
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ success: true, job: res.job })
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!jobsEnabled()) return NextResponse.json({ error: 'Jobs open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => null) as { action?: unknown; reason?: unknown; hiredId?: unknown } | null
  const action = typeof body?.action === 'string' ? body.action : ''
  if (!['pause', 'resume', 'renew', 'close'].includes(action)) return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
  const res = await jobAction(viewer.id, id, action as JobAction, {
    reason: typeof body?.reason === 'string' ? body.reason : undefined,
    hiredId: typeof body?.hiredId === 'string' ? body.hiredId : null,
  })
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ success: true, job: res.job })
}
