// Vercel cron — Mondays 9:30 AM IST (04:00 UTC). Weekly follow alerts for
// the dentist network: every dentist who follows someone gets one WhatsApp
// summarising new cases from the people they follow, e.g.
//   "Dr. Mehta posted a new implant case, and 2 more cases from dentists you follow"
// with a link to the case library's Following tab. Nobody with nothing new
// gets a message.
//
// Off by default. Until FOLLOW_DIGEST_ENABLED=true (and the MSG91 template
// network_weekly_digest is approved) this runs as a dry run: it builds the
// digests and returns how many would be sent, but sends nothing.
//
// Dedupe: dentists.follow_digest_sent_at (national-v1/3-follow-digest.sql).
// A dentist is skipped if they got a digest in the last 6 days, and only
// cases newer than their last digest are counted.
//
// Required env: CRON_SECRET, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
// plus the WhatsApp env in src/lib/whatsapp.ts when enabled.

import { cronTimeBudget } from '@/lib/cronBudget'
import { NextRequest, NextResponse } from 'next/server'
import { withCronLog } from '@/lib/cronLog'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { adminDb } from '@/lib/national'
import { cleanName } from '@/lib/dentistName'
import { readPrefs } from '@/lib/networkAlerts'
import { newCasesFromFollowed, digestLine, sinceDaysAgo, DIGEST_DAYS } from '@/lib/followDigest'
import { sendFollowDigestWhatsApp, whatsAppEnabled } from '@/lib/whatsapp'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

async function handler(request: NextRequest) {
  const authHeader = request.headers.get('authorization') || ''
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const live = process.env.FOLLOW_DIGEST_ENABLED === 'true' && whatsAppEnabled()
  const db = adminDb()

  // The database returns at most 1,000 rows per request, so read the follow
  // list page by page (a single .limit(20000) silently stopped at 1,000).
  const ids = new Set<string>()
  for (let from = 0; ; from += 1000) {
    const { data: edges, error } = await db.from('dentist_follows').select('follower_id')
      .order('follower_id').range(from, from + 999)
    if (error) return NextResponse.json({ error: 'Could not read follows' }, { status: 500 })
    for (const e of (edges || []) as Array<{ follower_id: string }>) ids.add(e.follower_id)
    if (!edges || edges.length < 1000) break
  }
  const followerIds = Array.from(ids)
  if (!followerIds.length) return NextResponse.json({ success: true, live, followers: 0, sent: 0, would_send: 0 })

  // Same 1,000-row cap (and URL length) for the dentists: fetch in chunks.
  const people: Array<Record<string, any>> = []
  for (let i = 0; i < followerIds.length; i += 200) {
    const { data, error: pErr } = await db.from('dentists').select('*').in('id', followerIds.slice(i, i + 200))
    if (pErr) return NextResponse.json({ error: 'Could not read dentists' }, { status: 500 })
    people.push(...((data || []) as Array<Record<string, any>>))
  }
  const canDedupe = people.length > 0 && 'follow_digest_sent_at' in (people[0] as object)
  // Without the dedupe column a live run could repeat on a retry, so stay dry.
  const sendNow = live && canDedupe

  const sixDaysAgo = Date.now() - 6 * 86400000
  const link = `${NATIONAL_ORIGIN}/cases?f=following`
  let wouldSend = 0, sent = 0, failed = 0, skippedRecent = 0, nothingNew = 0, noPhone = 0
  const budget = cronTimeBudget(maxDuration)
  let leftUnchecked = 0

  for (const [i, d] of people.entries()) {
    // Stop cleanly before the time limit; next week's run picks these up.
    if (budget.outOfTime()) { leftUnchecked = people.length - i; break }
    if (d.is_active === false) continue
    // Switched off on dentistinindia.in/alerts (or by replying STOP).
    if (!readPrefs(d.network_alert_prefs).whatsapp_digest) continue
    const last = d.follow_digest_sent_at ? new Date(d.follow_digest_sent_at).getTime() : 0
    if (last && last > sixDaysAgo) { skippedRecent++; continue }
    const since = last ? new Date(Math.max(last, Date.parse(sinceDaysAgo(DIGEST_DAYS)))).toISOString() : sinceDaysAgo(DIGEST_DAYS)
    const cases = await newCasesFromFollowed(db, d.id, since)
    if (!cases.length) { nothingNew++; continue }
    const phone = d.whatsapp || d.phone
    if (!phone) { noPhone++; continue }
    wouldSend++
    if (!sendNow) continue
    const res = await sendFollowDigestWhatsApp({
      dentistPhone: phone,
      firstName: cleanName(d.name).split(' ')[0] || 'Doctor',
      summary: digestLine(cases),
      link,
    })
    if (res.success) {
      sent++
      await db.from('dentists').update({ follow_digest_sent_at: new Date().toISOString() }).eq('id', d.id)
    } else {
      failed++
    }
  }

  return NextResponse.json({
    success: true, live: sendNow, followers: followerIds.length,
    would_send: wouldSend, sent, failed, skipped_recent: skippedRecent, nothing_new: nothingNew, no_phone: noPhone,
    left_unchecked_time_limit: leftUnchecked,
  })
}

export const GET = withCronLog('follow-digest', handler)
