// Personal welcome (6 Dec 2026, features dentists will love, batch 2).
//
// A new dentist's first case or first post should get a real reply within
// an hour. Two pieces:
//   - Welcome Squad: registration-checked dentists who switch on "Welcome
//     New Colleagues" in Alert Settings get a bell alert (kind 'welcome')
//     for a first post that has no reply after 10 minutes. Up to 5 per
//     post, same city first. Cron /api/cron/welcome-squad, every 15 minutes.
//   - Admin > Welcome Queue: every first post of the last 3 days, how long
//     it waited and whether anyone replied, so the team can step in.
//
// "First" = the dentist's earliest case (not rejected) or post, whichever
// came first. Small capped queries only.

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb } from '@/lib/national'
import { casePath } from '@/lib/caseSlug'
import { drName } from '@/lib/dentistName'
import { summaryText } from '@/lib/caseSummary'

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface NewcomerItem {
  kind: 'case' | 'post'
  id: string
  authorId: string
  authorName: string
  authorSlug: string
  authorCity: string | null
  text: string
  href: string
  createdAt: string
  replies: number
  /** Minutes from posting to the first reply by someone else (null = none yet). */
  firstReplyMins: number | null
}

/** First cases and first posts created in the last `hours` hours, newest first. */
export async function loadNewcomerItems(hours: number, db: SupabaseClient = adminDb()): Promise<NewcomerItem[]> {
  const since = new Date(Date.now() - hours * 3600000).toISOString()
  const [casesRes, postsRes] = await Promise.all([
    db.from('cases').select('id, title, status, created_at, comment_count, dentist_id, dentists!dentist_id(name, slug, city)')
      .in('status', ['approved', 'pending']).gte('created_at', since).order('created_at', { ascending: false }).limit(200),
    db.from('network_posts').select('id, body, created_at, reply_count, dentist_id, dentists(name, slug, city)')
      .eq('status', 'live').gte('created_at', since).order('created_at', { ascending: false }).limit(200),
  ])
  const cases = (casesRes.error ? [] : casesRes.data || []) as any[]
  const posts = (postsRes.error ? [] : postsRes.data || []) as any[]
  const authors = Array.from(new Set([...cases, ...posts].map(r => r.dentist_id as string)))
  if (!authors.length) return []

  // Each author's earliest case and earliest post.
  const earliest = new Map<string, { id: string; at: number }>()
  const consider = (author: string, id: string, at: string) => {
    const t = Date.parse(at)
    const cur = earliest.get(author)
    if (!cur || t < cur.at) earliest.set(author, { id, at: t })
  }
  for (let i = 0; i < authors.length; i += 100) {
    const chunk = authors.slice(i, i + 100)
    const [ec, ep] = await Promise.all([
      db.from('cases').select('id, dentist_id, created_at').in('dentist_id', chunk).neq('status', 'rejected').order('created_at', { ascending: true }).limit(1000),
      db.from('network_posts').select('id, dentist_id, created_at').in('dentist_id', chunk).order('created_at', { ascending: true }).limit(1000),
    ])
    for (const r of (ec.data || []) as any[]) consider(r.dentist_id, r.id, r.created_at)
    for (const r of (ep.data || []) as any[]) consider(r.dentist_id, r.id, r.created_at)
  }

  const items: NewcomerItem[] = []
  for (const c of cases) {
    if (earliest.get(c.dentist_id)?.id !== c.id) continue
    items.push({
      kind: 'case', id: c.id, authorId: c.dentist_id, authorName: drName(c.dentists?.name), authorSlug: c.dentists?.slug || '',
      authorCity: c.dentists?.city ?? null, text: c.title, href: casePath({ id: c.id, title: c.title, city: c.dentists?.city }),
      createdAt: c.created_at, replies: c.comment_count || 0, firstReplyMins: null,
    })
  }
  for (const p of posts) {
    if (earliest.get(p.dentist_id)?.id !== p.id) continue
    items.push({
      kind: 'post', id: p.id, authorId: p.dentist_id, authorName: drName(p.dentists?.name), authorSlug: p.dentists?.slug || '',
      authorCity: p.dentists?.city ?? null, text: summaryText(p.body, 140), href: '/',
      createdAt: p.created_at, replies: p.reply_count || 0, firstReplyMins: null,
    })
  }

  // When the first reply from someone else came in.
  const caseIds = items.filter(i => i.kind === 'case').map(i => i.id)
  const postIds = items.filter(i => i.kind === 'post').map(i => i.id)
  const firstAt = new Map<string, number>()
  const note = (key: string, author: string, by: string, at: string) => {
    if (author === by) return
    const t = Date.parse(at)
    if (!firstAt.has(key) || t < firstAt.get(key)!) firstAt.set(key, t)
  }
  const authorOf = new Map(items.map(i => [i.id, i.authorId]))
  if (caseIds.length) {
    const { data } = await db.from('case_comments').select('case_id, dentist_id, created_at').in('case_id', caseIds).limit(2000)
    for (const r of (data || []) as any[]) note(r.case_id, authorOf.get(r.case_id) || '', r.dentist_id, r.created_at)
  }
  if (postIds.length) {
    const { data } = await db.from('network_post_replies').select('post_id, dentist_id, created_at').in('post_id', postIds).limit(2000)
    for (const r of (data || []) as any[]) note(r.post_id, authorOf.get(r.post_id) || '', r.dentist_id, r.created_at)
  }
  for (const it of items) {
    const t = firstAt.get(it.id)
    it.firstReplyMins = t ? Math.max(0, Math.round((t - Date.parse(it.createdAt)) / 60000)) : null
  }
  return items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
}

/** Welcome Squad members: switched on, registration checked, active. */
export async function loadWelcomeSquad(db: SupabaseClient = adminDb()): Promise<Array<{ id: string; city: string | null }>> {
  const { data, error } = await db.from('dentists').select('id, city, is_active, verified_at, is_verified, account_type, network_alert_prefs')
    .eq('network_alert_prefs->>welcome_squad', 'true').limit(1000)
  if (error) return []
  return ((data || []) as any[])
    .filter(d => d.is_active !== false && d.account_type !== 'student' && (d.verified_at || d.is_verified))
    .map(d => ({ id: d.id as string, city: (d.city || null) as string | null }))
}
