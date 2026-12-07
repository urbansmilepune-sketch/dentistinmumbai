// POST /api/help/close { requestId, resolved } — the asker closes their request.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { requestId?: string; resolved?: boolean } | null
  const requestId = String(json?.requestId || '')
  if (!/^[0-9a-f-]{36}$/i.test(requestId)) return NextResponse.json({ error: 'Not found.' }, { status: 400 })
  const { error } = await adminDb().from('help_requests')
    .update({ status: json?.resolved === false ? 'closed' : 'resolved', resolved_at: new Date().toISOString() })
    .eq('id', requestId).eq('dentist_id', viewer.id)
  if (error) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
