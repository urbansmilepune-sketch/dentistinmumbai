// POST /api/mds/prefs { show?: boolean, reminderHour?: 6-21 | null }
// Show the Daily MDS Question on my home, and the daily reminder hour (IST).
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { setDailyPrefs } from '@/lib/mdsDaily'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const b = await request.json().catch(() => null) as { show?: unknown; reminderHour?: unknown } | null
  const ok = await setDailyPrefs(viewer.id, {
    show: typeof b?.show === 'boolean' ? b.show : undefined,
    reminderHour: b?.reminderHour === null ? null : typeof b?.reminderHour === 'number' ? b.reminderHour : undefined,
  })
  if (!ok) return NextResponse.json({ error: 'Could not save.' }, { status: 400 })
  return NextResponse.json({ ok: true })
}
