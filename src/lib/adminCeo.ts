// CEO admin (9 Dec 2026): CEO Home, Live & Usage, Sponsor Audience and the
// one-dentist full view. Mockup approved by Ashish 9 Dec 2026:
// https://claude.ai/artifact/U5QJgskFJ57TyyqaYypT9N
//
// Everything reads with the service role and never touches the patients
// table. Appointments are only counted (dentist_id + created_at).
// Live users, minutes on the website and India-site / app page use come from
// supabase/migrations/20261209170000_ceo_usage_tracking.sql; before that SQL
// runs those numbers are null and the page says "starts after setup".
//
// Reads page through rows (1,000 at a time). That is fine for thousands of
// dentists; at 20,000+ move the heavy counts into SQL functions.

import type { SupabaseClient } from '@supabase/supabase-js'
import { CITY_CONFIGS } from '@/config/cities'
import { dentistTypeOf, type DentistType } from '@/lib/dentistType'
import { loadWeek12Report, type ProfileType } from '@/lib/adminWeek12'
import { profileScore } from '@/lib/profileScore'
import { DIKSHA_SLUGS, DIKSHA_START_IST } from '@/lib/punePushList'

/* eslint-disable @typescript-eslint/no-explicit-any -- loose row shapes from many tables */

const DAY = 86_400_000
const IST_MS = 330 * 60_000
export const MIN_SPONSOR_GROUP = 10
export const ACTOR_EVENTS = ['dashboard_login', 'india_visit'] as const

export type TypeFilter = DentistType | 'all'
export type Period = 7 | 30 | 90

export function normalizeCeoPeriod(v: unknown): Period {
  const n = Number(v)
  return n === 30 || n === 90 ? n : 7
}
export function normalizeTypeFilter(v: unknown): TypeFilter {
  return v === 'practising' || v === 'no_clinic' || v === 'student' ? v : 'all'
}

const iso = (ms: number) => new Date(ms).toISOString()
/** India date (YYYY-MM-DD) for a UTC time in ms. */
const istDay = (ms: number) => new Date(ms + IST_MS).toISOString().slice(0, 10)
/** Start of today in India, as UTC ms. */
const istTodayStart = () => Date.parse(istDay(Date.now()) + 'T00:00:00Z') - IST_MS

/** Read every row of a query, 1,000 at a time. Missing table or column: []. */
async function all<T = any>(make: () => any, cap = 50_000): Promise<{ rows: T[]; ok: boolean }> {
  const rows: T[] = []
  for (let from = 0; from < cap; from += 1000) {
    const { data, error } = await make().range(from, from + 999)
    if (error) return { rows, ok: false }
    rows.push(...((data || []) as T[]))
    if (!data || data.length < 1000) break
  }
  return { rows, ok: true }
}

async function count(q: any): Promise<number> {
  const { count: c, error } = await q
  return error ? 0 : c || 0
}

const titleCase = (s: string) => s.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\b\w/g, c => c.toUpperCase())

// ─── Dentists ────────────────────────────────────────────────────────────

export interface DentistSlim {
  id: string; name: string; slug: string | null; city: string | null; account_type: string | null
  is_verified: boolean; created_at: string; ref: string | null; network_claimed_at: string | null
  student_place: string | null; open_to_work: boolean; specialties: string[] | null; qualifications: string | null
  email: string | null; tier: string | null; event_alerts_off: boolean | null; verify_requested_at: string | null
  type: DentistType; place: string
}

function placeOf(d: any): string {
  const cfg = d.city ? (CITY_CONFIGS as any)[d.city] : null
  if (cfg) return cfg.cityName
  const p = String(d.student_place || '').trim()
  return p ? titleCase(p.toLowerCase()) : 'Place Not Given'
}

async function loadDentists(db: SupabaseClient): Promise<DentistSlim[]> {
  const { rows } = await all(() => db.from('dentists')
    .select('id, name, slug, city, account_type, is_verified, created_at, ref, network_claimed_at, student_place, open_to_work, specialties, qualifications, email, tier, event_alerts_off, verify_requested_at')
    .order('created_at', { ascending: true }))
  return rows.map((d: any) => ({ ...d, is_verified: !!d.is_verified, open_to_work: !!d.open_to_work, type: dentistTypeOf(d), place: placeOf(d) }))
}

function scope(dentists: DentistSlim[], type: TypeFilter, city: string | null): DentistSlim[] {
  const cityName = city ? String((CITY_CONFIGS as any)[city]?.cityName || city).toLowerCase() : null
  return dentists.filter(d =>
    (type === 'all' || d.type === type) &&
    (!cityName || d.city === city || d.place.toLowerCase().includes(cityName)))
}

// ─── Who was active ──────────────────────────────────────────────────────

/** Content tables: [table, dentist column]. Each saved row is a dentist doing something. */
const CONTENT: [string, string][] = [
  ['cases', 'dentist_id'], ['case_comments', 'dentist_id'], ['case_likes', 'dentist_id'],
  ['dentist_follows', 'follower_id'], ['dm_messages', 'sender_id'], ['community_posts', 'dentist_id'],
  ['contest_entries', 'dentist_id'], ['network_posts', 'dentist_id'], ['ask_questions', 'dentist_id'],
]

interface ActivityRow { id: string; at: number; source: 'clinic' | 'india' | 'app' | 'content' }

/** Everything that shows a dentist was on dentistIN since `sinceMs`. */
async function loadActivity(db: SupabaseClient, sinceMs: number): Promise<{ rows: ActivityRow[]; webDaysOk: boolean }> {
  const since = iso(sinceMs)
  const sinceDay = istDay(sinceMs)
  const [ev, views, appDays, webDays, ...content] = await Promise.all([
    all(() => db.from('analytics_events').select('dentist_id, event_type, created_at').in('event_type', ACTOR_EVENTS as unknown as string[]).gte('created_at', since)),
    all(() => db.from('analytics_events').select('dentist_id, created_at').like('event_type', 'dashboard_view:%').gte('created_at', since)),
    all(() => db.from('dentist_app_days').select('dentist_id, day, last_at').gte('day', sinceDay)),
    all(() => db.from('dentist_web_days').select('dentist_id, day, surface, last_at').gte('day', sinceDay)),
    ...CONTENT.map(([t, col]) => all(() => db.from(t).select(`${col}, created_at`).gte('created_at', since))),
  ])
  const rows: ActivityRow[] = []
  for (const e of ev.rows as any[]) if (e.dentist_id) rows.push({ id: e.dentist_id, at: Date.parse(e.created_at), source: e.event_type === 'india_visit' ? 'india' : 'clinic' })
  for (const e of views.rows as any[]) if (e.dentist_id) rows.push({ id: e.dentist_id, at: Date.parse(e.created_at), source: 'clinic' })
  for (const d of appDays.rows as any[]) rows.push({ id: d.dentist_id, at: Date.parse(d.last_at || d.day), source: 'app' })
  for (const d of webDays.rows as any[]) rows.push({ id: d.dentist_id, at: Date.parse(d.last_at || d.day), source: d.surface === 'india' ? 'india' : 'clinic' })
  content.forEach((res, i) => {
    const col = CONTENT[i][1]
    for (const r of res.rows as any[]) if (r[col]) rows.push({ id: r[col], at: Date.parse(r.created_at), source: 'content' })
  })
  return { rows, webDaysOk: webDays.ok }
}

