// POST /api/mds/answer { questionId, choice: 0-3 }  answer today's question once.
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { answerDaily } from '@/lib/mdsDaily'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const b = await request.json().catch(() => null) as { questionId?: unknown; choice?: unknown } | null
  const res = await answerDaily(viewer.id, String(b?.questionId || ''), Number(b?.choice))
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ ok: true, view: res.view })
}
