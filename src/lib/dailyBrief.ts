// Daily 2-minute brief (6 Dec 2026, features dentists will love, batch 1).
//
// Three things each morning, then done: one good case, one tip and one
// question a colleague needs answered. No endless scrolling.
//
//   Case of the day   best approved case of the last 7 days (replies, likes,
//                     views), not the viewer's own and not one they already
//                     replied on. Their own specialty wins a close call.
//   Tip of the day    the colleague reply most marked helpful or thanked in
//                     the last 7 days (community wisdom, with their name),
//                     else a practice tip from src/lib/briefTips.ts that
//                     changes daily. No AI, so no running cost.
//   Question          an open question post (fewest replies first) or a case
//                     nobody has answered yet, that the viewer hasn't
//                     answered.
//
// Everything is a few small queries (limits of 40-200 rows), safe on the
// Supabase free plan. Missing tables just leave an item out.

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb } from '@/lib/national'
import { loadBlockedIds } from '@/lib/blocks'
import { casePath } from '@/lib/caseSlug'
import { summaryText } from '@/lib/caseSummary'
import { getSpecialty } from '@/lib/dentalSpecialties'
import { drName } from '@/lib/dentistName'
import { PRACTICE_TIPS } from '@/lib/briefTips'

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface BriefCase {
  href: string; title: string; summary: string; specialtyLabel: string | null
  author: string; replies: number; likes: number
}
export interface BriefTip {
  text: string
  /** Colleague's reply: their name, profile and the case it came from. */
  by: { name: string; slug: string } | null
  href: string | null
  thanks: number
  /** The reply itself, so the reader can Say Thanks from the brief. */
  commentId: string | null
}
export interface BriefQuestion {
  kind: 'post' | 'case'
  /** Post id (answer inline) or case link. */
  id: string
  href: string | null
  text: string
  author: string
  replies: number
}
export interface DailyBrief {
  /** IST date, e.g. 2026-12-06. Ticks in the browser are saved per date. */
  date: string
  dateLabel: string
  caseItem: BriefCase | null
  tip: BriefTip
  question: BriefQuestion | null
}

export function istDate(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

function dayNumber(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000)
}

const DAY = 86400000

export async function loadDailyBrief(
  viewer: { id: string; specialty?: string | null },
  db: SupabaseClient = adminDb(),
): Promise<DailyBrief> {
  const date = istDate()
  const dateLabel = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })
  const blocked = await loadBlockedIds(db, viewer.id)
  const [caseItem, tip, question] = await Promise.all([
    pickCase(db, viewer, blocked).catch(() => null),
    pickTip(db, viewer.id, blocked, date).catch(() => fallbackTip(date)),
    pickQuestion(db, viewer.id, blocked).catch(() => null),
  ])
  return { date, dateLabel, caseItem, tip, question }
}

async function repliedOn(db: SupabaseClient, viewerId: string, caseIds: string[]): Promise<Set<string>> {
  if (!caseIds.length) return new Set()
  const { data } = await db.from('case_comments').select('case_id').eq('dentist_id', viewerId).in('case_id', caseIds)
  return new Set(((data || []) as any[]).map(r => r.case_id as string))
}

async function pickCase(db: SupabaseClient, viewer: { id: string; specialty?: string | null }, blocked: Set<string>): Promise<BriefCase | null> {
  for (const days of [7, 30]) {
    const { data, error } = await db.from('cases')
      .select('id, title, description, specialty, created_at, like_count, comment_count, view_count, dentist_id, dentists!dentist_id(name, city)')
      .eq('status', 'approved').gte('created_at', new Date(Date.now() - days * DAY).toISOString())
      .order('created_at', { ascending: false }).limit(60)
    if (error) return null
    let rows = ((data || []) as any[]).filter(c => c.dentist_id !== viewer.id && !blocked.has(c.dentist_id))
    const done = await repliedOn(db, viewer.id, rows.map(c => c.id))
    rows = rows.filter(c => !done.has(c.id))
    if (!rows.length) continue
    const score = (c: any) => (c.comment_count || 0) * 2 + (c.like_count || 0) * 3 + (c.view_count || 0) * 0.1
      + (viewer.specialty && c.specialty === viewer.specialty ? 4 : 0)
    rows.sort((a, b) => score(b) - score(a))
    const c = rows[0]
    return {
      href: casePath({ id: c.id, title: c.title, city: c.dentists?.city }),
      title: c.title, summary: summaryText(c.description, 160),
      specialtyLabel: getSpecialty(c.specialty)?.label ?? null,
      author: drName(c.dentists?.name), replies: c.comment_count || 0, likes: c.like_count || 0,
    }
  }
  return null
}

