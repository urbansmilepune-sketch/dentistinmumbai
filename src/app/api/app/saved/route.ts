// GET /api/app/saved  (React Native app, Dec 2026)
// The signed-in dentist's saved cases, newest first, with one photo each.
// Same list as the website's /cases/saved.
import { NextRequest, NextResponse } from 'next/server'
import { appDentist, fail, serviceDb } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

type Row = { case_id: string; created_at: string; cases: { id: string; title: string | null; specialty: string | null; status: string | null } | { id: string; title: string | null; specialty: string | null; status: string | null }[] | null }

export async function GET(request: NextRequest) {
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)
  const { data, error } = await db.from('case_saves')
    .select('case_id, created_at, cases:case_id(id, title, specialty, status)')
    .eq('dentist_id', me.id).order('created_at', { ascending: false }).limit(200)
  if (error) return fail('Could not load saved cases. Please try again.', 500)
  const rows = (data || []) as unknown as Row[]
  const ids = rows.map(r => r.case_id)
  const thumbs = new Map<string, string>()
  if (ids.length) {
    const { data: photos } = await db.from('case_photos').select('case_id, url, kind, display_order').in('case_id', ids).order('display_order')
    for (const p of (photos || []) as Array<{ case_id: string; url: string; kind: string }>) {
      if (!thumbs.has(p.case_id) || p.kind === 'before' || p.kind === 'after') thumbs.set(p.case_id, p.url)
    }
  }
  const cases = rows.flatMap(r => {
    const c = Array.isArray(r.cases) ? r.cases[0] : r.cases
    if (!c) return []
    return [{ id: c.id, title: c.title || 'Case', specialty: c.specialty, status: c.status || 'approved', savedAt: r.created_at, photo: thumbs.get(r.case_id) ?? null }]
  })
  return NextResponse.json({ cases }, { headers: { 'Cache-Control': 'no-store' } })
}
