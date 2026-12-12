// Admin "Student IDs" queue (12 Dec 2026).
//   GET  ?view=pending|approved|rejected  students + their college, counts,
//        and colleges students added that nobody confirmed yet
//   POST { id, action: 'approve' | 'reject' | 'revoke', note?, collegeId? }
//        approve sets dentists.student_verified_at (the verified-student flag)
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { adminDecideStudentId, adminNewColleges, adminStudentIds } from '@/lib/colleges'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const v = request.nextUrl.searchParams.get('view')
  const view = v === 'approved' || v === 'rejected' ? v : 'pending'
  const [list, colleges] = await Promise.all([adminStudentIds(db, view), adminNewColleges(db)])
  return NextResponse.json({ ...list, newColleges: colleges }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null) as { id?: unknown; action?: unknown; note?: unknown; collegeId?: unknown } | null
  const id = typeof body?.id === 'string' ? body.id : ''
  const action = body?.action
  if (!/^[0-9a-f-]{36}$/i.test(id) || (action !== 'approve' && action !== 'reject' && action !== 'revoke')) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }
  const res = await adminDecideStudentId(db, id, action, {
    note: typeof body?.note === 'string' ? body.note : undefined,
    collegeId: typeof body?.collegeId === 'string' ? body.collegeId : null,
  })
  if (!res.ok) return NextResponse.json({ error: res.error || 'Could not save.' }, { status: 400 })
  return NextResponse.json({ ok: true })
}
