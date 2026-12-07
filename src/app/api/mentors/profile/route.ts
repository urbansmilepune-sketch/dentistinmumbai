// POST /api/mentors/profile { topics, note, open, max } — switch Mentor on
// or off, and set the topics (registration-checked practising dentists only).
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { canMentor } from '@/lib/mentors'
import { SPECIALTIES } from '@/lib/dentalSpecialties'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const db = adminDb()
  const { data: d } = await db.from('dentists').select('verified_at, is_verified, account_type').eq('id', viewer.id).maybeSingle()
  if (!canMentor(d)) return NextResponse.json({ error: 'Mentors need a checked registration number. Verify your registration first.' }, { status: 403 })
  const json = await request.json().catch(() => null) as { topics?: unknown; note?: unknown; open?: unknown; max?: unknown } | null
  const valid = new Set(SPECIALTIES.map(s => s.slug))
  const topics = Array.isArray(json?.topics) ? Array.from(new Set((json!.topics as unknown[]).map(String).filter(t => valid.has(t)))).slice(0, 5) : []
  const open = json?.open !== false
  if (open && !topics.length) return NextResponse.json({ error: 'Pick at least one topic you can help with.' }, { status: 400 })
  const note = String(json?.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 300) || null
  const max = Math.min(20, Math.max(1, Math.round(Number(json?.max) || 5)))
  const { error } = await db.from('mentor_profiles').upsert({ dentist_id: viewer.id, topics, note, open, max_mentees: max, updated_at: new Date().toISOString() })
  if (error) return NextResponse.json({ error: isMissingColumnError(error) ? 'Mentors open after a quick update. Please try again later.' : 'Could not save. Please try again.' }, { status: isMissingColumnError(error) ? 503 : 500 })
  return NextResponse.json({ ok: true })
}
