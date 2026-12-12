// Admin "MDS Questions" (12 Dec 2026, Daily MDS Question).
//   GET  ?view=queue|draft|past|retired  questions, answers, % right, reports
//   POST { id?, subject, question, options[4], correct, explanation, reference?, checkedBy[] }  save
//   POST { id, action: 'retire' | 'restore' | 'unschedule' | 'report-fixed' | 'report-dismissed', reportId? }
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { MDS_SUBJECTS, adminQuestionAction, adminQuestions, adminSaveQuestion, readQuestionInput } from '@/lib/mdsDaily'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const v = request.nextUrl.searchParams.get('view')
  const view = v === 'draft' || v === 'past' || v === 'retired' ? v : 'queue'
  return NextResponse.json({ ...(await adminQuestions(db, view)), subjects: MDS_SUBJECTS }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const b = await request.json().catch(() => null) as Record<string, unknown> | null
  const id = typeof b?.id === 'string' && /^[0-9a-f-]{36}$/i.test(b.id) ? b.id : null
  if (b && typeof b.action === 'string') {
    if (!id) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
    const a = b.action
    if (!['retire', 'restore', 'unschedule', 'report-fixed', 'report-dismissed'].includes(a)) return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
    const res = await adminQuestionAction(db, id, a as 'retire', typeof b.reportId === 'string' ? b.reportId : undefined)
    return res.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: res.error }, { status: 400 })
  }
  const input = readQuestionInput(b)
  if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 })
  const res = await adminSaveQuestion(db, id, input.value)
  return res.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: res.error }, { status: 400 })
}
