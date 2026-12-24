// GET /api/admin/ceo?view=home|usage|sponsor|pune&period=7|30|90&type=all|practising|no_clinic|student&city=<slug>
// CEO admin screens (9 Dec 2026). All numbers from src/lib/adminCeo.ts.
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { loadCeoHome, loadPuneScoreboard, loadSponsor, loadUsage, normalizeCeoPeriod, normalizeTypeFilter } from '@/lib/adminCeo'
import { CITY_CONFIGS } from '@/config/cities'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const sp = request.nextUrl.searchParams
  const cityRaw = sp.get('city')
  const city = cityRaw && cityRaw in CITY_CONFIGS ? cityRaw : null
  const type = normalizeTypeFilter(sp.get('type'))
  try {
    switch (sp.get('view')) {
      case 'usage': return NextResponse.json(await loadUsage(db, { type, city }))
      case 'sponsor': return NextResponse.json(await loadSponsor(db))
      case 'pune': return NextResponse.json(await loadPuneScoreboard(db))
      default: return NextResponse.json(await loadCeoHome(db, { period: normalizeCeoPeriod(sp.get('period')), type, city }))
    }
  } catch (err) {
    console.error('[admin/ceo]', err)
    return NextResponse.json({ error: 'Could not load the numbers. Try again in a minute.' }, { status: 500 })
  }
}
