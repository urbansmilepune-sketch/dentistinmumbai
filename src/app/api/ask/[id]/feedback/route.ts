// POST /api/ask/<id>/feedback — { kind: 'helpful' } from the asker, or
// { kind: 'report', note } from any signed-in dentist ("Report a mistake").
// Reported answers are listed by: select * from ask_questions where reported;
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { kind?: string; note?: string } | null

  const db = adminDb()
  const { data: q } = await db.from('ask_questions').select('id, dentist_id').eq('id', id).maybeSingle()
  if (!q) return NextResponse.json({ error: 'Question not found.' }, { status: 404 })

  if (json?.kind === 'helpful') {
    if (q.dentist_id !== viewer.id) return NextResponse.json({ error: 'Only the person who asked can mark this.' }, { status: 403 })
    const { error } = await db.from('ask_questions').update({ helpful: true }).eq('id', id)
    if (error) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
    return NextResponse.json({ ok: true })
  }
  if (json?.kind === 'report') {
    const note = String(json.note || '').trim().slice(0, 1000)
    const { error } = await db.from('ask_questions').update({ reported: true, report_note: note ? `${viewer.name}: ${note}` : viewer.name }).eq('id', id)
    if (error) return NextResponse.json({ error: 'Could not send. Please try again.' }, { status: 500 })
    return NextResponse.json({ ok: true })
  }
  return NextResponse.json({ error: 'Unknown feedback.' }, { status: 400 })
}
