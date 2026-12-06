// POST /api/help { kind, body, area, neededBy } — ask nearby colleagues for help.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { HELP_KINDS } from '@/lib/help'
import { privacyProblem } from '@/lib/corner'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { kind?: string; body?: string; area?: string; neededBy?: string } | null
  const kind = HELP_KINDS.some(k => k.key === json?.kind) ? json!.kind : null
  if (!kind) return NextResponse.json({ error: 'Pick what kind of help you need.' }, { status: 400 })
  const body = String(json?.body || '').replace(/\r\n/g, '\n').trim()
  if (body.length < 10) return NextResponse.json({ error: 'Say a little more about what you need.' }, { status: 400 })
  if (body.length > 600) return NextResponse.json({ error: 'Keep it under 600 characters.' }, { status: 400 })
  const problem = privacyProblem(body)
  if (problem) return NextResponse.json({ error: problem.replace('Never share patient details here.', 'Your number is shared only with the colleague you accept.') }, { status: 400 })
  if (!viewer.city) return NextResponse.json({ error: 'Add your city to your profile first, so nearby colleagues can see your request.' }, { status: 400 })
  const area = String(json?.area || '').replace(/\s+/g, ' ').trim().slice(0, 80) || null
  const neededBy = /^\d{4}-\d{2}-\d{2}$/.test(String(json?.neededBy || '')) ? json!.neededBy : null
  const db = adminDb()
  const { count, error: cErr } = await db.from('help_requests').select('id', { count: 'exact', head: true }).eq('dentist_id', viewer.id).eq('status', 'open')
  if (cErr && isMissingColumnError(cErr)) return NextResponse.json({ error: 'Help requests open after a quick update.' }, { status: 503 })
  if ((count ?? 0) >= 2) return NextResponse.json({ error: 'You already have 2 open requests. Close one first.' }, { status: 429 })
  const { error } = await db.from('help_requests').insert({ dentist_id: viewer.id, kind, body, city: viewer.city, area, needed_by: neededBy })
  if (error) return NextResponse.json({ error: 'Could not post. Please try again.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
