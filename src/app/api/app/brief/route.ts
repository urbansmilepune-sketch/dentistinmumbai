// GET /api/app/brief  (React Native app, 7 Dec 2026): the daily 2-minute
// brief (one case, one tip, one question), as on dentistinindia.in/brief.
import { NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { loadDailyBrief } from '@/lib/dailyBrief'
import { touchNetworkSeen } from '@/lib/networkAlerts'
import { appCaseId } from '@/lib/appLinks'

export const dynamic = 'force-dynamic'

export async function GET() {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const brief = await loadDailyBrief({ id: viewer.id })
  await touchNetworkSeen(viewer.id)
  return NextResponse.json({
    ...brief,
    caseItem: brief.caseItem ? { ...brief.caseItem, id: appCaseId(brief.caseItem.href) } : null,
    tip: { ...brief.tip, caseId: appCaseId(brief.tip.href) },
  }, { headers: { 'Cache-Control': 'no-store' } })
}
