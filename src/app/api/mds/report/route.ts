// POST /api/mds/report { questionId, note? }  Report a Mistake (goes to Admin > MDS Questions).
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { reportQuestion } from '@/lib/mdsDaily'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const b = await request.json().catch(() => null) as { questionId?: unknown; note?: unknown } | null
  const ok = await reportQuestion(viewer.id, String(b?.questionId || ''), typeof b?.note === 'string' ? b.note : '')
  if (!ok) return NextResponse.json({ error: 'Could not send. Please try again.' }, { status: 400 })
  return NextResponse.json({ ok: true })
}
