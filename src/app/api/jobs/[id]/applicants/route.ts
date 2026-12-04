// GET /api/jobs/<id>/applicants  the clinic's applicants for one of its jobs.
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { CLOSE_REASONS, jobsEnabled, loadApplicants } from '@/lib/jobs'

export const dynamic = 'force-dynamic'

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!jobsEnabled()) return NextResponse.json({ error: 'Jobs open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const { id } = await params
  const res = await loadApplicants(viewer.id, id)
  if (!res) return NextResponse.json({ error: 'Job not found.' }, { status: 404 })
  return NextResponse.json({ ...res, closeReasons: CLOSE_REASONS }, { headers: { 'Cache-Control': 'no-store' } })
}
