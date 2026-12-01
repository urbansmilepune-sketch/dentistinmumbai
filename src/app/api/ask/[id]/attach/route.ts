// POST /api/ask/<id>/attach — { caseId } attaches the asker's answer to one
// of their own cases as an "Evidence note" (case_evidence_notes).
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { caseId?: string } | null
  const caseId = String(json?.caseId || '')

  const db = adminDb()
  const { data: q } = await db.from('ask_questions').select('id, dentist_id, status').eq('id', id).maybeSingle()
  if (!q || q.dentist_id !== viewer.id) return NextResponse.json({ error: 'Question not found.' }, { status: 404 })
  if (q.status !== 'answered') return NextResponse.json({ error: 'Only answers with sources can be attached.' }, { status: 400 })
  const { data: c } = await db.from('cases').select('id, dentist_id').eq('id', caseId).maybeSingle()
  if (!c || c.dentist_id !== viewer.id) return NextResponse.json({ error: 'You can attach answers to your own cases only.' }, { status: 403 })

  const { error } = await db.from('case_evidence_notes').insert({ case_id: caseId, question_id: id, dentist_id: viewer.id })
  if (error && error.code !== '23505') return NextResponse.json({ error: 'Could not attach. Please try again.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