function activeIn(rows: ActivityRow[], fromMs: number, toMs: number, ids: Set<string>): Set<string> {
  const out = new Set<string>()
  for (const r of rows) if (r.at >= fromMs && r.at < toMs && ids.has(r.id)) out.add(r.id)
  return out
}

const W12_TYPE: Record<DentistType, ProfileType> = { practising: 'Practising', no_clinic: 'Non-Practising', student: 'Student' }

// ─── CEO Home ────────────────────────────────────────────────────────────

export type ListFilter = 'all' | 'new' | 'never-india' | 'no-app' | 'quiet' | 'open-to-work'
export interface NeedItem { n: number; title: string; why: string; cta: string; section: string; tone: 'hot' | 'warm' | 'calm'; listFilter?: ListFilter }
export interface Bar { label: string; n: number; note?: string }

export interface CeoHome {
  asOf: string
  period: Period
  type: TypeFilter
  week12: { active: number; target: number; installs: number; appWeek: number; sqlRun: boolean }
  kpis: { total: number; newNow: number; newPrev: number; activeNow: number; activePrev: number; activeToday: number; active30: number; onIndia: number; casesComments: number; casesNow: number; commentsNow: number; liveCases: number; bookings30: number; verified: number }
  types: { type: DentistType; total: number; newNow: number; activeNow: number }[]
  openToWork: number
  switchedThisMonth: number
  funnel: Bar[]
  sources: Bar[]
  cities: Bar[]
  engagement: Bar[]
  whatsapp: { sent: number; read: number; delivered: number; failed: number }
  money: { paidEvents: number; paidEventsRupees: number; paidTiers: number; bookings30: number }
  needs: NeedItem[]
}

