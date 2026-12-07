// Week-12 tracking (6 Dec 2026): install date and time in the app.
//
// One database row per dentist per day (dentist_app_days), added to through
// app_activity_ping() (supabase/migrations/20261206150000_week12_tracking.sql).
// Every app build loads Home when it opens, so the Home route marks the day as
// "opened" (and the first ever open as the install date). App builds from
// 6 Dec 2026 also send the seconds the app was on screen to /api/app/activity.
//
// Team members (reception, associates) are not counted: the gate counts
// dentists. Before the SQL runs, the ping fails quietly and nothing breaks.

import type { SupabaseClient } from '@supabase/supabase-js'

let warned = false

export async function recordAppActivity(db: SupabaseClient, dentistId: string, opts: { seconds?: number; open?: boolean; platform?: string | null }): Promise<void> {
  const seconds = Math.max(0, Math.min(900, Math.round(Number(opts.seconds) || 0)))
  if (!opts.open && seconds === 0) return
  const platform = opts.platform === 'ios' || opts.platform === 'android' ? opts.platform : null
  const { error } = await db.rpc('app_activity_ping', { p_dentist: dentistId, p_seconds: seconds, p_open: !!opts.open, p_platform: platform })
  if (error && !warned) {
    warned = true
    console.error('[appActivity] not recorded (run week12-tracking/1-run-in-supabase.sql?)', error.message)
  }
}

/** The phone's platform from the app's request headers, when it says. */
export function appPlatform(header: string | null): string | null {
  const p = (header || '').toLowerCase()
  return p === 'ios' || p === 'android' ? p : null
}
