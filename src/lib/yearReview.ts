// Year in Review (6 Dec 2026, features dentists will love, batch 1).
//
// "Your 2026 on DentistIn": cases shared, colleagues reached, colleagues
// helped, replies given, likes and new followers, plus the top case. Shown
// at /year/<slug> with a share card (/api/og/year/<slug>). The home card
// appears from 1 December to 15 January; the page works all year.
//
// All numbers come from existing tables, counted for the calendar year in
// India time. Each query is pinned to one dentist and capped, so it stays
// light on the Supabase free plan. Zero numbers are hidden on the page and
// the card, so a new dentist never sees "0 cases".

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb } from '@/lib/national'
import { casePath } from '@/lib/caseSlug'
import { getSpecialty } from '@/lib/dentalSpecialties'

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface YearReview {
  year: number
  /** Joined the network this year: "Your first year on DentistIn". */
  firstYear: boolean
  cases: number
  reached: number
  helped: number
  replies: number
  likes: number
  followers: number
  thanks: number
  topCase: { title: string; href: string; specialtyLabel: string | null; views: number; likes: number; replies: number } | null
  /** Most active month, e.g. "December" (null when under 3 actions). */
  busiestMonth: string | null
}

function istParts(now = new Date()): { y: number; m: number; d: number } {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(now).split('-').map(Number)
  return { y, m, d }
}

/** Which year to review today, and whether the home card shows (1 Dec to 15 Jan). */
export function reviewYear(now = new Date()): { year: number; showCard: boolean } {
  const { y, m, d } = istParts(now)
  if (m === 12) return { year: y, showCard: true }
  if (m === 1 && d <= 15) return { year: y - 1, showCard: true }
  return { year: y, showCard: false }
}

/** A sensible year from ?y= (2025 up to this year), else the review year. */
export function parseYear(raw: unknown, now = new Date()): number {
  const n = Number(raw)
  const { y } = istParts(now)
  if (Number.isInteger(n) && n >= 2025 && n <= y) return n
  return reviewYear(now).year
}

function bounds(year: number): { from: string; to: string } {
  // India time: 1 Jan 00:00 IST = 31 Dec 18:30 UTC of the year before.
  return { from: new Date(Date.UTC(year - 1, 11, 31, 18, 30)).toISOString(), to: new Date(Date.UTC(year, 11, 31, 18, 30)).toISOString() }
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export async function loadYearReview(dentist: { id: string; created_at?: string | null; network_claimed_at?: string | null }, year: number, db: SupabaseClient = adminDb()): Promise<YearReview> {
  const { from, to } = bounds(year)
  const inYear = (q: any, col = 'created_at'): any => q.gte(col, from).lt(col, to)

  const [casesRes, commentsRes, postRepliesRes, followersRes, viewsRes, thanksRes] = await Promise.all([
    inYear(db.from('cases').select('id, title, specialty, created_at, like_count, comment_count, view_count, dentists!dentist_id(city)')
      .eq('dentist_id', dentist.id).eq('status', 'approved')).limit(1000),
    inYear(db.from('case_comments').select('id, created_at').eq('dentist_id', dentist.id)).limit(2000),
    inYear(db.from('network_post_replies').select('id, created_at').eq('dentist_id', dentist.id)).limit(2000),
    inYear(db.from('dentist_follows').select('id', { count: 'exact', head: true }).eq('following_id', dentist.id)),
    inYear(db.from('case_views').select('viewer_id').eq('author_id', dentist.id)).limit(5000),
    inYear(db.from('dentist_thanks').select('from_id, hidden').eq('to_id', dentist.id)).limit(2000),
  ])

  const cases = ((casesRes.error ? [] : casesRes.data) || []) as any[]
  const comments = ((commentsRes.error ? [] : commentsRes.data) || []) as any[]
  const postReplies = ((postRepliesRes.error ? [] : postRepliesRes.data) || []) as any[]
  const reached = new Set(((viewsRes.error ? [] : viewsRes.data) || []).map((r: any) => r.viewer_id as string))
  reached.delete(dentist.id)
  const thanksRows = ((thanksRes.error ? [] : thanksRes.data) || []).filter((r: any) => !r.hidden) as any[]

  // Colleagues helped: thanked them, or marked one of their replies helpful, this year.
  const helped = new Set<string>(thanksRows.map(r => r.from_id as string))
  const myCommentIds = comments.map(c => c.id as string)
  for (let i = 0; i < myCommentIds.length; i += 300) {
    const { data, error } = await inYear(db.from('case_comment_helpful').select('dentist_id').in('comment_id', myCommentIds.slice(i, i + 300))).limit(5000)
    if (error) break
    for (const m of (data || []) as any[]) helped.add(m.dentist_id)
  }
  helped.delete(dentist.id)

  // Likes on this year's cases (the running count on each case).
  const likes = cases.reduce((n, c) => n + (c.like_count || 0), 0)

  const score = (c: any) => (c.like_count || 0) * 3 + (c.comment_count || 0) * 2 + (c.view_count || 0) * 0.1
  const top = [...cases].sort((a, b) => score(b) - score(a))[0]

  const perMonth = new Array(12).fill(0)
  const monthOf = (iso: string) => Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', month: '2-digit' }).format(new Date(iso))) - 1
  for (const r of [...cases, ...comments, ...postReplies]) perMonth[monthOf(r.created_at)]++
  const best = perMonth.indexOf(Math.max(...perMonth))
  const actions = perMonth.reduce((a, b) => a + b, 0)

  const joined = dentist.network_claimed_at || dentist.created_at || null
  return {
    year,
    firstYear: !!joined && Date.parse(joined) >= Date.parse(from),
    cases: cases.length,
    reached: reached.size,
    helped: helped.size,
    replies: comments.length + postReplies.length,
    likes,
    followers: followersRes.error ? 0 : followersRes.count ?? 0,
    thanks: thanksRows.length,
    topCase: top ? {
      title: top.title, href: casePath({ id: top.id, title: top.title, city: top.dentists?.city }),
      specialtyLabel: getSpecialty(top.specialty)?.label ?? null,
      views: top.view_count || 0, likes: top.like_count || 0, replies: top.comment_count || 0,
    } : null,
    busiestMonth: actions >= 3 ? MONTHS[best] : null,
  }
}

/** The numbers worth showing, biggest story first, zeros left out. */
export function yearStats(r: YearReview): Array<{ n: number; label: string }> {
  return [
    { n: r.reached, label: r.reached === 1 ? 'colleague saw my cases' : 'colleagues saw my cases' },
    { n: r.helped, label: r.helped === 1 ? 'colleague I helped' : 'colleagues I helped' },
    { n: r.cases, label: r.cases === 1 ? 'case shared' : 'cases shared' },
    { n: r.replies, label: r.replies === 1 ? 'reply to a colleague' : 'replies to colleagues' },
    { n: r.likes, label: r.likes === 1 ? 'like on my cases' : 'likes on my cases' },
    { n: r.followers, label: r.followers === 1 ? 'new follower' : 'new followers' },
  ].filter(s => s.n > 0)
}
