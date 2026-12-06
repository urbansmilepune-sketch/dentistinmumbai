// City and college boards (6 Dec 2026, features dentists will love, batch 2).
//
// "Top helpers in Pune this month". Ranked ONLY by helpfulness: how many
// different colleagues thanked a dentist or marked one of their replies
// helpful during the month (India time). Never by likes, followers, looks or
// money. Ties go to more replies given that month. A dentist's own marks
// don't count, and nobody can buy a place.
//
// Scopes: a city (the dentist's city), All India, or a college (students
// and dentists with a college on their profile). Counted from
// case_comment_helpful + dentist_thanks for the month, capped at 5,000 rows
// each, so it stays light while the network is small.

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, cityNameOf } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { shownPhoto } from '@/lib/networkPrivacy'
import { expertHeadline } from '@/lib/expertProfile'
import { isStudent, studentLine } from '@/lib/student'

/* eslint-disable @typescript-eslint/no-explicit-any */

export type BoardScope = 'city' | 'india' | 'college'

export interface BoardRow {
  rank: number
  id: string
  name: string
  slug: string
  photo: string | null
  line: string
  helped: number
  replies: number
}

export interface Board {
  scope: BoardScope
  /** e.g. "Pune", "All India", "Government Dental College, Mumbai" */
  place: string
  /** e.g. "December 2026" */
  monthLabel: string
  month: string
  rows: BoardRow[]
  /** The viewer's own place, when they are on the board but below the top list. */
  me: BoardRow | null
}

function istYm(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' }).format(now).slice(0, 7)
}

/** "2026-12" from ?m=, else this month. */
export function parseMonth(raw: unknown): string {
  const s = String(raw || '')
  if (/^20\d\d-(0[1-9]|1[0-2])$/.test(s) && s >= '2026-11' && s <= istYm()) return s
  return istYm()
}

export function previousMonth(m: string): string {
  const [y, mo] = m.split('-').map(Number)
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`
}

function monthBounds(m: string): { from: string; to: string } {
  const [y, mo] = m.split('-').map(Number)
  // 1st 00:00 IST = previous day 18:30 UTC.
  return { from: new Date(Date.UTC(y, mo - 1, 0, 18, 30)).toISOString(), to: new Date(Date.UTC(y, mo, 0, 18, 30)).toISOString() }
}

export function monthLabel(m: string): string {
  const [y, mo] = m.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, 15)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

/** Helpers for a month: recipient id -> set of colleagues helped. */
async function helpedInMonth(db: SupabaseClient, m: string): Promise<Map<string, Set<string>>> {
  const { from, to } = monthBounds(m)
  const out = new Map<string, Set<string>>()
  const add = (to_: string, from_: string) => {
    if (!to_ || !from_ || to_ === from_) return
    if (!out.has(to_)) out.set(to_, new Set())
    out.get(to_)!.add(from_)
  }
  const [marks, thanks] = await Promise.all([
    db.from('case_comment_helpful').select('dentist_id, case_comments!inner(dentist_id)').gte('created_at', from).lt('created_at', to).limit(5000),
    db.from('dentist_thanks').select('from_id, to_id, hidden').gte('created_at', from).lt('created_at', to).limit(5000),
  ])
  if (!marks.error) for (const r of (marks.data || []) as any[]) add(r.case_comments?.dentist_id, r.dentist_id)
  if (!thanks.error) for (const r of (thanks.data || []) as any[]) if (!r.hidden) add(r.to_id, r.from_id)
  return out
}

async function repliesInMonth(db: SupabaseClient, m: string, ids: string[]): Promise<Map<string, number>> {
  const { from, to } = monthBounds(m)
  const out = new Map<string, number>()
  if (!ids.length) return out
  const [a, b] = await Promise.all([
    db.from('case_comments').select('dentist_id').in('dentist_id', ids).gte('created_at', from).lt('created_at', to).limit(5000),
    db.from('network_post_replies').select('dentist_id').in('dentist_id', ids).gte('created_at', from).lt('created_at', to).limit(5000),
  ])
  for (const r of [...((a.data || []) as any[]), ...((b.data || []) as any[])]) out.set(r.dentist_id, (out.get(r.dentist_id) || 0) + 1)
  return out
}

export async function loadBoard(
  opts: { scope: BoardScope; city?: string | null; college?: string | null; month: string; viewerId?: string | null; top?: number },
  db: SupabaseClient = adminDb(),
): Promise<Board> {
  const top = opts.top ?? 20
  const place = opts.scope === 'india' ? 'All India' : opts.scope === 'city' ? (cityNameOf(opts.city) || 'Your City') : (opts.college || 'Your College')
  const base: Board = { scope: opts.scope, place, monthLabel: monthLabel(opts.month), month: opts.month, rows: [], me: null }
  if ((opts.scope === 'city' && !opts.city) || (opts.scope === 'college' && !opts.college)) return base

  const helped = await helpedInMonth(db, opts.month)
  const ids = Array.from(helped.keys())
  if (!ids.length) return base
  const people = new Map<string, any>()
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from('dentists')
      .select('id, name, slug, city, profile_photo, network_privacy, is_active, top_skills, specialties, account_type, student_course, student_branch, college, study_year')
      .in('id', ids.slice(i, i + 200))
    for (const d of (data || []) as any[]) people.set(d.id, d)
  }
  const norm = (s: string | null | undefined) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const inScope = (d: any) => d && d.is_active !== false && d.slug
    && (opts.scope === 'india' || (opts.scope === 'city' && d.city === opts.city) || (opts.scope === 'college' && norm(d.college) === norm(opts.college)))
  const pool = ids.filter(id => inScope(people.get(id)))
  const replies = await repliesInMonth(db, opts.month, pool)
  pool.sort((a, b) => helped.get(b)!.size - helped.get(a)!.size || (replies.get(b) || 0) - (replies.get(a) || 0))

  const toRow = (id: string, rank: number): BoardRow => {
    const d = people.get(id)
    return {
      rank, id, name: drName(d.name), slug: d.slug, photo: shownPhoto(d),
      line: [isStudent(d) ? studentLine(d) : expertHeadline(d, []), opts.scope === 'city' ? null : cityNameOf(d.city)].filter(Boolean).join(' · '),
      helped: helped.get(id)!.size, replies: replies.get(id) || 0,
    }
  }
  // Same score = same rank.
  const rows: BoardRow[] = []
  let rank = 0, prevKey = ''
  pool.forEach((id, i) => {
    const key = `${helped.get(id)!.size}:${replies.get(id) || 0}`
    if (key !== prevKey) { rank = i + 1; prevKey = key }
    rows.push(toRow(id, rank))
  })
  const me = opts.viewerId ? rows.find(r => r.id === opts.viewerId) || null : null
  return { ...base, rows: rows.slice(0, top), me: me && me.rank > top ? me : null }
}
