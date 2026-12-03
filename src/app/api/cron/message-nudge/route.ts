/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows */
// Vercel cron, every hour 8:15 AM - 8:15 PM IST. Private-message WhatsApp
// nudge (approved 3 Dec 2026, dentist-messages/mockup.html):
//
//   - A dentist with a message (or request) unread for 2+ hours gets ONE
//     WhatsApp: "you have unread messages from Dr X and 1 other dentist".
//   - At most once a day per dentist (dm_nudges), never with message text,
//     never for muted chats, and never if they turned off "Unread messages"
//     in Alert settings.
//   - A dentist who got the "claim your profile" invite for that chat in the
//     last day is skipped (the invite already told them).
//
// Template dentist_message_nudge: {{1}} first name, {{2}} summary, {{3}}
// one-tap sign-in link to /messages (or the one chat).
// Dry run until MESSAGES_ENABLED, MESSAGES_WHATSAPP_ENABLED and
// WHATSAPP_ENABLED are all true. ?dry=1 forces a dry run.

import { NextRequest, NextResponse } from 'next/server'
import { withCronLog } from '@/lib/cronLog'
import { adminDb } from '@/lib/national'
import { cleanName, drName } from '@/lib/dentistName'
import { readPrefs, inQuietHours } from '@/lib/networkAlerts'
import { whatsAppEnabled } from '@/lib/whatsapp'
import { waMessagesLink } from '@/lib/waLoginLink'
import { messagesEnabled, optedOutOfWhatsApp, sendMessageNudge } from '@/lib/dentistMessages'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

const HOUR = 3600 * 1000
const DAY = 24 * HOUR
const MAX_PER_RUN = 300

async function handler(request: NextRequest) {
  const authHeader = request.headers.get('authorization') || ''
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const dry = request.nextUrl.searchParams.get('dry') === '1'
  const live = !dry && messagesEnabled() && process.env.MESSAGES_WHATSAPP_ENABLED === 'true' && whatsAppEnabled()
  if (inQuietHours() && !dry) return NextResponse.json({ success: true, live, skipped: 'quiet hours' })
  const db = adminDb()
  const now = Date.now()

  const { data, error } = await db.from('dm_conversations')
    .select('id, dentist_a, dentist_b, status, last_sender_id, last_message_at, a_read_at, b_read_at, a_muted, b_muted, invite_sent_at')
    .neq('status', 'ignored')
    .gte('last_message_at', new Date(now - 3 * DAY).toISOString())
    .lte('last_message_at', new Date(now - 2 * HOUR).toISOString())
    .limit(5000)
  if (error) return NextResponse.json({ error: 'Could not read chats (has dentist-messages/1-run-in-supabase.sql been run?)', detail: error.message }, { status: 500 })

  // recipient -> chats waiting on them (sender ids)
  const waiting = new Map<string, Array<{ conv: string; from: string }>>()
  for (const c of (data || []) as any[]) {
    if (!c.last_sender_id) continue
    const recipientIsA = c.last_sender_id === c.dentist_b
    const recipient = recipientIsA ? c.dentist_a : c.dentist_b
    const readAt = recipientIsA ? c.a_read_at : c.b_read_at
    const muted = recipientIsA ? c.a_muted : c.b_muted
    if (muted) continue
    if (readAt && readAt >= c.last_message_at) continue
    if (c.invite_sent_at && now - Date.parse(c.invite_sent_at) < DAY) continue
    if (!waiting.has(recipient)) waiting.set(recipient, [])
    waiting.get(recipient)!.push({ conv: c.id, from: c.last_sender_id })
  }
  const out = { chats: (data || []).length, recipients: waiting.size, skip_recent: 0, skip_off: 0, no_phone: 0, would: 0, sent: 0, failed: 0 }
  if (!waiting.size) return NextResponse.json({ success: true, live, ...out })

  const ids = Array.from(waiting.keys())
  const recentNudge = new Set<string>()
  const people = new Map<string, any>()
  for (let i = 0; i < ids.length; i += 200) {
    const slice = ids.slice(i, i + 200)
    const senders = Array.from(new Set(slice.flatMap(id => waiting.get(id)!.map(w => w.from))))
    const [nudges, rows] = await Promise.all([
      db.from('dm_nudges').select('dentist_id').eq('kind', 'unread').in('dentist_id', slice).gte('sent_at', new Date(now - DAY).toISOString()).limit(5000),
      db.from('dentists').select('id, name, phone, whatsapp, network_alert_prefs, is_active').in('id', Array.from(new Set([...slice, ...senders]))),
    ])
    for (const r of (nudges.data || []) as any[]) recentNudge.add(r.dentist_id)
    for (const r of (rows.data || []) as any[]) people.set(r.id, r)
  }

  for (const id of ids) {
    const d = people.get(id)
    if (!d || d.is_active === false) continue
    if (recentNudge.has(id)) { out.skip_recent++; continue }
    if (!readPrefs(d.network_alert_prefs).whatsapp_messages) { out.skip_off++; continue }
    const phone = d.whatsapp || d.phone
    if (!phone) { out.no_phone++; continue }
    if (await optedOutOfWhatsApp(db, phone)) { out.skip_off++; continue }
    const list = waiting.get(id)!
    const senders = Array.from(new Set(list.map(w => w.from)))
    const first = drName(people.get(senders[0])?.name, 'a dentist')
    const others = senders.length - 1
    const summary = others > 0
      ? `unread messages from ${first} and ${others} other dentist${others === 1 ? '' : 's'}`
      : `an unread message from ${first}`
    out.would++
    if (!live || out.sent + out.failed >= MAX_PER_RUN) continue
    const res = await sendMessageNudge(phone, cleanName(d.name).split(' ')[0] || 'Doctor', summary, waMessagesLink(id, list.length === 1 ? list[0].conv : null))
    if (res.success) {
      out.sent++
      await db.from('dm_nudges').insert({ dentist_id: id, kind: 'unread' })
    } else {
      out.failed++
    }
  }
  return NextResponse.json({ success: true, live, ...out })
}

export const GET = withCronLog('message-nudge', handler)
