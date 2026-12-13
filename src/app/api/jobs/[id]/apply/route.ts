// POST /api/jobs/<id>/apply  { note?, sharePhone?, startDate? (observership, YYYY-MM-DD) }
// Sends the dentist's profile + note to the clinic as a private chat.
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { applyToJob, jobsEnabled } from '@/lib/jobs'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!jobsEnabled()) return NextResponse.json({ error: 'Jobs open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in to apply.' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => null) as { note?: unknown; sharePhone?: unknown; startDate?: unknown } | null
  const res = await applyToJob({ id: viewer.id, name: viewer.name }, id, typeof body?.note === 'string' ? body.note : '', body?.sharePhone === true, undefined, body?.startDate)
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ success: true, conversationId: res.conversationId })
}