export async function loadCeoHome(db: SupabaseClient, opts: { period: Period; type: TypeFilter; city: string | null }): Promise<CeoHome> {
  const now = Date.now()
  const P = opts.period * DAY
  const allDentists = await loadDentists(db)
  const ds = scope(allDentists, opts.type, opts.city)
  const ids = new Set(ds.map(d => d.id))
  const inIds = (id: string | null | undefined) => !!id && ids.has(id)
  const lookback = Math.max(2 * P, 30 * DAY)

  const [act, w12, regs, follows, firstCases, cases, comments, likes, entries, posts, dms, wa, appts, paidEvents, pendingRegs, pendingCases] = await Promise.all([
    loadActivity(db, now - lookback),
    loadWeek12Report(db),
    all(() => db.from('dentist_registrations').select('email, ref_no')),
    all(() => db.from('dentist_follows').select('follower_id, created_at')),
    all(() => db.from('cases').select('dentist_id')),
    all(() => db.from('cases').select('dentist_id, status, created_at')),
    all(() => db.from('case_comments').select('dentist_id, created_at').gte('created_at', iso(now - P))),
    all(() => db.from('case_likes').select('dentist_id, created_at').gte('created_at', iso(now - P))),
    all(() => db.from('contest_entries').select('dentist_id, created_at').gte('created_at', iso(now - P))),
    all(() => db.from('community_posts').select('dentist_id, created_at').gte('created_at', iso(now - P))),
    all(() => db.from('dm_messages').select('sender_id, created_at').gte('created_at', iso(now - P))),
    all(() => db.from('whatsapp_send_log').select('status, dentist_id').gte('created_at', iso(now - 7 * DAY))),
    all(() => db.from('appointments').select('dentist_id').gte('created_at', iso(now - 30 * DAY))),
    all(() => db.from('events').select('amount_rupees, paid_at').eq('payment_status', 'paid').gte('paid_at', iso(now - 30 * DAY))),
    count(db.from('dentist_registrations').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
    count(db.from('cases').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
  ])

  const activeNow = activeIn(act.rows, now - P, now + DAY, ids)
  const activePrev = activeIn(act.rows, now - 2 * P, now - P, ids)
  const activeToday = activeIn(act.rows, istTodayStart(), now + DAY, ids)
  const active30 = activeIn(act.rows, now - 30 * DAY, now + DAY, ids)
  const newNow = ds.filter(d => Date.parse(d.created_at) >= now - P)
  const newPrev = ds.filter(d => { const t = Date.parse(d.created_at); return t >= now - 2 * P && t < now - P })

  const casesNow = (cases.rows as any[]).filter(c => inIds(c.dentist_id) && Date.parse(c.created_at) >= now - P).length
  const commentsNow = (comments.rows as any[]).filter(c => inIds(c.dentist_id)).length
  const liveCases = (cases.rows as any[]).filter(c => inIds(c.dentist_id) && c.status === 'approved').length

  // Week-12 (app). The SQL report splits by type; with a city filter it can't, so show all-India.
  let w12Active = w12.total.week12, w12Installs = w12.total.installed
  if (opts.type !== 'all') { w12Active = w12.byType[W12_TYPE[opts.type]].week12; w12Installs = w12.byType[W12_TYPE[opts.type]].installed }
  const appWeek = new Set(act.rows.filter(r => r.source === 'app' && r.at >= now - 7 * DAY && ids.has(r.id)).map(r => r.id)).size

  // Funnel (all time, within scope).
  const followCount = new Map<string, number>()
  for (const f of follows.rows as any[]) followCount.set(f.follower_id, (followCount.get(f.follower_id) || 0) + 1)
  const posted = new Set((firstCases.rows as any[]).map(c => c.dentist_id))
  const verified = ds.filter(d => d.is_verified).length
  const onIndia = ds.filter(d => d.network_claimed_at).length
  const active7 = activeIn(act.rows, now - 7 * DAY, now + DAY, ids)
  const funnel: Bar[] = [
    { label: 'Signed Up', n: ds.length },
    { label: 'Verified', n: verified },
    { label: 'Joined India Network', n: onIndia },
    { label: 'Followed 3+ Dentists', n: ds.filter(d => (followCount.get(d.id) || 0) >= 3).length },
    { label: 'Posted A First Case', n: ds.filter(d => posted.has(d.id)).length },
    { label: 'Active This Week', n: active7.size },
    { label: 'Week-12 Active', n: w12Active },
  ]

  // Sources.
  const regRef = new Map<string, string>()
  for (const r of regs.rows as any[]) if (r.email) regRef.set(String(r.email).toLowerCase(), String(r.ref_no || ''))
  let contest = 0, invite = 0, self = 0, cityForm = 0
  for (const d of ds) {
    const ref = (d.ref || '').toUpperCase()
    if (ref.startsWith('CONTEST')) contest++
    else if (ref) invite++
    else if (d.type !== 'practising' || (regRef.get((d.email || '').toLowerCase()) || '').startsWith('IN-')) self++
    else cityForm++
  }
  const sources: Bar[] = [
    { label: 'Invited By A Dentist (Code)', n: invite },
    { label: 'City Site Form Or Added By Team', n: cityForm },
    { label: 'dentistinindia.in /join Or App', n: self },
    { label: 'Contest (CONTEST- Code)', n: contest },
  ]

  // Cities.
  const byPlace = new Map<string, number>()
  for (const d of ds) byPlace.set(d.place, (byPlace.get(d.place) || 0) + 1)
  const placeRows = [...byPlace.entries()].sort((a, b) => b[1] - a[1])
  const cities: Bar[] = placeRows.slice(0, 7).map(([label, n]) => ({ label, n }))
  const rest = placeRows.slice(7).reduce((s, [, n]) => s + n, 0)
  if (rest) cities.push({ label: `Other ${placeRows.length - 7} Places`, n: rest })

  const types = (['practising', 'no_clinic', 'student'] as DentistType[]).map(t => ({
    type: t,
    total: ds.filter(d => d.type === t).length,
    newNow: newNow.filter(d => d.type === t).length,
    activeNow: ds.filter(d => d.type === t && activeNow.has(d.id)).length,
  }))

  const engagement: Bar[] = [
    { label: 'Cases Posted', n: casesNow },
    { label: 'Comments', n: commentsNow },
    { label: 'Case Likes', n: (likes.rows as any[]).filter(r => inIds(r.dentist_id)).length },
    { label: 'New Follows', n: (follows.rows as any[]).filter(f => inIds(f.follower_id) && Date.parse(f.created_at) >= now - P).length },
    { label: 'Contest Entries', n: (entries.rows as any[]).filter(r => inIds(r.dentist_id)).length },
    { label: 'Community Posts', n: (posts.rows as any[]).filter(r => inIds(r.dentist_id)).length },
    { label: 'Private Messages', n: (dms.rows as any[]).filter(r => inIds(r.sender_id)).length },
  ]

  const whatsapp = { sent: 0, read: 0, delivered: 0, failed: 0 }
  for (const w of wa.rows as any[]) {
    whatsapp.sent++
    if (w.status === 'read') whatsapp.read++
    else if (w.status === 'delivered') whatsapp.delivered++
    else if (w.status === 'failed') whatsapp.failed++
  }
  const bookings30 = (appts.rows as any[]).filter(a => inIds(a.dentist_id)).length
  const money = {
    paidEvents: paidEvents.rows.length,
    paidEventsRupees: (paidEvents.rows as any[]).reduce((s, e) => s + (Number(e.amount_rupees) || 0), 0),
    paidTiers: ds.filter(d => d.tier && d.tier !== 'free').length,
    bookings30,
  }

  const neverIndia = ds.filter(d => d.is_verified && !d.network_claimed_at).length
  const noApp = Math.max(0, ds.length - w12Installs)
  const toVerify = ds.filter(d => d.verify_requested_at && !d.is_verified).length
  const openToWork = ds.filter(d => d.open_to_work).length
  const needs: NeedItem[] = ([
    { n: neverIndia, title: 'Verified Dentists Never On dentistinindia.in', why: 'Send the one-tap sign-in invite on WhatsApp', cta: 'See List', section: 'dentists', tone: 'hot', listFilter: 'never-india' },
    { n: noApp, title: 'Dentists Without The App', why: 'The app is the Week-12 number. Big push after iOS approval.', cta: 'See List', section: 'dentists', tone: 'hot', listFilter: 'no-app' },
    { n: newNow.length, title: `New Sign-Ups (${opts.period} Days) To Welcome`, why: newNow.slice(-2).map(d => `${d.name} · ${d.place}`).join(', ') || '', cta: 'Welcome', section: 'welcome', tone: 'warm' },
    { n: pendingRegs, title: 'Registrations Waiting For Approval', why: 'Approve or decline with a reason', cta: 'Review', section: 'registrations', tone: 'warm' },
    { n: toVerify, title: 'Dentists Asked To Be Verified', why: 'Check their council number', cta: 'Verify', section: 'verify', tone: 'warm' },
    { n: pendingCases, title: 'Cases Waiting For Review', why: 'Approve so they show in the feed', cta: 'Review', section: 'cases', tone: 'warm' },
    { n: openToWork, title: 'Dentists Open To Work', why: 'Match them with job posts or clinics hiring', cta: 'See List', section: 'dentists', tone: 'calm', listFilter: 'open-to-work' },
    { n: whatsapp.failed, title: 'WhatsApp Messages Failed (7 Days)', why: 'Check the number or template', cta: 'Check', section: 'communications', tone: 'calm' },
  ] as NeedItem[]).filter(x => x.n > 0)

  const monthStart = now - 30 * DAY
  const switched = await count(db.from('dentists').select('id', { count: 'exact', head: true }).gte('became_practising_at', iso(monthStart)))

  return {
    asOf: new Date(now).toISOString(),
    period: opts.period,
    type: opts.type,
    week12: { active: w12Active, target: 20_000, installs: w12Installs, appWeek, sqlRun: w12.sqlRun },
    kpis: {
      total: ds.length, newNow: newNow.length, newPrev: newPrev.length,
      activeNow: activeNow.size, activePrev: activePrev.size, activeToday: activeToday.size, active30: active30.size,
      onIndia, casesComments: casesNow + commentsNow, casesNow, commentsNow, liveCases, bookings30, verified,
    },
    types, openToWork, switchedThisMonth: switched, funnel, sources, cities, engagement, whatsapp, money, needs,
  }
}

// ─── Live & Usage ────────────────────────────────────────────────────────

export interface LiveRow { id: string; name: string; type: DentistType; surface: string; page: string; lastSeen: string }
export interface FeatureRow {
  name: string; where: 'Clinic' | 'India' | 'App'; uses7: number; uses30: number; dentists30: number; dentistsEver: number
  last: string | null; verdict: 'Popular' | 'Some Use' | 'Rarely Used' | 'Stopped' | 'Never Used'; how: 'Page views' | 'Saved posts' | 'Page opens'
}
export interface Usage {
  asOf: string
  trackingReady: boolean
  liveNow: number | null
  live: LiveRow[]
  activeToday: number; active7: number; active30: number; total: number
  minutesPerActive7: number | null
  hours: number[]
  surfaces: { clinicEver: number; clinicLogins7: number; indiaEver: number; indiaVisits7: number; appInstalls: number; appOpened7: number }
  features: FeatureRow[]
}

const CLINIC_LABELS: Record<string, string> = {
  overview: 'Overview', patients: 'Patients List', appointments: 'Appointments', profile: 'Profile Edit', billing: 'Billing',
  photos: 'Clinic Photos', hours: 'Clinic Hours', articles: 'Articles', visit: 'Visit Notes', calendar: 'Calendar',
  locations: 'Locations', staff: 'Staff', treatments: 'Treatments', 'consent-forms': 'Consent Forms', analytics: 'My Analytics',
  'lab-work': 'Lab Work', expenses: 'Expenses', 'emr-templates': 'Note Templates', enquiries: 'Enquiries', recalls: 'Recalls',
  communications: 'Patient Messages', badge: 'Badge', 'google-booking': 'Google Booking Button',
}

function verdictOf(f: { uses30: number; dentists30: number; dentistsEver: number }): FeatureRow['verdict'] {
  if (f.dentistsEver === 0) return 'Never Used'
  if (f.uses30 === 0) return 'Stopped'
  if (f.dentists30 >= 10) return 'Popular'
  if (f.dentists30 >= 3) return 'Some Use'
  return 'Rarely Used'
}

export async function loadUsage(db: SupabaseClient, opts: { type: TypeFilter; city: string | null }): Promise<Usage> {
  const now = Date.now()
  const dentists = await loadDentists(db)
  const ds = scope(dentists, opts.type, opts.city)
  const ids = new Set(ds.map(d => d.id))
  const byId = new Map(ds.map(d => [d.id, d]))

  const [act, presence, views, featureDays, minutesWeb, minutesApp, installs, logins7, india7, ...content] = await Promise.all([
    loadActivity(db, now - 30 * DAY),
    all(() => db.from('dentist_presence').select('dentist_id, last_seen_at, surface, page').gte('last_seen_at', iso(now - 30 * 60_000)).order('last_seen_at', { ascending: false })),
    all(() => db.from('analytics_events').select('dentist_id, event_type, created_at').like('event_type', 'dashboard_view:%')),
    all(() => db.from('dentist_feature_days').select('dentist_id, day, feature, opens')),
    all(() => db.from('dentist_web_days').select('dentist_id, seconds').gte('day', istDay(now - 7 * DAY))),
    all(() => db.from('dentist_app_days').select('dentist_id, seconds').gte('day', istDay(now - 7 * DAY))),
    all(() => db.from('dentist_app_installs').select('dentist_id')),
    all(() => db.from('analytics_events').select('dentist_id').eq('event_type', 'dashboard_login').gte('created_at', iso(now - 7 * DAY))),
    all(() => db.from('analytics_events').select('dentist_id').eq('event_type', 'india_visit').gte('created_at', iso(now - 7 * DAY))),
    ...CONTENT_FEATURES.map(c => all(() => db.from(c.table).select(`${c.col}, created_at`))),
  ])
  const trackingReady = presence.ok && featureDays.ok

  const liveRows = (presence.rows as any[]).filter(p => ids.has(p.dentist_id))
  const live: LiveRow[] = liveRows.slice(0, 25).map(p => {
    const d = byId.get(p.dentist_id)!
    return { id: p.dentist_id, name: d.name, type: d.type, surface: p.surface, page: titleCase(String(p.page || 'home')), lastSeen: p.last_seen_at }
  })
  const liveNow = trackingReady ? liveRows.filter(p => Date.parse(p.last_seen_at) >= now - 5 * 60_000).length : null

  const hours = new Array(24).fill(0)
  for (const r of act.rows) if (r.source !== 'content' && ids.has(r.id)) hours[new Date(r.at + IST_MS).getUTCHours()]++

  const mins = new Map<string, number>()
  for (const r of [...minutesWeb.rows, ...minutesApp.rows] as any[]) if (ids.has(r.dentist_id)) mins.set(r.dentist_id, (mins.get(r.dentist_id) || 0) + (Number(r.seconds) || 0))
  const withMins = [...mins.values()].filter(s => s > 0)
  const minutesPerActive7 = withMins.length ? Math.round(withMins.reduce((a, b) => a + b, 0) / withMins.length / 60) : null

  const clinicEver = new Set((views.rows as any[]).filter(v => ids.has(v.dentist_id)).map(v => v.dentist_id)).size
  const installIds = new Set((installs.rows as any[]).map(i => i.dentist_id))
  const appOpened7 = new Set(act.rows.filter(r => r.source === 'app' && r.at >= now - 7 * DAY && ids.has(r.id)).map(r => r.id)).size

  // Features.
  type Acc = { uses7: number; uses30: number; d30: Set<string>; ever: Set<string>; last: number }
  const acc = (): Acc => ({ uses7: 0, uses30: 0, d30: new Set(), ever: new Set(), last: 0 })
  const add = (a: Acc, id: string, at: number, n = 1) => {
    a.ever.add(id); if (at > a.last) a.last = at
    if (at >= now - 30 * DAY) { a.uses30 += n; a.d30.add(id) }
    if (at >= now - 7 * DAY) a.uses7 += n
  }
  const features: FeatureRow[] = []
  const push = (name: string, where: FeatureRow['where'], how: FeatureRow['how'], a: Acc) => {
    const row = { name, where, how, uses7: a.uses7, uses30: a.uses30, dentists30: a.d30.size, dentistsEver: a.ever.size, last: a.last ? new Date(a.last).toISOString() : null }
    features.push({ ...row, verdict: verdictOf(row) })
  }

  const clinic = new Map<string, Acc>()
  for (const k of Object.keys(CLINIC_LABELS)) clinic.set(k, acc())
  for (const v of views.rows as any[]) {
    if (!ids.has(v.dentist_id)) continue
    const k = String(v.event_type).slice('dashboard_view:'.length) || 'overview'
    if (!clinic.has(k)) clinic.set(k, acc())
    add(clinic.get(k)!, v.dentist_id, Date.parse(v.created_at))
  }
  for (const [k, a] of clinic) push(CLINIC_LABELS[k] || titleCase(k), 'Clinic', 'Page views', a)

  CONTENT_FEATURES.forEach((c, i) => {
    const a = acc()
    for (const r of content[i].rows as any[]) if (ids.has(r[c.col])) add(a, r[c.col], Date.parse(r.created_at))
    push(c.name, 'India', 'Saved posts', a)
  })

  const pages = new Map<string, Acc>()
  for (const r of featureDays.rows as any[]) {
    if (!ids.has(r.dentist_id)) continue
    const [surface, page] = String(r.feature).split(':')
    if (surface === 'clinic') continue // clinic pages are already counted from page views
    const key = `${surface}:${page}`
    if (!pages.has(key)) pages.set(key, acc())
    add(pages.get(key)!, r.dentist_id, Date.parse(r.day + 'T12:00:00+05:30'), Number(r.opens) || 1)
  }
  for (const [key, a] of pages) {
    const [surface, page] = key.split(':')
    push(`${titleCase(page)} (${surface === 'app' ? 'App Screen' : 'Page'})`, surface === 'app' ? 'App' : 'India', 'Page opens', a)
  }

  const order = { Popular: 0, 'Some Use': 1, 'Rarely Used': 2, Stopped: 3, 'Never Used': 4 }
  features.sort((a, b) => order[a.verdict] - order[b.verdict] || b.dentists30 - a.dentists30 || b.uses30 - a.uses30 || b.dentistsEver - a.dentistsEver)

  return {
    asOf: new Date(now).toISOString(), trackingReady, liveNow, live,
    activeToday: activeIn(act.rows, istTodayStart(), now + DAY, ids).size,
    active7: activeIn(act.rows, now - 7 * DAY, now + DAY, ids).size,
    active30: activeIn(act.rows, now - 30 * DAY, now + DAY, ids).size,
    total: ds.length, minutesPerActive7, hours,
    surfaces: {
      clinicEver, clinicLogins7: (logins7.rows as any[]).filter(r => ids.has(r.dentist_id)).length,
      indiaEver: ds.filter(d => d.network_claimed_at).length, indiaVisits7: (india7.rows as any[]).filter(r => ids.has(r.dentist_id)).length,
      appInstalls: ds.filter(d => installIds.has(d.id)).length, appOpened7,
    },
    features,
  }
}

const CONTENT_FEATURES: { name: string; table: string; col: string }[] = [
  { name: 'Follows', table: 'dentist_follows', col: 'follower_id' },
  { name: 'Case Likes', table: 'case_likes', col: 'dentist_id' },
  { name: 'Case Comments', table: 'case_comments', col: 'dentist_id' },
  { name: 'Cases Posted', table: 'cases', col: 'dentist_id' },
  { name: 'Feed Posts', table: 'network_posts', col: 'dentist_id' },
  { name: 'Say Thanks', table: 'dentist_thanks', col: 'from_id' },
  { name: 'Ask dentistIN', table: 'ask_questions', col: 'dentist_id' },
  { name: 'Job Posts', table: 'jobs', col: 'dentist_id' },
  { name: 'Job Applications', table: 'job_applications', col: 'dentist_id' },
  { name: 'Private Messages', table: 'dm_messages', col: 'sender_id' },
  { name: 'Community Posts', table: 'community_posts', col: 'dentist_id' },
  { name: 'Contest Entries', table: 'contest_entries', col: 'dentist_id' },
  { name: 'Opinion Requests', table: 'opinion_requests', col: 'asker_id' },
  { name: 'Consultant Requests', table: 'consultant_requests', col: 'gp_id' },
  { name: 'Recommendations', table: 'recommendations', col: 'dentist_id' },
  { name: 'Tag Colleagues', table: 'dentist_tags', col: 'tagger_id' },
]

// ─── Sponsor Audience ────────────────────────────────────────────────────

export interface Sponsor {
  asOf: string
  minGroup: number
  verified: number; specialists: number; active30: number; profileViews30: number; total: number
  newDentists30: number
  activeByWeek: Bar[]
  specialties: Bar[]
  cities: Bar[]
  types: Bar[]
  topics: { label: string; cases: number; views: number }[]
  brands: Bar[]
  slots: { contestEntries30: number; implantCases: number; implantViews: number; alertable: number; appToday: number }
  whatsappReadPct: number | null
}

/** Groups under MIN_SPONSOR_GROUP are folded into one "Other" row so nobody can be picked out. */
function fold(rows: Bar[], otherLabel: string): Bar[] {
  const big = rows.filter(r => r.n >= MIN_SPONSOR_GROUP)
  const small = rows.filter(r => r.n < MIN_SPONSOR_GROUP).reduce((s, r) => s + r.n, 0)
  return small > 0 ? [...big, { label: otherLabel, n: small }] : big
}

export async function loadSponsor(db: SupabaseClient): Promise<Sponsor> {
  const now = Date.now()
  const ds = await loadDentists(db)
  const ids = new Set(ds.map(d => d.id))
  const [act, views, cases, recs, products, entries, appDays, wa] = await Promise.all([
    loadActivity(db, now - 35 * DAY),
    count(db.from('analytics_events').select('id', { count: 'exact', head: true }).eq('event_type', 'profile_view').gte('created_at', iso(now - 30 * DAY))),
    all(() => db.from('cases').select('specialty, view_count, status').eq('status', 'approved')),
    all(() => db.from('recommendations').select('item_type, item_id, status')),
    all(() => db.from('products').select('id, brand')),
    count(db.from('contest_entries').select('id', { count: 'exact', head: true }).gte('created_at', iso(now - 30 * DAY))),
    all(() => db.from('dentist_app_days').select('dentist_id').eq('day', istDay(now))),
    all(() => db.from('whatsapp_send_log').select('status').gte('created_at', iso(now - 7 * DAY))),
  ])

  const spec = new Map<string, number>()
  for (const d of ds) for (const s of d.specialties || []) spec.set(s, (spec.get(s) || 0) + 1)
  const specialties = fold([...spec.entries()].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n), 'Other Specialties')

  const place = new Map<string, number>()
  for (const d of ds) place.set(d.place, (place.get(d.place) || 0) + 1)
  const cities = fold([...place.entries()].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n), 'Other Places')

  const typeRows: Bar[] = [
    { label: 'Practising (Clinic Owners)', n: ds.filter(d => d.type === 'practising').length },
    { label: 'No Clinic Yet', n: ds.filter(d => d.type === 'no_clinic').length },
    { label: 'Students', n: ds.filter(d => d.type === 'student').length },
  ]
  const types = typeRows.map(r => (r.n > 0 && r.n < MIN_SPONSOR_GROUP ? { ...r, note: `Under ${MIN_SPONSOR_GROUP}`, n: 0 } : r))

  const topicMap = new Map<string, { cases: number; views: number }>()
  for (const c of cases.rows as any[]) {
    const k = titleCase(String(c.specialty || 'general'))
    const t = topicMap.get(k) || { cases: 0, views: 0 }
    t.cases++; t.views += Number(c.view_count) || 0
    topicMap.set(k, t)
  }
  const topics = [...topicMap.entries()].map(([label, v]) => ({ label, ...v })).sort((a, b) => b.views - a.views || b.cases - a.cases)

  const brandOf = new Map((products.rows as any[]).map(p => [String(p.id), String(p.brand || '').trim()]))
  const brandCount = new Map<string, number>()
  for (const r of recs.rows as any[]) {
    if (r.item_type !== 'product' || r.status === 'removed') continue
    const b = brandOf.get(String(r.item_id))
    if (b) brandCount.set(b, (brandCount.get(b) || 0) + 1)
  }
  const brands = [...brandCount.entries()].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n).slice(0, 8)

  const activeByWeek: Bar[] = []
  for (let w = 4; w >= 1; w--) {
    const from = now - w * 7 * DAY
    activeByWeek.push({ label: `Week Of ${new Date(from + IST_MS).toISOString().slice(5, 10).split('-').reverse().join('/')}`, n: activeIn(act.rows, from, from + 7 * DAY, ids).size })
  }

  const implant = topicMap.get('Implants') || { cases: 0, views: 0 }
  const waRows = wa.rows as any[]
  const read = waRows.filter(r => r.status === 'read').length

  return {
    asOf: new Date(now).toISOString(),
    minGroup: MIN_SPONSOR_GROUP,
    total: ds.length,
    verified: ds.filter(d => d.is_verified).length,
    specialists: ds.filter(d => /\bMDS\b/i.test(d.qualifications || '')).length,
    active30: activeIn(act.rows, now - 30 * DAY, now + DAY, ids).size,
    profileViews30: views,
    newDentists30: ds.filter(d => Date.parse(d.created_at) >= now - 30 * DAY).length,
    activeByWeek, specialties, cities, types, topics, brands,
    slots: {
      contestEntries30: entries, implantCases: implant.cases, implantViews: implant.views,
      alertable: ds.filter(d => d.is_verified && !d.event_alerts_off).length,
      appToday: new Set((appDays.rows as any[]).map(r => r.dentist_id)).size,
    },
    whatsappReadPct: waRows.length ? Math.round((read / waRows.length) * 100) : null,
  }
}

