// Vercel cron, every hour at :30 UTC (= on the hour in IST). Daily MDS
// Question reminder (12 Dec 2026): app/browser push to people who chose this
// hour and haven't answered today's question yet. Push only, no WhatsApp.
// Does nothing until MDS_DAILY_ENABLED=true.
import { NextRequest, NextResponse } from 'next/server'
import { withCronLog } from '@/lib/cronLog'
import { sendReminders } from '@/lib/mdsDaily'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

async function handler(request: NextRequest) {
  const authHeader = request.headers.get('authorization') || ''
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return NextResponse.json(await sendReminders())
}

export const GET = withCronLog('mds-reminders', handler)
