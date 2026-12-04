// Vercel cron, daily 7 PM IST (13:30 UTC). Dentist jobs board (4 Dec 2026):
//   1. Jobs past 30 days close; applicants still waiting get a polite note.
//      Jobs closing within 5 days ask the clinic "Still hiring?" once.
//   2. Evening round-up: every Open to Work dentist with matching jobs they
//      haven't heard about gets ONE alert ("3 new jobs in Pune for you"),
//      unless they already had a job alert today.
// Nothing happens until JOBS_ENABLED=true. ?dry=1 counts without sending.
import { NextRequest, NextResponse } from 'next/server'
import { withCronLog } from '@/lib/cronLog'
import { adminDb } from '@/lib/national'
import { eveningRoundup, expireAndNudge, jobsEnabled } from '@/lib/jobs'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

async function handler(request: NextRequest) {
  const authHeader = request.headers.get('authorization') || ''
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!jobsEnabled()) return NextResponse.json({ success: true, skipped: 'JOBS_ENABLED is off' })
  const dry = request.nextUrl.searchParams.get('dry') === '1'
  const db = adminDb()
  const expiry = await expireAndNudge(db, dry)
  const roundup = await eveningRoundup(db, dry)
  return NextResponse.json({ success: true, dry, ...expiry, ...roundup, detail: `${expiry.expired} closed, ${expiry.nudged} renew asks, ${roundup.sent} alerts` })
}

export const GET = withCronLog('job-alerts', handler)
