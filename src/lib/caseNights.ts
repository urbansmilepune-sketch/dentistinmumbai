// Case Night (6 Dec 2026, features dentists will love, round 2).
//
// One fixed evening a week, one senior, one case, about 30 minutes. The
// simplest honest version: no video. The team schedules a case and a host
// in Admin > Case Night (default Thursday 9 PM India time). Dentists see a
// countdown on home and /case-night, tap Remind Me (a phone alert 10
// minutes before, cron /api/cron/case-night), and at the time everyone
// discusses in the case's own replies, which show new replies live.

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb } from '@/lib/national'
import { casePath } from '@/lib/caseSlug'
import { drName } from '@/lib/dentistName'
import { summaryText } from '@/lib/caseSummary'
import { cityNameOf } from '@/lib/national'

/* eslint-disable @typescript-eslint/no-explicit-any */

export type NightState = 'upcoming' | 'live' | 'ended'

export interface CaseNight {
  id: string
  caseId: string
  caseTitle: string
  caseHref: string
  teaser: string
  host: { id: string; name: string; slug: string; photo: string | null; line: string }
  startsAt: string
  minutes: number
  note: string | null
  status: 'scheduled' | 'cancelled'
  rsvps: number
  replies: number
  viewerRsvp: boolean
}

const SELECT = 'id, case_id, host_id, starts_at, minutes, note, status, cases:case_id(id, title, description, question, comment_count, dentists!dentist_id(city)), host:host_id(id, name, slug, profile_photo, qualifications, city)'

export function nightState(n: { startsAt: string; minutes: number }, now = Date.now()): NightState {
  const start = Date.parse(n.startsAt)
  if (now < start) return 'upcoming'
  if (now < start + n.minutes * 60000) return 'live'
  return 'ended'
}

/** True if the night starts within `days` days (or has already started). */
export function startsWithin(n: { startsAt: string }, days: number, now = Date.now()): boolean {
  return Date.parse(n.startsAt) - now < days * 86400000
}

/** "Thursday, 11 Dec · 9:00 PM" in India time. */
export function nightWhen(iso: string): string {
  const d = new Date(iso)
  const day = d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).toUpperCase()
  return `${day} · ${time}`
}

/** The default slot: the next Thursday 9 PM India time at least 2 hours away. */
export function nextDefaultSlot(now = Date.now()): string {
  const ist = new Date(now + 5.5 * 3600000)
  for (let add = 0; add < 14; add++) {
    const day = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + add, 21, 0) - 5.5 * 3600000)
    const weekday = new Date(day.getTime() + 5.5 * 3600000).getUTCDay()
    if (weekday === 4 && day.getTime() - now > 2 * 3600000) return day.toISOString()
  }
  return new Date(now + 7 * 86400000).toISOString()
}

function toNight(r: any, rsvps: Map<string, number>, mine: Set<string>): CaseNight | null {
  if (!r.cases || !r.host) return null
  return {
    id: r.id, caseId: r.case_id, caseTitle: r.cases.title,
    caseHref: casePath({ id: r.cases.id, title: r.cases.title, city: r.cases.dentists?.city }),
    teaser: summaryText(r.cases.question || r.cases.description || '', 200),
    host: {
      id: r.host.id, name: drName(r.host.name), slug: r.host.slug, photo: r.host.profile_photo || null,
      line: [r.host.qualifications, cityNameOf(r.host.city)].filter(Boolean).join(' · '),
    },
    startsAt: r.starts_at, minutes: r.minutes || 30, note: r.note || null, status: r.status,
    rsvps: rsvps.get(r.id) || 0, replies: r.cases.comment_count || 0, viewerRsvp: mine.has(r.id),
  }
}

async function withRsvps(db: SupabaseClient, rows: any[], viewerId?: string | null): Promise<CaseNight[]> {
  const ids = rows.map(r => r.id)
  const rsvps = new Map<string, number>()
  const mine = new Set<string>()
  if (ids.length) {
    const { data } = await db.from('case_night_rsvps').select('night_id, dentist_id').in('night_id', ids).limit(5000)
    for (const r of (data || []) as any[]) {
      rsvps.set(r.night_id, (rsvps.get(r.night_id) || 0) + 1)
      if (viewerId && r.dentist_id === viewerId) mine.add(r.night_id)
    }
  }
  return rows.map(r => toNight(r, rsvps, mine)).filter(Boolean) as CaseNight[]
}

/** The next night that hasn't ended (live or upcoming). enabled=false until the SQL runs. */
export async function loadNextNight(viewerId?: string | null, db: SupabaseClient = adminDb()): Promise<{ enabled: boolean; night: CaseNight | null }> {
  const { data, error } = await db.from('case_nights').select(SELECT)
    .eq('status', 'scheduled').gte('starts_at', new Date(Date.now() - 3 * 3600000).toISOString())
    .order('starts_at', { ascending: true }).limit(5)
  if (error) return { enabled: false, night: null }
  const live = ((data || []) as any[]).filter(r => nightState({ startsAt: r.starts_at, minutes: r.minutes || 30 }) !== 'ended')
  const [night] = await withRsvps(db, live.slice(0, 1), viewerId)
  return { enabled: true, night: night || null }
}

export async function loadPastNights(limit = 8, db: SupabaseClient = adminDb()): Promise<CaseNight[]> {
  const { data, error } = await db.from('case_nights').select(SELECT)
    .eq('status', 'scheduled').lt('starts_at', new Date().toISOString())
    .order('starts_at', { ascending: false }).limit(limit + 2)
  if (error) return []
  const done = ((data || []) as any[]).filter(r => nightState({ startsAt: r.starts_at, minutes: r.minutes || 30 }) === 'ended').slice(0, limit)
  return withRsvps(db, done)
}

/** For the admin: upcoming and recent nights, cancelled included. */
export async function loadAdminNights(db: SupabaseClient = adminDb()): Promise<{ enabled: boolean; nights: CaseNight[] }> {
  const { data, error } = await db.from('case_nights').select(SELECT)
    .gte('starts_at', new Date(Date.now() - 30 * 86400000).toISOString())
    .order('starts_at', { ascending: false }).limit(30)
  if (error) return { enabled: false, nights: [] }
  return { enabled: true, nights: await withRsvps(db, (data || []) as any[]) }
}

/** A night for this case that is live now or starts within 24 hours (for the case page banner). */
export async function nightForCase(caseId: string, db: SupabaseClient = adminDb()): Promise<CaseNight | null> {
  const { data, error } = await db.from('case_nights').select(SELECT)
    .eq('case_id', caseId).eq('status', 'scheduled')
    .gte('starts_at', new Date(Date.now() - 3 * 3600000).toISOString())
    .lte('starts_at', new Date(Date.now() + 24 * 3600000).toISOString())
    .order('starts_at', { ascending: true }).limit(2)
  if (error) return null
  const open = ((data || []) as any[]).filter(r => nightState({ startsAt: r.starts_at, minutes: r.minutes || 30 }) !== 'ended')
  const [n] = await withRsvps(db, open.slice(0, 1))
  return n || null
}
