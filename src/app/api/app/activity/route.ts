// POST /api/app/activity { seconds }  (React Native app, builds from 6 Dec 2026)
// Time the app was on screen since its last report, at most 15 minutes per
// call. Added to the dentist's one row for today (src/lib/appActivity.ts).
// Team members get a quiet OK and nothing is stored: the gate counts dentists.

import { NextRequest, NextResponse } from 'next/server'
import { appMember, fail, serviceDb } from '@/lib/appApi'
import { appPlatform, recordAppActivity } from '@/lib/appActivity'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const db = serviceDb()
  const me = await appMember(request, db)
  if (!me) return fail('Please sign in again.', 401)
  let seconds = 0
  try {
    const b = await request.json()
    seconds = Number(b?.seconds) || 0
  } catch { /* empty body: nothing to add */ }
  if (!me.role) await recordAppActivity(db, me.id, { seconds, platform: appPlatform(request.headers.get('x-dentistin-app-platform')) })
  return NextResponse.json({ ok: true })
}
