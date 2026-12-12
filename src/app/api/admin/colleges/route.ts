// Admin college list tools (12 Dec 2026).
//   GET  ?q=   search colleges (for "Same college as…" and Merge)
//   POST { action: 'merge', id, intoId }  a duplicate college → the right one
//        { action: 'rename', id, name, confirm? }  fix the spelling / confirm
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { adminMergeCollege, adminRenameCollege, searchColleges } from '@/lib/colleges'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json({ colleges: await searchColleges(String(request.nextUrl.searchParams.get('q') || ''), db) })
}

export async function POST(request: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const b = await request.json().catch(() => null) as { action?: unknown; id?: unknown; intoId?: unknown; name?: unknown; confirm?: unknown } | null
  const id = typeof b?.id === 'string' && /^[0-9a-f-]{36}$/i.test(b.id) ? b.id : ''
  if (!id) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  let res: { ok: boolean; error?: string }
  if (b?.action === 'merge' && typeof b.intoId === 'string' && /^[0-9a-f-]{36}$/i.test(b.intoId)) res = await adminMergeCollege(db, id, b.intoId)
  else if (b?.action === 'rename' && typeof b.name === 'string') res = await adminRenameCollege(db, id, b.name, b.confirm === true)
  else return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  if (!res.ok) return NextResponse.json({ error: res.error || 'Could not save.' }, { status: 400 })
  return NextResponse.json({ ok: true })
}
