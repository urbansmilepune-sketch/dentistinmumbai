// Admin › Week-12 Dentists (6 Dec 2026). Reads admin_week12_report() from
// supabase/migrations/20261206150000_week12_tracking.sql (one database call)
// and turns cities into states for the split table.
//
// Monetisation gate (Ashish, 6 Dec 2026): 20,000 dentists across India
// (students, practising, non-practising) still using the app about 10 minutes
// a day 12 weeks after installing. Suggested rule, set in the SQL defaults:
// installed 84+ days ago, and in the last 7 complete days opened the app on
// 4+ days and spent 70+ minutes in all.

import type { SupabaseClient } from '@supabase/supabase-js'
import { CITY_CONFIGS } from '@/config/cities'

export const GATE_TARGET = 20_000

export type ProfileType = 'Student' | 'Practising' | 'Non-Practising'
export const PROFILE_TYPES: ProfileType[] = ['Practising', 'Non-Practising', 'Student']

export interface Counts { profiles: number; installed: number; past12: number; week12: number; activeNow: number }
export interface StateRow { state: string; byType: Record<ProfileType, Counts>; total: Counts }

export interface Week12Report {
  sqlRun: boolean
  generatedAt: string | null
  rule: { minMinutes: number; minDays: number; weeks: number }
  total: Counts
  byType: Record<ProfileType, Counts>
  states: StateRow[]
  usage: { opened: number; withMinutes: number; avgMinutesPerDay: number; days1: number; days2to3: number; days4to6: number; days7: number }
  daily: { day: string; dentists: number; minutes: number }[]
  installsByWeek: { week: string; installs: number }[]
  week1: { cohort: number; verified: number; followedAny: number; followed3: number; avgFollows: number; liked: number; commented: number; posted: number; activated: number }
  replies: { kind: 'case' | 'question'; items: number; replied: number; within2h: number; medianMinutes: number | null }[]
  feed: { day: string; items: number; cases: number; posts: number; recs: number }[]
  invites: { sent: number; senders: number; accepted: number; appDentists30d: number }
}

const zero = (): Counts => ({ profiles: 0, installed: 0, past12: 0, week12: 0, activeNow: 0 })
const n = (v: unknown) => Number(v) || 0

function typeOf(accountType: string | null): ProfileType {
  return accountType === 'student' ? 'Student' : accountType === 'no_clinic' ? 'Non-Practising' : 'Practising'
}

/** The dentist's state: their city's state, else their dental council's state. */
export function stateOf(city: string | null, councilState: string | null): string {
  const cfg = city ? (CITY_CONFIGS as Record<string, { state?: string }>)[city] : undefined
  return (cfg?.state || '').trim() || (councilState || '').trim() || 'State Not Known'
}

function add(into: Counts, r: Counts) {
  into.profiles += r.profiles; into.installed += r.installed; into.past12 += r.past12
  into.week12 += r.week12; into.activeNow += r.activeNow
}

export function emptyReport(sqlRun: boolean): Week12Report {
  return {
    sqlRun, generatedAt: null, rule: { minMinutes: 10, minDays: 4, weeks: 12 },
    total: zero(), byType: { Student: zero(), Practising: zero(), 'Non-Practising': zero() }, states: [],
    usage: { opened: 0, withMinutes: 0, avgMinutesPerDay: 0, days1: 0, days2to3: 0, days4to6: 0, days7: 0 },
    daily: [], installsByWeek: [],
    week1: { cohort: 0, verified: 0, followedAny: 0, followed3: 0, avgFollows: 0, liked: 0, commented: 0, posted: 0, activated: 0 },
    replies: [], feed: [], invites: { sent: 0, senders: 0, accepted: 0, appDentists30d: 0 },
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any -- the report is jsonb */
export async function loadWeek12Report(db: SupabaseClient): Promise<Week12Report> {
  const { data, error } = await db.rpc('admin_week12_report')
  if (error || !data) {
    if (error) console.error('[admin/week12]', error.message)
    return emptyReport(false)
  }
  const raw = data as any
  const out = emptyReport(true)
  out.generatedAt = raw.generated_at ?? null
  out.rule = { minMinutes: n(raw.rule?.min_minutes) || 10, minDays: n(raw.rule?.min_days) || 4, weeks: n(raw.rule?.weeks) || 12 }

  const states = new Map<string, StateRow>()
  for (const g of (raw.gate || []) as any[]) {
    const c: Counts = { profiles: n(g.profiles), installed: n(g.installed), past12: n(g.past_12_weeks), week12: n(g.week12_active), activeNow: n(g.active_now) }
    const t = typeOf(g.account_type ?? null)
    const s = stateOf(g.city ?? null, g.council_state ?? null)
    let row = states.get(s)
    if (!row) { row = { state: s, byType: { Student: zero(), Practising: zero(), 'Non-Practising': zero() }, total: zero() }; states.set(s, row) }
    add(row.byType[t], c); add(row.total, c); add(out.byType[t], c); add(out.total, c)
  }
  out.states = [...states.values()].sort((a, b) =>
    b.total.week12 - a.total.week12 || b.total.activeNow - a.total.activeNow || b.total.installed - a.total.installed || b.total.profiles - a.total.profiles || a.state.localeCompare(b.state))

  const u = raw.usage || {}
  out.usage = { opened: n(u.opened), withMinutes: n(u.with_minutes), avgMinutesPerDay: n(u.avg_minutes_per_day), days1: n(u.days_1), days2to3: n(u.days_2_3), days4to6: n(u.days_4_6), days7: n(u.days_7) }
  out.daily = ((raw.daily || []) as any[]).map(d => ({ day: String(d.day), dentists: n(d.dentists), minutes: n(d.minutes) }))
  out.installsByWeek = ((raw.installs_by_week || []) as any[]).map(d => ({ week: String(d.week), installs: n(d.installs) }))
  const w = raw.week1 || {}
  out.week1 = { cohort: n(w.cohort), verified: n(w.verified), followedAny: n(w.followed_any), followed3: n(w.followed_3), avgFollows: n(w.avg_follows), liked: n(w.liked), commented: n(w.commented), posted: n(w.posted), activated: n(w.activated) }
  out.replies = ((raw.replies || []) as any[]).map(r => ({
    kind: r.kind === 'question' ? 'question' as const : 'case' as const,
    items: n(r.items), replied: n(r.replied), within2h: n(r.within_2h), medianMinutes: r.median_minutes == null ? null : n(r.median_minutes),
  }))
  out.feed = ((raw.feed || []) as any[]).map(f => ({ day: String(f.day), items: n(f.items), cases: n(f.cases), posts: n(f.posts), recs: n(f.recs) }))
  const i = raw.invites || {}
  out.invites = { sent: n(i.sent), senders: n(i.senders), accepted: n(i.accepted), appDentists30d: n(i.app_dentists_30d) }
  return out
}
