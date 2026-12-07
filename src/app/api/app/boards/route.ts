// GET /api/app/boards?scope=city|india|college&m=YYYY-MM  (React Native app,
// 7 Dec 2026): Top Helpers board, as on dentistinindia.in/boards.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { loadBoard, monthLabel, parseMonth, previousMonth, type BoardScope } from '@/lib/boards'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const db = adminDb()
  const { data: me } = await db.from('dentists').select('college').eq('id', viewer.id).maybeSingle()
  const college = (me as { college?: string | null } | null)?.college || null
  const scopes: Array<{ key: BoardScope; label: string }> = [
    ...(viewer.city ? [{ key: 'city' as const, label: 'My City' }] : []),
    { key: 'india', label: 'All India' },
    ...(college ? [{ key: 'college' as const, label: 'My College' }] : []),
  ]
  const asked = request.nextUrl.searchParams.get('scope') as BoardScope
  const scope: BoardScope = scopes.some(s => s.key === asked) ? asked : scopes[0].key
  const month = parseMonth(request.nextUrl.searchParams.get('m'))
  const board = await loadBoard({ scope, city: viewer.city, college, month, viewerId: viewer.id }, db)
  const thisMonth = parseMonth(null)
  const prev = previousMonth(thisMonth)
  return NextResponse.json({
    scopes, board, viewerId: viewer.id,
    months: [{ key: thisMonth, label: monthLabel(thisMonth) }, { key: prev, label: monthLabel(prev) }],
  }, { headers: { 'Cache-Control': 'no-store' } })
}
