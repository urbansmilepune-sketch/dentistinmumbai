// GET /api/admin/week12  Admin › Week-12 Dentists (6 Dec 2026).
import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { loadWeek12Report } from '@/lib/adminWeek12'

export const dynamic = 'force-dynamic'

export async function GET() {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(await loadWeek12Report(db))
}
