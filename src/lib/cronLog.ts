// Nightly job log for the admin Command centre (1 Dec 2026).
//
// Every Vercel cron route exports `GET = withCronLog('<job>', handler)`.
// After each real run (not a 401 from a stranger hitting the URL) one row
// goes into cron_runs: job, ok, how long it took and a short detail. The
// admin "Site health" card reads the latest row per job and flags jobs that
// failed or did not run on time.
//
// Logging is best-effort: before the SQL file runs (no cron_runs table) the
// insert fails quietly and the cron behaves exactly as before.

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

/** Every cron in vercel.json, how often it should run, and a plain label. */
export const CRON_JOBS: { job: string; label: string; everyHours: number }[] = [
  { job: 'whatsapp-reminders', label: 'Booking WhatsApp Retries (Every 5 min)', everyHours: 1 },
  { job: 'health-check', label: 'Health Check', everyHours: 24 },
  { job: 'profile-reminder', label: 'Profile Reminders', everyHours: 24 },
  { job: 'appointment-reminders', label: 'Appointment Reminders (Evening)', everyHours: 24 },
  { job: 'appointment-reminders-morning', label: 'Appointment Reminders (Morning)', everyHours: 24 },
  { job: 'birthday-wishes', label: 'Birthday Wishes', everyHours: 24 },
  { job: 'post-treatment-followup', label: 'Post-Treatment Follow-Up', everyHours: 24 },
  { job: 'recalls', label: 'Recalls', everyHours: 24 },
  { job: 'case-followup-reminders', label: 'Case Follow-Up Reminders', everyHours: 24 },
  { job: 'event-alerts', label: 'Event Alerts', everyHours: 24 },
  { job: 'activity-summary', label: '7 PM activity summary', everyHours: 24 },
  { job: 'first-case-nudge', label: 'First-Case Nudge', everyHours: 24 },
  { job: 'consultant-reminders', label: 'Consultant Visit Reminders', everyHours: 24 },
  { job: 'job-alerts', label: 'Job Alerts + Job Expiry (7 PM)', everyHours: 24 },
  { job: 'rank-scores', label: 'Rank Scores', everyHours: 24 },
  { job: 'inventory-alerts', label: 'Inventory Alerts', everyHours: 24 },
  { job: 'enquiry-reminders', label: 'Enquiry Call-Back Reminders (8:15 AM)', everyHours: 24 },
  { job: 'week-recap', label: 'Monday Week Recap', everyHours: 24 * 7 },
  { job: 'follow-digest', label: 'Monday Follow Digest', everyHours: 24 * 7 },
  { job: 'community-weekly', label: 'Monday Community Nudge', everyHours: 24 * 7 },
  { job: 'event-search', label: 'Monthly Event Search', everyHours: 24 * 31 },
  { job: 'mds-reminders', label: 'Daily MDS Question Reminders (Hourly)', everyHours: 2 },
]

type Handler = (request: NextRequest) => Promise<Response> | Response

async function record(job: string, ok: boolean, ms: number, detail: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return
  try {
    const db = createClient(url, key, { auth: { persistSession: false } })
    await db.from('cron_runs').insert({ job, ok, ms, detail: detail.slice(0, 300) })
    // The 5-minute job adds ~290 rows a day: once a day, drop rows over 60 days old.
    if (job === 'health-check') {
      await db.from('cron_runs').delete().lt('created_at', new Date(Date.now() - 60 * 86400000).toISOString())
    }
  } catch {
    // Table missing or network blip: never affects the cron itself.
  }
}

export function withCronLog(job: string, handler: Handler) {
  return async function GET(request: NextRequest): Promise<Response> {
    const started = Date.now()
    try {
      const res = await handler(request)
      // A stranger hitting the URL gets 401/403; that is not a run.
      if (res.status !== 401 && res.status !== 403) {
        let detail = `HTTP ${res.status}`
        try {
          const body = await res.clone().text()
          if (body) detail += ' ' + body.replace(/\s+/g, ' ').slice(0, 240)
        } catch { /* body not readable */ }
        await record(job, res.status < 400, Date.now() - started, detail)
      }
      return res
    } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      await record(job, false, Date.now() - started, 'Crashed: ' + String(err?.message || err))
      return NextResponse.json({ error: 'Cron failed' }, { status: 500 })
    }
  }
}
