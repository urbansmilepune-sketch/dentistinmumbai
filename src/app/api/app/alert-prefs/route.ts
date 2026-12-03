// GET /api/app/alert-prefs  (React Native app, Dec 2026)
// The dentist's alert switches: clinic phone alerts in the app (booking,
// change, review) and the DentistIn India alerts (same as /alerts on the
// website). Saved one switch at a time with POST /api/network-alerts/prefs.
// Stored in the existing dentists.network_alert_prefs column.
import { NextRequest, NextResponse } from 'next/server'
import { appDentist, fail, serviceDb } from '@/lib/appApi'
import { readPrefs } from '@/lib/networkAlerts'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)
  const { data, error } = await db.from('dentists').select('network_alert_prefs').eq('id', me.id).maybeSingle()
  if (error) return fail('Could not load your settings. Please try again.', 500)
  return NextResponse.json({ prefs: readPrefs(data?.network_alert_prefs) }, { headers: { 'Cache-Control': 'no-store' } })
}
