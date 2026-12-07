// Vercel cron, every 10 minutes. Case Night (6 Dec 2026, round 2): about 10
// minutes before a Case Night starts, a phone alert (app + web push) goes to
// every dentist who tapped Remind Me, and to the host. Once per night.

import { NextRequest, NextResponse } from 'next/server'
import { withCronLog } from '@/lib/cronLog'
import { adminDb } from '@/lib/national'
import { notifyNetwork } from '@/lib/push'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

async function handler(request: NextRequest) {
  const authHeader = request.headers.get('authorization') || ''
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const db = adminDb()
  const now = Date.now()
  const { data: nights, error } = await db.from('case_nights')
    .select('id, host_id, starts_at, cases:case_id(title)')
    .eq('status', 'scheduled').is('reminded_at', null)
    .gte('starts_at', new Date(now - 5 * 60000).toISOString())
    .lte('starts_at', new Date(now + 16 * 60000).toISOString())
    .limit(5)
  if (error) return NextResponse.json({ success: true, skipped: 'not set up' })
  let sent = 0
  for (const n of (nights || []) as Array<{ id: string; host_id: string; starts_at: string; cases: { title?: string } | null }>) {
    // Claim the night first so a slow run can't send twice.
    const { data: claimed } = await db.from('case_nights').update({ reminded_at: new Date().toISOString() }).eq('id', n.id).is('reminded_at', null).select('id')
    if (!claimed?.length) continue
    const { data: rsvps } = await db.from('case_night_rsvps').select('dentist_id').eq('night_id', n.id).limit(5000)
    const ids = Array.from(new Set([n.host_id, ...((rsvps || []) as Array<{ dentist_id: string }>).map(r => r.dentist_id)]))
    const time = new Date(n.starts_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).toUpperCase()
    for (const id of ids) {
      const ok = await notifyNetwork(id, {
        title: `Case Night starts at ${time}`,
        body: n.cases?.title ? `Tonight: ${n.cases.title}` : 'Join the discussion in a few minutes',
        url: '/case-night', tag: `din-case-night-${n.id}`,
      }).catch(() => false)
      if (ok) sent++
    }
  }
  return NextResponse.json({ success: true, nights: (nights || []).length, sent })
}

export const GET = withCronLog('case-night', handler)
