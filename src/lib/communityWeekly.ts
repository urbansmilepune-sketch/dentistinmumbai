/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows */
// Weekly community nudge (communities, 6 Dec 2026). One a week per dentist,
// never per post: "Pune Endo Study Club: 9 new posts, 2 waiting for your
// opinion." A phone alert first; WhatsApp (template community_weekly) only
// when the alert didn't reach a phone and COMMUNITIES_WHATSAPP_ENABLED=true.
// Never with post text. Skips dentists who opened their communities in the
// last 2 days, and anyone nudged in the last 6 days.
import type { SupabaseClient } from '@supabase/supabase-js'
import { communitiesEnabled, firstName } from '@/lib/communities'
import { cronTimeBudget } from '@/lib/cronBudget'
import { notifyNetwork } from '@/lib/push'
import { sendWhatsAppTemplate, whatsAppEnabled } from '@/lib/whatsapp'
import { optedOutOfWhatsApp } from '@/lib/dentistMessages'
import { waCommunitiesLink } from '@/lib/waLoginLink'

const DAY = 24 * 3600 * 1000

function whatsAppOn(): boolean {
  return process.env.COMMUNITIES_WHATSAPP_ENABLED === 'true' && whatsAppEnabled()
}

interface Mem { community_id: string; dentist_id: string; last_seen_at: string }

export async function weeklyNudges(db: SupabaseClient, dry: boolean, maxDurationSeconds: number): Promise<{ dentists: number; sent: number; push: number; whatsapp: number; skipped: number; left: number }> {
  const out = { dentists: 0, sent: 0, push: 0, whatsapp: 0, skipped: 0, left: 0 }
  if (!communitiesEnabled()) return out
  const budget = cronTimeBudget(maxDurationSeconds)
  const now = Date.now()
  const since = new Date(now - 7 * DAY).toISOString()

  // Communities with posts this week.
  const { data: active, error } = await db.from('communities').select('id, name, slug').eq('status', 'live').gte('last_post_at', since).limit(1000)
  if (error || !active?.length) return out
  const names = new Map((active as any[]).map(c => [c.id, c.name]))

  // Their members (paged past PostgREST's 1,000-row cap).
  const members: Mem[] = []
  for (let from = 0; ; from += 1000) {
    const { data } = await db.from('community_members').select('community_id, dentist_id, last_seen_at')
      .in('community_id', Array.from(names.keys())).in('role', ['admin', 'moderator', 'member']).range(from, from + 999)
    members.push(...((data || []) as Mem[]))
    if (!data || data.length < 1000) break
  }
  // This week's posts (ids, authors, kind, replies) per community.
  const posts: any[] = []
  for (let from = 0; ; from += 1000) {
    const { data } = await db.from('community_posts').select('id, community_id, dentist_id, kind, reply_count, created_at')
      .in('community_id', Array.from(names.keys())).eq('status', 'live').gte('created_at', since).range(from, from + 999)
    posts.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  const byDentist = new Map<string, Mem[]>()
  for (const m of members) byDentist.set(m.dentist_id, [...(byDentist.get(m.dentist_id) || []), m])
  out.dentists = byDentist.size

  for (const [dentistId, mems] of byDentist) {
    if (budget.outOfTime()) { out.left++; continue }
    if (mems.some(m => new Date(m.last_seen_at).getTime() > now - 2 * DAY)) { out.skipped++; continue }
    // Per community: new posts by others since they last looked, and open questions/cases with no replies.
    const lines = mems.map(m => {
      const fresh = posts.filter(p => p.community_id === m.community_id && p.dentist_id !== dentistId && p.created_at > m.last_seen_at)
      const waiting = fresh.filter(p => (p.kind === 'case' || p.kind === 'question') && (p.reply_count || 0) === 0).length
      return { name: names.get(m.community_id) || 'Your community', fresh: fresh.length, waiting }
    }).filter(l => l.fresh > 0).sort((a, b) => b.fresh - a.fresh)
    if (!lines.length) { out.skipped++; continue }
    const { data: last } = await db.from('community_nudges').select('sent_at').eq('dentist_id', dentistId).order('sent_at', { ascending: false }).limit(1)
    if (last?.[0] && new Date((last[0] as any).sent_at).getTime() > now - 6 * DAY) { out.skipped++; continue }

    const top = lines[0]
    let summary = `${top.name}: ${top.fresh} new post${top.fresh === 1 ? '' : 's'}${top.waiting ? `, ${top.waiting} waiting for your opinion` : ''}`
    if (lines.length > 1) summary += `, and news in ${lines.length - 1} more communit${lines.length === 2 ? 'y' : 'ies'}`
    summary += '.'
    if (dry) { out.sent++; continue }

    let channel: 'push' | 'whatsapp' | 'none' = 'none'
    if (await notifyNetwork(dentistId, { title: 'Your communities this week', body: summary, url: '/communities', tag: 'community-weekly' })) {
      channel = 'push'; out.push++
    } else if (whatsAppOn()) {
      const { data: d } = await db.from('dentists').select('name, phone, whatsapp').eq('id', dentistId).maybeSingle()
      const to = (d as any)?.whatsapp || (d as any)?.phone
      if (to && !(await optedOutOfWhatsApp(db, to))) {
        const res = await sendWhatsAppTemplate(to, 'community_weekly', [firstName((d as any)?.name), summary, waCommunitiesLink(dentistId)])
        if (res.success) { channel = 'whatsapp'; out.whatsapp++ }
      }
    }
    // Logged even when nothing reached them, so it stays one a week.
    await db.from('community_nudges').insert({ dentist_id: dentistId, channel, summary })
    out.sent++
  }
  return out
}
