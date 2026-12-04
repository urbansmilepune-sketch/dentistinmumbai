// POST /api/jobs/<id>/report  { reason }  Three reports pause a job until admin looks.
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { jobsEnabled, reportJob } from '@/lib/jobs'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!jobsEnabled()) return NextResponse.json({ error: 'Jobs open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in to report.' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => null) as { reason?: unknown } | null
  const res = await reportJob(viewer.id, id, typeof body?.reason === 'string' ? body.reason : '')
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 })
  return NextResponse.json({ success: true })
}
