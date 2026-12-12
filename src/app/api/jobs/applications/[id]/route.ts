// POST /api/jobs/applications/<id>  { action: 'shortlist' | 'not_suitable' | 'undo' | 'accept' | 'complete' } (the clinic)
// accept / complete are for observerships (12 Dec 2026); complete makes the certificate.
// Not Suitable sends the applicant a polite note in the chat.
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { applicationAction, jobsEnabled, type ApplicationAction } from '@/lib/jobs'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!jobsEnabled()) return NextResponse.json({ error: 'Jobs open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => null) as { action?: unknown } | null
  const action = typeof body?.action === 'string' ? body.action : ''
  if (!['shortlist', 'not_suitable', 'undo', 'accept', 'complete'].includes(action)) return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
  const res = await applicationAction(viewer.id, id, action as ApplicationAction)
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ success: true, status: res.status })
}
