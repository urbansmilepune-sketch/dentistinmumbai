// "Waiting for You" (6 Dec 2026, features dentists will love, round 2).
//
// The first thing a dentist sees on home is personal, not the same feed for
// everyone: up to 4 lines that are about them or need them.
//   1. Unseen alerts that are really about them (a reply, a thank-you, a
//      mentor request, someone asking for their opinion, "you trained me"),
//      newest first. Likes and follows only if nothing better is waiting.
//   2. A colleague's case in their own specialty that nobody has answered.
//   3. A colleague who joined in their city this week: say hello.
//   4. A colleague they follow with a DentistIn anniversary today.
// Each part is one small query; a missing table just leaves it out.

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, cityNameOf } from '@/lib/national'
import { loadAlerts } from '@/lib/networkAlerts'
import { loadBlockedIds } from '@/lib/blocks'
import { casePath } from '@/lib/caseSlug'
import { drName } from '@/lib/dentistName'
import { getSpecialty } from '@/lib/dentalSpecialties'

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface WaitingItem {
  key: string
  icon: string
  text: string
  sub: string | null
  href: string
  cta: string
  person: { name: string; photo: string | null } | null
}

const DAY = 86400000
const STRONG = ['case_comment', 'post_reply', 'opinion_request', 'helpful']

export async function loadWaiting(
  me: { id: string; city: string | null; specialty: string | null; skipCaseId?: string | null },
  db: SupabaseClient = adminDb(),
): Promise<WaitingItem[]> {
  const blocked = await loadBlockedIds(db, me.id).catch(() => new Set<string>())
  const [alerts, question, newcomer, anniversary] = await Promise.all([
    loadAlerts(me.id, 30, db).catch(() => []),
    specialtyQuestion(db, me, blocked).catch(() => null),
    newColleague(db, me, blocked).catch(() => null),
    followAnniversary(db, me.id).catch(() => null),
  ])

  const items: WaitingItem[] = []
  const unseen = alerts.filter(a => a.unseen)
  // Strong personal lines first (replies, thanks, requests), then the rest.
  const strong = unseen.filter(a => STRONG.includes(a.kind) || /thank|mentor|trained|welcome|help/i.test(a.text))
  const weak = unseen.filter(a => !strong.includes(a))
  for (const a of strong.slice(0, 2)) {
    items.push({
      key: `a:${a.key}`, icon: /thank/i.test(a.text) ? '🙏' : /trained/i.test(a.text) ? '🎓' : '💬',
      text: a.text, sub: a.snippet ? `“${a.snippet.slice(0, 120)}”` : null, href: a.href,
      cta: /asked|request/i.test(a.text) ? 'Answer' : 'Open',
      person: a.actors[0] && a.actors[0].id !== 'colleague' ? { name: a.actors[0].name, photo: a.actors[0].photo } : null,
    })
  }
  if (question) items.push(question)
  if (newcomer) items.push(newcomer)
  if (anniversary) items.push(anniversary)
  if (items.length < 2 && weak.length) {
    const a = weak[0]
    items.push({ key: `a:${a.key}`, icon: a.kind === 'follow' ? '👋' : '❤️', text: a.text, sub: null, href: a.href, cta: 'See', person: a.actors[0] ? { name: a.actors[0].name, photo: a.actors[0].photo } : null })
  }
  return items.slice(0, 4)
}

async function specialtyQuestion(db: SupabaseClient, me: { id: string; specialty: string | null; skipCaseId?: string | null }, blocked: Set<string>): Promise<WaitingItem | null> {
  if (!me.specialty) return null
  const { data } = await db.from('cases')
    .select('id, title, question, comment_count, created_at, dentist_id, dentists!dentist_id(name, city, profile_photo)')
    .eq('status', 'approved').eq('specialty', me.specialty).eq('comment_count', 0)
    .gte('created_at', new Date(Date.now() - 5 * DAY).toISOString())
    .order('created_at', { ascending: false }).limit(10)
  const c = ((data || []) as any[]).find(x => x.dentist_id !== me.id && !blocked.has(x.dentist_id) && x.id !== me.skipCaseId)
  if (!c) return null
  const label = getSpecialty(me.specialty)?.label || 'your field'
  return {
    key: `q:${c.id}`, icon: '❓',
    text: `${drName(c.dentists?.name)} is waiting for an answer in ${label}`,
    sub: `“${String(c.question || c.title).slice(0, 120)}”`,
    href: casePath({ id: c.id, title: c.title, city: c.dentists?.city }), cta: 'Answer',
    person: { name: drName(c.dentists?.name), photo: c.dentists?.profile_photo || null },
  }
}

async function newColleague(db: SupabaseClient, me: { id: string; city: string | null }, blocked: Set<string>): Promise<WaitingItem | null> {
  if (!me.city || me.city === 'student') return null
  const { data } = await db.from('dentists')
    .select('id, name, slug, profile_photo, qualifications, network_claimed_at')
    .eq('city', me.city).eq('is_active', true).neq('id', me.id)
    .gte('network_claimed_at', new Date(Date.now() - 7 * DAY).toISOString())
    .order('network_claimed_at', { ascending: false }).limit(10)
  const rows = ((data || []) as any[]).filter(d => d.slug && !blocked.has(d.id))
  if (!rows.length) return null
  const { data: f } = await db.from('dentist_follows').select('following_id').eq('follower_id', me.id).in('following_id', rows.map(d => d.id))
  const followed = new Set(((f || []) as any[]).map(r => r.following_id as string))
  const d = rows.find(x => !followed.has(x.id))
  if (!d) return null
  return {
    key: `n:${d.id}`, icon: '👋',
    text: `${drName(d.name)} just joined from ${cityNameOf(me.city) || 'your city'}`,
    sub: 'A hello from a colleague on day one means a lot.', href: `/professional/${d.slug}`, cta: 'Say Hello',
    person: { name: drName(d.name), photo: d.profile_photo || null },
  }
}

async function followAnniversary(db: SupabaseClient, meId: string): Promise<WaitingItem | null> {
  const { data: f } = await db.from('dentist_follows').select('following_id').eq('follower_id', meId).limit(500)
  const ids = ((f || []) as any[]).map(r => r.following_id as string)
  if (!ids.length) return null
  const { data } = await db.from('dentists').select('id, name, slug, profile_photo, created_at').in('id', ids.slice(0, 300)).eq('is_active', true)
  const today = new Date(Date.now() + 5.5 * 3600000)
  const d = ((data || []) as any[]).find(x => {
    const c = new Date(Date.parse(x.created_at) + 5.5 * 3600000)
    return c.getUTCDate() === today.getUTCDate() && c.getUTCMonth() === today.getUTCMonth() && c.getUTCFullYear() < today.getUTCFullYear()
  })
  if (!d) return null
  const years = today.getUTCFullYear() - new Date(Date.parse(d.created_at) + 5.5 * 3600000).getUTCFullYear()
  return {
    key: `m:${d.id}`, icon: '🎉',
    text: `${drName(d.name)} completes ${years} year${years === 1 ? '' : 's'} on DentistIn today`,
    sub: null, href: `/professional/${d.slug}`, cta: 'Congratulate',
    person: { name: drName(d.name), photo: d.profile_photo || null },
  }
}
