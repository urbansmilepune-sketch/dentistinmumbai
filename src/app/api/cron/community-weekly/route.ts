// Vercel cron, Mondays 7 PM IST (13:30 UTC). Dentist communities (6 Dec 2026):
// one "your communities this week" nudge per member with something new.
// Phone alert first; WhatsApp only with COMMUNITIES_WHATSAPP_ENABLED=true.
// Nothing happens until COMMUNITIES_ENABLED=true. ?dry=1 counts without sending.
import { NextRequest, NextResponse } from 'next/server'
import { withCronLog } from '@/lib/cronLog'
import { adminDb } from '@/lib/national'
import { communitiesEnabled } from '@/lib/communities'
import { weeklyNudges } from '@/lib/communityWeekly'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

async function handler(request: NextRequest) {
  const authHeader = request.headers.get('authorization') || ''
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!communitiesEnabled()) return NextResponse.json({ success: true, skipped: 'COMMUNITIES_ENABLED is off' })
  const dry = request.nextUrl.searchParams.get('dry') === '1'
  const r = await weeklyNudges(adminDb(), dry, maxDuration)
  return NextResponse.json({ success: true, dry, ...r, detail: `${r.sent} nudges (${r.push} phone, ${r.whatsapp} WhatsApp), ${r.skipped} skipped, ${r.left} left for next run` })
}

export const GET = withCronLog('community-weekly', handler)