// ─── One dentist ─────────────────────────────────────────────────────────

export interface Field { label: string; value: string; done: boolean }
export interface Dentist360 {
  dentist: { id: string; name: string; slug: string | null; type: DentistType; verified: boolean; place: string; qualifications: string | null; specialties: string[]; joined: string; source: string; city: string | null; openToWork: boolean; phone: string | null; whatsapp: string | null; email: string | null }
  score: number
  fields: Field[]
  stats: { lastSeen: string | null; lastSeenWhere: string | null; daysActive30: number; webDays30: number; appDays30: number; minutes7: number | null; profileViews30: number; bookings30: number; taps30: number; invited: number; invitedJoined: number }
  uses: { name: string; n: number }[]
  neverTried: string[]
  timeline: { at: string; what: string; where: string }[]
  heat: { day: string; level: 0 | 1 | 2 | 3 }[]
}

export async function loadDentist360(db: SupabaseClient, id: string): Promise<Dentist360 | null> {
  const { data: d } = await db.from('dentists').select('*').eq('id', id).maybeSingle()
  if (!d) return null
  const now = Date.now()
  const since84 = now - 84 * DAY
  const type = dentistTypeOf(d)

  const [events, publicEv, appts, caseRows, comments, likes, followsOut, followsIn, dms, cposts, centries, install, appDays, webDays, presence, featureDays, treatments, gallery, reg, invited] = await Promise.all([
    Promise.all([
      all(() => db.from('analytics_events').select('event_type, created_at').eq('dentist_id', id).in('event_type', ['dashboard_login', 'india_visit']).gte('created_at', iso(since84))),
      all(() => db.from('analytics_events').select('event_type, created_at').eq('dentist_id', id).like('event_type', 'dashboard_view:%').gte('created_at', iso(since84))),
    ]).then(([a, b]) => ({ rows: [...a.rows, ...b.rows], ok: a.ok && b.ok })),
    all(() => db.from('analytics_events').select('event_type').eq('dentist_id', id).in('event_type', ['profile_view', 'whatsapp_click', 'call_click', 'booking_click']).gte('created_at', iso(now - 30 * DAY))),
    all(() => db.from('appointments').select('created_at').eq('dentist_id', id).gte('created_at', iso(since84))),
    all(() => db.from('cases').select('title, created_at, status').eq('dentist_id', id)),
    all(() => db.from('case_comments').select('created_at').eq('dentist_id', id)),
    all(() => db.from('case_likes').select('created_at').eq('dentist_id', id)),
    all(() => db.from('dentist_follows').select('created_at').eq('follower_id', id)),
    count(db.from('dentist_follows').select('id', { count: 'exact', head: true }).eq('following_id', id)),
    all(() => db.from('dm_messages').select('created_at').eq('sender_id', id)),
    all(() => db.from('community_posts').select('created_at').eq('dentist_id', id)),
    all(() => db.from('contest_entries').select('created_at').eq('dentist_id', id)),
    db.from('dentist_app_installs').select('installed_at, platform').eq('dentist_id', id).maybeSingle(),
    all(() => db.from('dentist_app_days').select('day, seconds, opens, last_at').eq('dentist_id', id).gte('day', istDay(since84))),
    all(() => db.from('dentist_web_days').select('day, surface, seconds, last_at').eq('dentist_id', id).gte('day', istDay(since84))),
    db.from('dentist_presence').select('last_seen_at, surface, page').eq('dentist_id', id).maybeSingle(),
    all(() => db.from('dentist_feature_days').select('feature, opens, day').eq('dentist_id', id).gte('day', istDay(now - 30 * DAY))),
    count(db.from('dentist_treatments').select('id', { count: 'exact', head: true }).eq('dentist_id', id)),
    count(db.from('gallery_photos').select('id', { count: 'exact', head: true }).eq('dentist_id', id)),
    d.email ? db.from('dentist_registrations').select('ref_no, created_at').ilike('email', d.email).maybeSingle() : Promise.resolve({ data: null }),
    d.invite_code ? all(() => db.from('dentists').select('id, network_claimed_at').eq('ref', d.invite_code)) : Promise.resolve({ rows: [], ok: true }),
  ])

  // Fields they entered, by type. Practising uses the same 5 steps the dentist sees (setupSteps.ts).
  // The score itself is the shared one (src/lib/profileScore.ts, 9 Dec 2026).
  const has = (v: unknown) => !!(typeof v === 'string' ? v.trim() : v)
  const photo = d.profile_photo || d.profile_photo_url
  const bioOk = String(d.bio || d.professional_bio || '').trim().length >= 50
  let fields: Field[]
  if (type === 'practising') {
    fields = [
      { label: 'Photo', value: photo ? 'Added' : 'Missing', done: !!photo },
      { label: 'Registration No.', value: d.mci_number || 'Missing', done: has(d.mci_number) },
      { label: 'Google Map Pin', value: d.maps_embed ? 'Added' : 'Missing', done: has(d.maps_embed) },
      { label: 'Consultation Fee', value: Number(d.consultation_fee) > 0 ? `₹${d.consultation_fee}` : 'Missing', done: Number(d.consultation_fee) > 0 },
      { label: 'About (50+ Characters)', value: bioOk ? 'Added' : 'Missing', done: bioOk },
      { label: 'Clinic Hours', value: d.working_hours ? 'Added' : 'Missing', done: !!d.working_hours },
      { label: 'Treatments + Prices', value: treatments ? `${treatments} Listed` : 'None', done: treatments > 0 },
      { label: 'Clinic Photos', value: String(gallery), done: gallery > 0 },
      { label: 'WhatsApp Number', value: d.whatsapp ? 'Added' : 'Missing', done: has(d.whatsapp) },
      { label: 'Specialties', value: (d.specialties || []).length ? `${d.specialties.length} Picked` : 'None', done: (d.specialties || []).length > 0 },
    ]
  } else if (type === 'no_clinic') {
    fields = [
      { label: 'Photo', value: photo ? 'Added' : 'Missing', done: !!photo },
      { label: 'Registration No.', value: d.mci_number || 'Missing', done: has(d.mci_number) },
      { label: 'Degree + Specialty', value: [d.qualifications, d.specialization].filter(Boolean).join(' · ') || 'Missing', done: has(d.qualifications) },
      { label: 'College + Year Passed', value: [d.college, d.graduation_year].filter(Boolean).join(' · ') || 'Missing', done: has(d.college) },
      { label: 'About (50+ Characters)', value: bioOk ? 'Added' : 'Missing', done: bioOk },
      { label: 'Place', value: d.student_place || 'Missing', done: has(d.student_place) },
      { label: 'Open To Work', value: d.open_to_work ? (d.open_to_work_roles || []).join(', ') || 'Yes' : 'No', done: !!d.open_to_work },
    ]
  } else {
    const firstCase = caseRows.rows.length > 0
    fields = [
      { label: 'Photo', value: photo ? 'Added' : 'Missing', done: !!photo },
      { label: 'Course + Year', value: [d.student_course, d.student_branch, d.study_year ? `Year ${d.study_year}` : null].filter(Boolean).join(' · ') || 'Missing', done: has(d.student_course) },
      { label: 'College', value: d.college || 'Missing', done: has(d.college) },
      { label: 'First Case Posted', value: firstCase ? 'Yes' : 'Not Yet', done: firstCase },
      { label: 'About (50+ Characters)', value: bioOk ? 'Added' : 'Missing', done: bioOk },
      { label: 'Graduates In', value: d.graduation_year ? String(d.graduation_year) : 'Missing', done: !!d.graduation_year },
    ]
  }
  const score = profileScore(d, { hasPost: caseRows.rows.length > 0 }).pct
  fields.push({ label: 'India Profile', value: d.network_claimed_at ? `Joined ${fmtDay(d.network_claimed_at)}` : 'Never Signed In', done: !!d.network_claimed_at })

  // Activity by day (84 days).
  const dayMins = new Map<string, number>()
  const dayHits = new Map<string, number>()
  const hit = (day: string, n = 1) => dayHits.set(day, (dayHits.get(day) || 0) + n)
  const ev = events.rows as any[]
  for (const e of ev) hit(istDay(Date.parse(e.created_at)))
  for (const r of appDays.rows as any[]) { dayMins.set(r.day, (dayMins.get(r.day) || 0) + (Number(r.seconds) || 0) / 60); hit(r.day, Number(r.opens) || 1) }
  for (const r of webDays.rows as any[]) { dayMins.set(r.day, (dayMins.get(r.day) || 0) + (Number(r.seconds) || 0) / 60); hit(r.day) }
  const contentRows = [...caseRows.rows, ...comments.rows, ...likes.rows, ...followsOut.rows, ...dms.rows, ...cposts.rows, ...centries.rows] as any[]
  for (const r of contentRows) if (Date.parse(r.created_at) >= since84) hit(istDay(Date.parse(r.created_at)))

  const heat: Dentist360['heat'] = []
  for (let i = 83; i >= 0; i--) {
    const day = istDay(now - i * DAY)
    const m = dayMins.get(day) || 0
    const h = dayHits.get(day) || 0
    const level = (m >= 10 || h >= 8 ? 3 : m >= 3 || h >= 3 ? 2 : m > 0 || h > 0 ? 1 : 0) as 0 | 1 | 2 | 3
    heat.push({ day, level })
  }
  const days30 = heat.slice(-30).filter(h => h.level > 0).length
  const webDays30 = new Set([...ev.filter(e => Date.parse(e.created_at) >= now - 30 * DAY).map(e => istDay(Date.parse(e.created_at))), ...(webDays.rows as any[]).filter(r => r.day >= istDay(now - 30 * DAY)).map(r => r.day)]).size
  const appDays30 = (appDays.rows as any[]).filter(r => r.day >= istDay(now - 30 * DAY)).length
  const week = istDay(now - 7 * DAY)
  const mins7Rows = [...(appDays.rows as any[]), ...(webDays.rows as any[])].filter(r => r.day > week)
  const minutes7 = mins7Rows.length ? Math.round(mins7Rows.reduce((s, r) => s + (Number(r.seconds) || 0), 0) / 60) : null

  // Last seen.
  const p = (presence as any)?.data
  const candidates: [number, string][] = []
  if (p?.last_seen_at) candidates.push([Date.parse(p.last_seen_at), `${titleCase(p.surface)} · ${titleCase(p.page || 'home')}`])
  for (const e of ev) candidates.push([Date.parse(e.created_at), e.event_type === 'india_visit' ? 'India Site' : 'Clinic Dashboard'])
  for (const r of appDays.rows as any[]) if (r.last_at) candidates.push([Date.parse(r.last_at), 'App'])
  for (const r of contentRows) candidates.push([Date.parse(r.created_at), 'India Site'])
  candidates.sort((a, b) => b[0] - a[0])

  // Features they use (30 days).
  const use = new Map<string, number>()
  const bump = (k: string, n = 1) => use.set(k, (use.get(k) || 0) + n)
  for (const e of ev) {
    if (Date.parse(e.created_at) < now - 30 * DAY) continue
    if (String(e.event_type).startsWith('dashboard_view:')) { const k = e.event_type.slice(15) || 'overview'; bump(CLINIC_LABELS[k] || titleCase(k)) }
  }
  for (const r of featureDays.rows as any[]) {
    const [surface, page] = String(r.feature).split(':')
    if (surface !== 'clinic') bump(`${titleCase(page)} (${surface === 'app' ? 'App' : 'India'})`, Number(r.opens) || 1)
  }
  const recent = (rows: any[]) => rows.filter(r => Date.parse(r.created_at) >= now - 30 * DAY).length
  const contentUse: [string, any[]][] = [['Follows', followsOut.rows], ['Case Likes', likes.rows], ['Case Comments', comments.rows], ['Cases Posted', caseRows.rows], ['Private Messages', dms.rows], ['Community Posts', cposts.rows], ['Contest Entries', centries.rows]]
  for (const [k, rows] of contentUse) { const n = recent(rows); if (n) bump(k, n) }
  const uses = [...use.entries()].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n).slice(0, 10)
  const neverTried = contentUse.filter(([, rows]) => rows.length === 0).map(([k]) => k)

  // Timeline (newest first).
  const tl: { t: number; what: string; where: string }[] = []
  tl.push({ t: Date.parse(d.created_at), what: 'Signed Up', where: sourceOf(d, (reg as any)?.data?.ref_no) })
  if (d.network_claimed_at) tl.push({ t: Date.parse(d.network_claimed_at), what: 'Joined India Network', where: 'dentistinindia.in' })
  if (d.verified_at) tl.push({ t: Date.parse(d.verified_at), what: 'Got Verified', where: 'Admin' })
  const inst = (install as any)?.data
  if (inst?.installed_at) tl.push({ t: Date.parse(inst.installed_at), what: 'Installed The App', where: titleCase(inst.platform || 'phone') })
  for (const c of caseRows.rows as any[]) tl.push({ t: Date.parse(c.created_at), what: `Posted A Case: ${String(c.title || '').slice(0, 50)}`, where: 'India Site' })
  const perDay = new Map<string, { clinic: number; india: boolean; t: number }>()
  for (const e of ev) {
    const t = Date.parse(e.created_at); const k = istDay(t)
    const v = perDay.get(k) || { clinic: 0, india: false, t }
    if (e.event_type === 'india_visit') v.india = true; else v.clinic++
    v.t = Math.max(v.t, t); perDay.set(k, v)
  }
  for (const [, v] of perDay) {
    if (v.clinic) tl.push({ t: v.t, what: `Used Clinic Dashboard (${v.clinic} Page${v.clinic === 1 ? '' : 's'})`, where: 'Website' })
    if (v.india) tl.push({ t: v.t - 1, what: 'Opened dentistinindia.in', where: 'Website' })
  }
  const groupBy = (rows: any[], label: (n: number) => string, where: string) => {
    const m = new Map<string, { n: number; t: number }>()
    for (const r of rows) { const t = Date.parse(r.created_at); const k = istDay(t); const v = m.get(k) || { n: 0, t }; v.n++; v.t = Math.max(v.t, t); m.set(k, v) }
    for (const [, v] of m) tl.push({ t: v.t, what: label(v.n), where })
  }
  groupBy(comments.rows as any[], n => `Commented On Cases (${n})`, 'India Site')
  groupBy(likes.rows as any[], n => `Liked Cases (${n})`, 'India Site')
  groupBy(followsOut.rows as any[], n => `Followed ${n} Dentist${n === 1 ? '' : 's'}`, 'India Site')
  groupBy(dms.rows as any[], n => `Sent Messages (${n})`, 'India Site')
  groupBy(appts.rows as any[], n => `${n} Patient Booking${n === 1 ? '' : 's'}`, 'City Site')
  for (const r of appDays.rows as any[]) tl.push({ t: Date.parse(r.last_at || r.day), what: `Used The App${Number(r.seconds) ? ` (${Math.round(Number(r.seconds) / 60)} Min)` : ''}`, where: 'App' })
  tl.sort((a, b) => b.t - a.t)
  const timeline = tl.slice(0, 40).map(x => ({ at: new Date(x.t).toISOString(), what: x.what, where: x.where }))

  const pub = publicEv.rows as any[]
  const inv = (invited as any).rows as any[]

  return {
    dentist: {
      id: d.id, name: d.name, slug: d.slug, type, verified: !!d.is_verified, place: placeOf(d), qualifications: d.qualifications,
      specialties: d.specialties || [], joined: d.created_at, source: sourceOf(d, (reg as any)?.data?.ref_no), city: d.city,
      openToWork: !!d.open_to_work, phone: d.phone, whatsapp: d.whatsapp, email: d.email,
    },
    score, fields,
    stats: {
      lastSeen: candidates[0] ? new Date(candidates[0][0]).toISOString() : null, lastSeenWhere: candidates[0]?.[1] ?? null,
      daysActive30: days30, webDays30, appDays30, minutes7,
      profileViews30: pub.filter(e => e.event_type === 'profile_view').length,
      taps30: pub.filter(e => e.event_type !== 'profile_view').length,
      bookings30: (appts.rows as any[]).filter(a => Date.parse(a.created_at) >= now - 30 * DAY).length,
      invited: inv.length, invitedJoined: inv.filter(r => r.network_claimed_at).length,
    },
    uses, neverTried, timeline, heat,
  }
}

