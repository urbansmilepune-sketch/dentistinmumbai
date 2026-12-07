// Vercel cron, every 15 minutes. Welcome Squad (6 Dec 2026, features
// dentists will love): a new dentist's first case or post that still has no
// reply 10 minutes after posting is sent to up to 5 Welcome Squad members
// (same city first) as a bell alert, once per post. Squad = dentists who
// switched on "Welcome New Colleagues" in Alert Settings and whose
// registration is checked. Never between 10 PM and 7 AM India time.

import { NextRequest, NextResponse } from 'next/server'
import { withCronLog } from '@/lib/cronLog'
import { adminDb } from '@/lib/national'
import { addAlert, inQuietHours } from '@/lib/networkAlerts'
import { loadBlockedIds } from '@/lib/blocks'
import { loadNewcomerItems, loadWelcomeSquad } from '@/lib/welcome'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

const PER_POST = 5

async function handler(request: NextRequest) {
  const authHeader = request.headers.get('authorization') || ''
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (inQuietHours()) return NextResponse.json({ success: true, skipped: 'quiet hours' })
  const db = adminDb()
  const items = (await loadNewcomerItems(3, db))
    .filter(i => i.firstReplyMins === null && Date.now() - Date.parse(i.createdAt) >= 10 * 60000)
  if (!items.length) return NextResponse.json({ success: true, waiting: 0 })
  const squad = await loadWelcomeSquad(db)
  const out = { waiting: items.length, squad: squad.length, alerts: 0 }
  if (!squad.length) return NextResponse.json({ success: true, ...out })

  for (const it of items) {
    // Already sent for this post? (one round per post)
    let q = db.from('network_alerts').select('id').eq('kind', 'welcome').eq('actor_id', it.authorId)
    q = it.kind === 'case' ? q.eq('case_id', it.id) : q.eq('post_id', it.id)
    const { data: sent, error } = await q.limit(1)
    if (error) break // alert kind not added yet (SQL not run)
    if (sent && sent.length) continue
    const blocked = await loadBlockedIds(db, it.authorId)
    const pool = squad.filter(s => s.id !== it.authorId && !blocked.has(s.id))
    // Same city first, then a stable shuffle so the same people aren't always asked.
    const seed = (id: string) => [...(id + it.id)].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 100003, 7)
    pool.sort((a, b) => Number(b.city === it.authorCity && !!it.authorCity) - Number(a.city === it.authorCity && !!it.authorCity) || seed(a.id) - seed(b.id))
    for (const s of pool.slice(0, PER_POST)) {
      const ok = await addAlert({
        recipientId: s.id, actorId: it.authorId, kind: 'welcome',
        caseId: it.kind === 'case' ? it.id : null, postId: it.kind === 'post' ? it.id : null, snippet: it.text,
      }, db)
      if (ok) out.alerts++
    }
  }
  return NextResponse.json({ success: true, ...out })
}

export const GET = withCronLog('welcome-squad', handler)
