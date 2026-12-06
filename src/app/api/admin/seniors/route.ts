// Admin › Seniors (6 Dec 2026, features dentists will love, round 2).
// GET: active seniors with this month's case count.
// POST {ref, line}: mark a dentist (profile link or slug) as a senior.
// DELETE ?id=: stop featuring them (kept, active = false).
import { NextResponse, type NextRequest } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { loadSeniors } from '@/lib/seniors'
import { dentistFromRef } from '@/lib/adminRefs'

export const dynamic = 'force-dynamic'

export async function GET() {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(await loadSeniors(db, { withCounts: true }))
}

export async function POST(req: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const d = await dentistFromRef(db, String(body.ref || ''))
  if (!d) return NextResponse.json({ error: 'No dentist found for that link or slug.' }, { status: 404 })
  const line = String(body.line || '').replace(/\s+/g, ' ').trim().slice(0, 80) || null
  const { error } = await db.from('network_seniors').upsert({ dentist_id: d.id, line, active: true, added_by: 'admin' }, { onConflict: 'dentist_id' })
  if (error) return NextResponse.json({ error: 'Could not save. Has the round 2 SQL been run?' }, { status: 500 })
  return NextResponse.json({ ok: true, name: d.name })
}

export async function DELETE(req: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  await db.from('network_seniors').update({ active: false }).eq('dentist_id', id)
  return NextResponse.json({ ok: true })
}
