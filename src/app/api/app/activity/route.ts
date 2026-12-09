// POST /api/app/activity { seconds }  (React Native app, builds from 6 Dec 2026)
// Time the app was on screen since its last report, at most 15 minutes per
// call. Added to the dentist's one row for today (src/lib/appActivity.ts).
// Team members get a quiet OK and nothing is stored: the gate counts dentists.
// App builds from 9 Dec 2026 also send { screen } when the dentist opens a
// screen, and every report marks them online (CEO admin › Live & Usage).

import { NextRequest, NextResponse } from 'next/server'
import { appMember, fail, serviceDb } from '@/lib/appApi'
import { appPlatform, recordAppActivity } from '@/lib/appActivity'
import { pageKey, recordPresence } from '@/lib/presence'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const db = serviceDb()
  const me = await appMember(request, db)
  if (!me) return fail('Please sign in again.', 401)
  let seconds = 0
  let screen: string | null = null
  try {
    const b = await request.json()
    seconds = Number(b?.seconds) || 0
    screen = typeof b?.screen === 'string' ? b.screen : null
  } catch { /* empty body: nothing to add */ }
  if (!me.role) {
    if (seconds > 0) await recordAppActivity(db, me.id, { seconds, platform: appPlatform(request.headers.get('x-dentistin-app-platform')) })
    await recordPresence(db, me.id, { surface: 'app', page: pageKey('app', screen ?? '/home'), newPage: !!screen })
  }
  return NextResponse.json({ ok: true })
}