function sourceOf(d: any, regRefNo?: string | null): string {
  const ref = String(d.ref || '')
  if (/^CONTEST/i.test(ref)) return `Contest ${ref}`
  if (ref) return `Invite ${ref}`
  if (d.account_type === 'student' || d.account_type === 'no_clinic' || String(regRefNo || '').startsWith('IN-')) return 'dentistinindia.in /join Or App'
  return 'City Site Form Or Team'
}

function fmtDay(v: string): string {
  return new Date(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
}

// ─── Dentists list extras ────────────────────────────────────────────────

export type SeenWhere = 'clinic' | 'india' | 'app' | 'content'
export interface DentistListExtras {
  /** Last time we saw each dentist anywhere (app, clinic dashboard, India site, a post), ISO. */
  lastActive: Record<string, string>
  /** Where that last sighting was. */
  lastWhere: Record<string, SeenWhere>
  /** Every place each dentist has used in the window (for "Uses"). */
  uses: Record<string, SeenWhere[]>
  /** Dentist ids with the app installed. */
  app: string[]
  /** How far back lastActive looks, in days. */
  windowDays: number
}

/** Per dentist: last time we saw them anywhere (400 days), where, and whether they have the app. */
export async function loadDentistListExtras(db: SupabaseClient): Promise<DentistListExtras> {
  const now = Date.now()
  const windowDays = 400
  const [act, installs] = await Promise.all([
    loadActivity(db, now - windowDays * DAY),
    all(() => db.from('dentist_app_installs').select('dentist_id')),
  ])
  const last: Record<string, { at: number; where: SeenWhere }> = {}
  const uses: Record<string, Set<SeenWhere>> = {}
  for (const r of act.rows) {
    if (!Number.isFinite(r.at)) continue
    if (!last[r.id] || r.at > last[r.id].at) last[r.id] = { at: r.at, where: r.source }
    ;(uses[r.id] ||= new Set()).add(r.source)
  }
  const appIds = (installs.rows as any[]).map(r => r.dentist_id as string)
  for (const id of appIds) (uses[id] ||= new Set()).add('app')
  const lastActive: Record<string, string> = {}
  const lastWhere: Record<string, SeenWhere> = {}
  for (const [k, v] of Object.entries(last)) { lastActive[k] = new Date(v.at).toISOString(); lastWhere[k] = v.where }
  const usesOut: Record<string, SeenWhere[]> = {}
  for (const [k, v] of Object.entries(uses)) usesOut[k] = Array.from(v)
  return { lastActive, lastWhere, uses: usesOut, app: appIds, windowDays }
}

// ─── Pune scoreboard (24 Dec 2026) ───────────────────────────────────────
// "Win Pune" goals at the top of CEO Home: patient reviews (goal 100), Pune
// clinics getting bookings (goal 20) and how many of Diksha's outreach list
// have signed in since she started messaging on 24 Dec 2026.

export interface PuneScoreboard {
  asOf: string
  reviews: { n: number; goal: number }
  clinicsBooked: { n: number; goal: number }
  diksha: { signedIn: number; total: number; since: string; newSignups: number; waiting: { id: string; name: string; clinic: string | null }[] }
}

export async function loadPuneScoreboard(db: SupabaseClient): Promise<PuneScoreboard> {
  const now = Date.now()
  const since = Date.parse(DIKSHA_START_IST + 'T00:00:00Z') - IST_MS
  const [reviews, booked, list, signups] = await Promise.all([
    count(db.from('reviews').select('id, dentists!inner(city)', { count: 'exact', head: true }).eq('status', 'approved').eq('dentists.city', 'pune')),
    all(() => db.from('appointments').select('dentist_id, dentists!inner(city)').eq('dentists.city', 'pune').gte('created_at', iso(now - 30 * DAY))),
    all(() => db.from('dentists').select('id, name, clinic_name, slug').in('slug', DIKSHA_SLUGS as unknown as string[])),
    count(db.from('dentists').select('id', { count: 'exact', head: true }).ilike('ref', 'DIKSHA%')),
  ])
  const ids = new Set((list.rows as any[]).map(d => d.id as string))
  const act = await loadActivity(db, since)
  const seen = new Set<string>()
  for (const r of act.rows) if (ids.has(r.id) && r.at >= since) seen.add(r.id)
  const waiting = (list.rows as any[])
    .filter(d => !seen.has(d.id))
    .map(d => ({ id: d.id as string, name: d.name as string, clinic: (d.clinic_name as string) || null }))
    .sort((a, b) => a.name.localeCompare(b.name))
  return {
    asOf: iso(now),
    reviews: { n: reviews, goal: 100 },
    clinicsBooked: { n: new Set((booked.rows as any[]).map(r => r.dentist_id).filter(Boolean)).size, goal: 20 },
    diksha: { signedIn: seen.size, total: ids.size, since: DIKSHA_START_IST, newSignups: signups, waiting },
  }
}