function fallbackTip(date: string): BriefTip {
  const text = PRACTICE_TIPS[((dayNumber(date) % PRACTICE_TIPS.length) + PRACTICE_TIPS.length) % PRACTICE_TIPS.length]
  return { text, by: null, href: null, thanks: 0, commentId: null }
}

async function pickTip(db: SupabaseClient, viewerId: string, blocked: Set<string>, date: string): Promise<BriefTip> {
  const since = new Date(Date.now() - 7 * DAY).toISOString()
  const votes = new Map<string, number>()
  const { data: marks, error: mErr } = await db.from('case_comment_helpful').select('comment_id').gte('created_at', since).limit(1000)
  if (!mErr) for (const m of (marks || []) as any[]) votes.set(m.comment_id, (votes.get(m.comment_id) || 0) + 1)
  const { data: thx, error: tErr } = await db.from('dentist_thanks').select('case_comment_id').gte('created_at', since).not('case_comment_id', 'is', null).limit(1000)
  if (!tErr) for (const t of (thx || []) as any[]) votes.set(t.case_comment_id, (votes.get(t.case_comment_id) || 0) + 1)
  const top = Array.from(votes.entries()).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([id]) => id)
  if (!top.length) return fallbackTip(date)
  const { data: rows } = await db.from('case_comments')
    .select('id, content, dentist_id, case_id, dentist:dentist_id(name, slug), case:case_id(id, title, status, dentists!dentist_id(city))')
    .in('id', top)
  const pick = ((rows || []) as any[])
    .filter(r => r.dentist_id !== viewerId && !blocked.has(r.dentist_id) && r.case?.status === 'approved')
    .filter(r => { const n = String(r.content || '').trim().length; return n >= 40 && n <= 700 })
    .sort((a, b) => (votes.get(b.id) || 0) - (votes.get(a.id) || 0))[0]
  if (!pick) return fallbackTip(date)
  return {
    text: summaryText(pick.content, 320),
    by: pick.dentist?.slug ? { name: drName(pick.dentist.name), slug: pick.dentist.slug } : null,
    href: `${casePath({ id: pick.case.id, title: pick.case.title, city: pick.case.dentists?.city })}#reply-${pick.id}`,
    thanks: votes.get(pick.id) || 0,
    commentId: pick.id,
  }
}

async function pickQuestion(db: SupabaseClient, viewerId: string, blocked: Set<string>): Promise<BriefQuestion | null> {
  // 1. Question posts from the last 10 days, fewest replies first.
  const { data: posts, error } = await db.from('network_posts')
    .select('id, body, reply_count, created_at, dentist_id, dentists(name)')
    .eq('status', 'live').eq('kind', 'question').gte('created_at', new Date(Date.now() - 10 * DAY).toISOString())
    .order('created_at', { ascending: false }).limit(40)
  if (!error) {
    let rows = ((posts || []) as any[]).filter(p => p.dentist_id !== viewerId && !blocked.has(p.dentist_id))
    if (rows.length) {
      const { data: mine } = await db.from('network_post_replies').select('post_id').eq('dentist_id', viewerId).in('post_id', rows.map(p => p.id))
      const answered = new Set(((mine || []) as any[]).map(r => r.post_id as string))
      rows = rows.filter(p => !answered.has(p.id))
      rows.sort((a, b) => (a.reply_count || 0) - (b.reply_count || 0) || Date.parse(b.created_at) - Date.parse(a.created_at))
      const p = rows[0]
      if (p && (p.reply_count || 0) < 5) {
        return { kind: 'post', id: p.id, href: null, text: summaryText(p.body, 280), author: drName(p.dentists?.name), replies: p.reply_count || 0 }
      }
    }
  }
  // 2. A case from the last 14 days that nobody has answered.
  const { data: cases } = await db.from('cases')
    .select('id, title, question, comment_count, created_at, dentist_id, dentists!dentist_id(name, city)')
    .eq('status', 'approved').eq('comment_count', 0).gte('created_at', new Date(Date.now() - 14 * DAY).toISOString())
    .order('created_at', { ascending: false }).limit(20)
  const c = ((cases || []) as any[]).find(x => x.dentist_id !== viewerId && !blocked.has(x.dentist_id))
  if (!c) return null
  return {
    kind: 'case', id: c.id, href: casePath({ id: c.id, title: c.title, city: c.dentists?.city }),
    text: summaryText(c.question || c.title, 280), author: drName(c.dentists?.name), replies: 0,
  }
}
