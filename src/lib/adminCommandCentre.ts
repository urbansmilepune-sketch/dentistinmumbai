// Admin "Command centre" (approved by Ashish 1 Dec 2026, mockup
// https://claude.ai/artifact/1fJqiqWdaAox9wHqU3W5QA).
//
// One server-side loader for the new admin home: what needs the team now,
// four headline numbers with "vs previous period", the dentist journey on
// dentistinindia.in, retention by claim week, where new dentists came from,
// patients by city, WhatsApp health, money and site health.
//
// Everything is best-effort: a missing table or column (an SQL file not run
// yet) turns that one card into a "not set up yet" state, it never breaks
// the admin page. Reads use the service-role client the admin page already
// built. The patients table is never read here.

import type { SupabaseClient } from '@supabase/supabase-js'
import { isMissingColumnError } from '@/lib/national'
import { readPrefs } from '@/lib/networkAlerts'
import { loadSiteHealth, type SiteHealth } from '@/lib/adminSiteHealth'
import type { FirstCaseAdminRow } from '@/lib/firstCase'

/* eslint-disable @typescript-eslint/no-explicit-any */

const DAY = 86400000

export type Period = 1 | 7 | 30
export function normalizePeriod(v: string | string[] | undefined): Period {
  return v === '1' ? 1 : v === '30' ? 30 : 7
}

export interface NeedItem {
  key: string
  count: number
  label: string
  sub: string
  /** Admin section to open (AdminShell nav id). */
  section: string
  tone: 'red' | 'amber'
}

export interface Kpi {
  key: string
  label: string
  value: string
  /** Signed change vs previous period, already formatted ("+12%", "-3"). */
  delta: string
  trend: 'up' | 'down' | 'flat'
  /** 8 weekly buckets, oldest first. */
  spark: number[]
  foot: string
}

export interface FunnelStep { label: string; n: number; pctOfPrev: number | null }

export interface Cohort { label: string; size: number; cells: (number | null)[] }

export interface SourceRow { label: string; n: number }

export interface CityRow { city: string; views: number; taps: number; bookings: number; prevBookings: number }

export interface CommandCentre {
  period: Period
  generatedAt: string
  needs: NeedItem[]
  kpis: Kpi[]
  funnel: FunnelStep[]
  neverPosted: { id: string; name: string; city: string | null; claimedAt: string }[]
  network: { cases: number; comments: number; likes: number; follows: number; prevCases: number }
  cohorts: Cohort[]
  sources: SourceRow[]
  topReferrers: { name: string; n: number }[]
  cities: CityRow[]
  citiesCapped: boolean
  searchMisses: { q: string; city: string; n: number }[] | null
  whatsapp: {
    sent: number; delivered: number; read: number; failed: number
    topErrors: { error: string; n: number }[]
    alertsOff: number | null
  } | null
  money: {
    planPaise: number; eventRupees: number; refundsDue: number
    lastMonthPlanPaise: number; lastMonthEventRupees: number
    expiringCount: number
    expiring: { name: string; tier: string; expires: string }[]
  }
  health: SiteHealth
  /** Notes about data the page could not read (missing tables etc.). */
  notes: string[]
}

// ── helpers ───────────────────────────────────────────────────────────

/**
 * A Supabase builder is single-use, so each call builds a fresh
 * `.from(table)`: one head request for the count, then parallel pages of
 * 1000 rows (the PostgREST cap), in a stable newest-first order.
 */
function q(db: SupabaseClient, table: string, cols: string, filters: (b: any) => any) {
  return {
    count: () => filters(db.from(table).select(cols, { count: 'exact', head: true })),
    // Paging needs a fixed order, or Postgres may hand back overlapping or
    // missing rows across pages (busy tables like analytics_events). Newest
    // first, so a capped read keeps the current period. A filter's own
    // .order() still comes first; this is only the tie-breaker.
    page: (from: number, to: number) => filters(db.from(table).select(cols)).order('created_at', { ascending: false }).range(from, to),
  }
}

async function readRows(db: SupabaseClient, table: string, cols: string, filters: (b: any) => any, max = 50000) {
  const b = q(db, table, cols, filters)
  const head = await b.count().then((r: any) => r, (e: any) => ({ error: e }))
  if (head.error) return { rows: [] as any[], error: head.error, capped: false }
  const total = Math.min(head.count ?? 0, max)
  const pages: (() => Promise<any>)[] = []
  for (let from = 0; from < total; from += 1000) {
    const f = from
    pages.push(() => b.page(f, Math.min(f + 999, total - 1)))
  }
  const rows: any[] = []
  for (let i = 0; i < pages.length; i += 8) {
    const res = await Promise.all(pages.slice(i, i + 8).map(p => p()))
    for (const r of res) {
      if (r.error) return { rows, error: r.error, capped: false }
      rows.push(...(r.data || []))
    }
  }
  return { rows, error: null, capped: (head.count ?? 0) > max }
}

const ts = (s: string | null | undefined) => (s ? Date.parse(s) : NaN)

function pctDelta(cur: number, prev: number): { delta: string; trend: Kpi['trend'] } {
  if (cur === prev) return { delta: 'same', trend: 'flat' }
  if (prev === 0) return { delta: `+${cur}`, trend: 'up' }
  const p = Math.round(((cur - prev) / prev) * 100)
  return { delta: `${p > 0 ? '+' : ''}${p}%`, trend: p > 0 ? 'up' : p < 0 ? 'down' : 'flat' }
}
function absDelta(cur: number, prev: number): { delta: string; trend: Kpi['trend'] } {
  const d = cur - prev
  return { delta: d === 0 ? 'same' : `${d > 0 ? '+' : ''}${d}`, trend: d > 0 ? 'up' : d < 0 ? 'down' : 'flat' }
}

/** 8 weekly buckets ending now, oldest first. */
function weekly(times: number[], now: number): number[] {
  const out = new Array(8).fill(0)
  for (const t of times) {
    const age = now - t
    if (!(age >= 0)) continue
    const w = Math.floor(age / (7 * DAY))
    if (w < 8) out[7 - w]++
  }
  return out
}
function weeklyDistinct(events: { id: string; t: number }[], now: number): number[] {
  const sets = Array.from({ length: 8 }, () => new Set<string>())
  for (const e of events) {
    const age = now - e.t
    if (!(age >= 0)) continue
    const w = Math.floor(age / (7 * DAY))
    if (w < 8) sets[7 - w].add(e.id)
  }
  return sets.map(s => s.size)
}

const inr = (rupees: number) => '₹' + Math.round(rupees).toLocaleString('en-IN')

function ageLabel(iso: string | null | undefined, now: number): string {
  const t = ts(iso)
  if (!Number.isFinite(t)) return ''
  const h = Math.floor((now - t) / 3600000)
  if (h < 1) return 'under an hour'
  if (h < 48) return `${h} hour${h === 1 ? '' : 's'}`
  return `${Math.floor(h / 24)} days`
}

// ── main loader ───────────────────────────────────────────────────────

export async function loadCommandCentre(
  db: SupabaseClient,
  opts: { period: Period; cityFilter: string | null; firstCases: { waiting: FirstCaseAdminRow[] } },
): Promise<CommandCentre> {
  const now = Date.now()
  const P = opts.period
  const notes: string[] = []
  const curStart = now - P * DAY
  const prevStart = now - 2 * P * DAY
  // Enough history for 8 weekly sparkline buckets and the previous period.
  const since = new Date(Math.min(now - 56 * DAY, prevStart)).toISOString()
  const prevIso = new Date(prevStart).toISOString()
  const dayAgoIso = new Date(now - DAY).toISOString()
  const city = opts.cityFilter

  // Dentists: one slim read of the whole table (city sites + national).
  const dentistsRes = await readRows(db, 'dentists',
    'id, name, city, is_active, tier, tier_expires_at, network_claimed_at, created_at',
    b => b.order('created_at', { ascending: true }))
  if (dentistsRes.error) notes.push('Could not read dentists: ' + (dentistsRes.error.message || 'error'))
  const dentists = dentistsRes.rows as any[]
  const byId = new Map<string, any>(dentists.map(d => [d.id, d]))
  const inCity = (dentistId: string | null | undefined) => !city || byId.get(dentistId || '')?.city === city

  // Referral columns may be missing if invite_codes SQL never ran.
  const refRes = await readRows(db, 'dentists', 'id, ref, invite_code', b => b.not('ref', 'is', null))
  const inviteRes = await readRows(db, 'dentists', 'id, invite_code', b => b.not('invite_code', 'is', null))
  const inviteOwner = new Map<string, string>()
  for (const r of inviteRes.rows) if (r.invite_code) inviteOwner.set(String(r.invite_code).toUpperCase(), r.id)

  const [
    apptsRes, activityEvRes, casesAllRes, commentsRes, likesRes, followsRes,
    regsRes, patientEvRes, paymentsRes, eventsPaidRes, outreachRes,
    sendLogRes, missesRes, prefsRes,
    pendingRegsRes, pendingReviewsRes, pendingCasesRes, openReportsRes, pendingEventsRes, health,
  ] = await Promise.all([
    readRows(db, 'appointments', 'dentist_id, created_at', b => b.gte('created_at', since)),
    readRows(db, 'analytics_events', 'dentist_id, event_type, created_at',
      b => b.in('event_type', ['dashboard_login', 'india_visit']).gte('created_at', since)),
    readRows(db, 'cases', 'dentist_id, created_at, status', b => b.neq('status', 'rejected')),
    readRows(db, 'case_comments', 'dentist_id, created_at', b => b.gte('created_at', since)),
    readRows(db, 'case_likes', 'dentist_id, created_at', b => b.gte('created_at', since)),
    readRows(db, 'dentist_follows', 'follower_id, created_at', b => b.gte('created_at', since)),
    readRows(db, 'dentist_registrations', 'created_at, ref_code, city, email', b => b.gte('created_at', since)),
    readRows(db, 'analytics_events', 'dentist_id, event_type, created_at',
      b => b.in('event_type', ['profile_view', 'whatsapp_click', 'call_click', 'booking_click']).gte('created_at', prevIso), 60000),
    readRows(db, 'payments', 'amount_paise, created_at', b => b.gte('created_at', new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 1)).toISOString())),
    readRows(db, 'events', 'amount_rupees, paid_at, payment_status', b => b.in('payment_status', ['paid', 'refund_due']).not('paid_at', 'is', null)),
    db.from('outreach_contacts').select('id', { count: 'exact', head: true }).gte('registered_at', new Date(now - 30 * DAY).toISOString()),
    readRows(db, 'whatsapp_send_log', 'status, error, created_at, dentist_id', b => b.gte('created_at', new Date(curStart).toISOString())),
    readRows(db, 'search_misses', 'q, city, created_at', b => b.gte('created_at', new Date(curStart).toISOString())),
    readRows(db, 'dentists', 'id, network_alert_prefs', b => b.not('network_alert_prefs', 'is', null)),
    (city
      ? db.from('dentist_registrations').select('created_at').eq('status', 'pending').eq('city', city)
      : db.from('dentist_registrations').select('created_at').eq('status', 'pending')
    ).order('created_at', { ascending: true }).limit(500),
    (city
      ? db.from('reviews').select('created_at, dentists!inner(city)').eq('status', 'pending').eq('dentists.city', city)
      : db.from('reviews').select('created_at').eq('status', 'pending')
    ).order('created_at', { ascending: true }).limit(500),
    db.from('cases').select('created_at').eq('status', 'pending').order('created_at', { ascending: true }).limit(500),
    db.from('case_reports').select('created_at').eq('status', 'open').order('created_at', { ascending: true }).limit(500),
    db.from('events').select('created_at, payment_status').eq('status', 'pending').order('created_at', { ascending: true }).limit(500),
    loadSiteHealth(db),
  ])

  // ── Needs you now ──
  const needs: NeedItem[] = []
  const oldest = (rows: any[] | null | undefined) => (rows && rows.length ? rows[0].created_at : null)
  const pushNeed = (n: Omit<NeedItem, 'sub'> & { oldest?: string | null; sub?: string }) => {
    if (n.count <= 0) return
    needs.push({ ...n, sub: n.sub ?? (n.oldest ? `oldest ${ageLabel(n.oldest, now)}` : '') })
  }
  const pr = (pendingRegsRes as any).data || []
  pushNeed({ key: 'regs', count: pr.length, label: 'Registrations Waiting', section: 'registrations', tone: 'amber', oldest: oldest(pr) })
  const rv = (pendingReviewsRes as any).data || []
  pushNeed({ key: 'reviews', count: rv.length, label: 'Reviews to Approve', section: 'reviews', tone: 'amber', oldest: oldest(rv) })
  const rep = (openReportsRes as any).data || []
  pushNeed({ key: 'reports', count: rep.length, label: 'Reported Cases', section: 'cases', tone: 'red', oldest: oldest(rep) })
  const pc = (pendingCasesRes as any).data || []
  pushNeed({ key: 'cases', count: pc.length, label: 'Cases to Review', section: 'cases', tone: 'amber', oldest: oldest(pc) })
  const noReply = opts.firstCases.waiting.filter(r => r.replies === 0 && now - ts(r.createdAt) > DAY)
  pushNeed({ key: 'first', count: noReply.length, label: 'First Cases with No Reply', section: 'cases', tone: 'amber', sub: 'posted over 24 hours ago' })
  if (!sendLogRes.error) {
    const failed24 = sendLogRes.rows.filter(r => r.status === 'failed' && ts(r.created_at) >= ts(dayAgoIso) && inCity(r.dentist_id))
    pushNeed({ key: 'wa', count: failed24.length, label: 'Booking WhatsApps Failed', section: 'dashboard', tone: 'red', sub: 'last 24 hours · see Booking WhatsApps below' })
  }
  const evPending = ((pendingEventsRes as any).data || []) as any[]
  pushNeed({ key: 'events', count: evPending.length, label: 'Events to Approve', section: 'events', tone: 'amber', oldest: oldest(evPending) })
  const expiring = dentists
    .filter(d => d.is_active && d.tier && d.tier !== 'free' && d.tier_expires_at && inCity(d.id))
    .filter(d => { const t = ts(d.tier_expires_at); return t >= now && t <= now + 7 * DAY })
    .sort((a, b) => ts(a.tier_expires_at) - ts(b.tier_expires_at))
  pushNeed({ key: 'expiring', count: expiring.length, label: 'Paid Plans Expiring', section: 'dentist-health', tone: 'amber', sub: 'in the next 7 days' })

  // ── Activity (weekly active dentists) ──
  const activity: { id: string; t: number }[] = []
  const addAct = (rows: any[], idKey: string) => {
    for (const r of rows) if (r[idKey]) activity.push({ id: r[idKey], t: ts(r.created_at) })
  }
  addAct(activityEvRes.rows, 'dentist_id')
  addAct(casesAllRes.rows.filter(r => ts(r.created_at) >= ts(since)), 'dentist_id')
  addAct(commentsRes.rows, 'dentist_id')
  addAct(likesRes.rows, 'dentist_id')
  addAct(followsRes.rows, 'follower_id')
  const actCity = activity.filter(a => inCity(a.id))
  const activeIn = (from: number, to: number) => new Set(actCity.filter(a => a.t >= from && a.t < to).map(a => a.id))
  const activeCur = activeIn(curStart, now + 1)
  const activePrev = activeIn(prevStart, curStart)

  // ── KPIs ──
  const appts = apptsRes.rows.filter(r => inCity(r.dentist_id))
  const apptTimes = appts.map(r => ts(r.created_at))
  const bookCur = apptTimes.filter(t => t >= curStart).length
  const bookPrev = apptTimes.filter(t => t >= prevStart && t < curStart).length

  const regs = regsRes.rows.filter(r => !city || r.city === city)
  const claims = dentists.filter(d => d.network_claimed_at && (!city || d.city === city))
  // A claimed dentist who also registered in the window counts once (by email
  // we can't match claims; registrations and claims are different journeys).
  const joinTimes = [...regs.map(r => ts(r.created_at)), ...claims.map(d => ts(d.network_claimed_at))]
  const joinCur = joinTimes.filter(t => t >= curStart).length
  const joinPrev = joinTimes.filter(t => t >= prevStart && t < curStart).length

  const monthStart = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)
  const lastMonthStart = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 1)
  const dayOfMonthMs = now - monthStart
  const planCur = paymentsRes.rows.filter(r => ts(r.created_at) >= monthStart).reduce((s, r) => s + (r.amount_paise || 0), 0)
  const planLast = paymentsRes.rows.filter(r => { const t = ts(r.created_at); return t >= lastMonthStart && t < monthStart }).reduce((s, r) => s + (r.amount_paise || 0), 0)
  const planLastToDate = paymentsRes.rows.filter(r => { const t = ts(r.created_at); return t >= lastMonthStart && t < lastMonthStart + dayOfMonthMs }).reduce((s, r) => s + (r.amount_paise || 0), 0)
  const evPaid = eventsPaidRes.rows.filter(r => r.payment_status === 'paid')
  const evCur = evPaid.filter(r => ts(r.paid_at) >= monthStart).reduce((s, r) => s + (r.amount_rupees || 0), 0)
  const evLast = evPaid.filter(r => { const t = ts(r.paid_at); return t >= lastMonthStart && t < monthStart }).reduce((s, r) => s + (r.amount_rupees || 0), 0)
  const evLastToDate = evPaid.filter(r => { const t = ts(r.paid_at); return t >= lastMonthStart && t < lastMonthStart + dayOfMonthMs }).reduce((s, r) => s + (r.amount_rupees || 0), 0)
  const refundsDue = eventsPaidRes.rows.filter(r => r.payment_status === 'refund_due').length
  const revCur = planCur / 100 + evCur
  const revPrevToDate = planLastToDate / 100 + evLastToDate
  const revenueTimes: { t: number; v: number }[] = [
    ...paymentsRes.rows.map(r => ({ t: ts(r.created_at), v: (r.amount_paise || 0) / 100 })),
    ...evPaid.map(r => ({ t: ts(r.paid_at), v: r.amount_rupees || 0 })),
  ]
  const revSpark = new Array(8).fill(0)
  for (const r of revenueTimes) {
    const w = Math.floor((now - r.t) / (7 * DAY))
    if (w >= 0 && w < 8) revSpark[7 - w] += r.v
  }

  const periodWord = P === 1 ? 'yesterday' : `previous ${P} days`
  const kpis: Kpi[] = [
    { key: 'bookings', label: 'Patient Bookings', value: String(bookCur), ...pctDelta(bookCur, bookPrev), spark: weekly(apptTimes, now), foot: `vs ${periodWord} (${bookPrev})` },
    { key: 'active', label: 'Active Dentists', value: String(activeCur.size), ...absDelta(activeCur.size, activePrev.size), spark: weeklyDistinct(actCity, now), foot: 'posted, replied, liked, followed, or opened a dashboard' },
    { key: 'joined', label: 'New Dentists', value: String(joinCur), ...absDelta(joinCur, joinPrev), spark: weekly(joinTimes, now), foot: 'city sign-ups + dentistinindia.in claims' },
    { key: 'revenue', label: 'Revenue this month', value: inr(revCur), ...pctDelta(Math.round(revCur), Math.round(revPrevToDate)), spark: revSpark, foot: `vs same days last month (${inr(revPrevToDate)})` },
  ]
  if (city) kpis[3].foot += ' · all cities'

  // ── Dentist journey (national, all cities unless filtered) ──
  const activeProfiles = dentists.filter(d => d.is_active && (!city || d.city === city))
  const claimedSet = new Set(claims.map(d => d.id))
  const posters = new Set(casesAllRes.rows.map(r => r.dentist_id).filter(Boolean))
  const claimedPosted = [...claimedSet].filter(id => posters.has(id))
  const claimedActive = [...claimedSet].filter(id => activeCur.has(id))
  const referrers = new Map<string, number>()
  for (const r of refRes.rows) {
    const owner = inviteOwner.get(String(r.ref || '').toUpperCase())
    if (owner && owner !== r.id) referrers.set(owner, (referrers.get(owner) || 0) + 1)
  }
  const claimedInviters = [...claimedSet].filter(id => referrers.has(id))
  const steps = [
    { label: 'Dentists with a Live Profile', n: activeProfiles.length },
    { label: 'Claimed Their dentistinindia.in Profile', n: claimedSet.size },
    { label: 'Posted at Least One Case', n: claimedPosted.length },
    { label: `Active in the last ${P === 1 ? 'day' : P + ' days'}`, n: claimedActive.length },
    { label: 'Brought in a Colleague', n: claimedInviters.length },
  ]
  // Step 2 is a share of live profiles; steps 3-5 are shares of claimed
  // dentists (they are not subsets of each other: an active dentist may
  // never have posted).
  const funnel: FunnelStep[] = steps.map((s, i) => {
    const base = i === 0 ? 0 : i === 1 ? steps[0].n : steps[1].n
    return { ...s, pctOfPrev: i === 0 || !base ? null : Math.round((s.n / base) * 100) }
  })
  const neverPosted = claims
    .filter(d => !posters.has(d.id))
    .sort((a, b) => ts(b.network_claimed_at) - ts(a.network_claimed_at))
    .slice(0, 100)
    .map(d => ({ id: d.id, name: d.name || 'Dentist', city: d.city ?? null, claimedAt: d.network_claimed_at }))

  // ── Network this period ──
  const inPeriod = (rows: any[], from: number, to = now + 1) => rows.filter(r => { const t = ts(r.created_at); return t >= from && t < to }).length
  const network = {
    cases: inPeriod(casesAllRes.rows, curStart),
    prevCases: inPeriod(casesAllRes.rows, prevStart, curStart),
    comments: inPeriod(commentsRes.rows, curStart),
    likes: inPeriod(likesRes.rows, curStart),
    follows: inPeriod(followsRes.rows, curStart),
  }

  // ── Retention by claim week (last 6 weeks) ──
  const cohorts: Cohort[] = []
  const actById = new Map<string, number[]>()
  for (const a of activity) {
    const arr = actById.get(a.id) || []
    arr.push(a.t)
    actById.set(a.id, arr)
  }
  for (let w = 5; w >= 0; w--) {
    const from = now - (w + 1) * 7 * DAY
    const to = now - w * 7 * DAY
    const members = claims.filter(d => { const t = ts(d.network_claimed_at); return t >= from && t < to })
    const cells: (number | null)[] = []
    for (let k = 0; k < 4; k++) {
      // Week k after claiming: [claim + 7k, claim + 7(k+1)). Only shown once
      // that week is over for the whole cohort.
      if (to + (k + 1) * 7 * DAY > now + DAY) { cells.push(null); continue }
      if (!members.length) { cells.push(null); continue }
      let kept = 0
      for (const m of members) {
        const c = ts(m.network_claimed_at)
        const acts = actById.get(m.id) || []
        if (acts.some(t => t >= c + k * 7 * DAY && t < c + (k + 1) * 7 * DAY)) kept++
      }
      cells.push(Math.round((kept / members.length) * 100))
    }
    const d = new Date(from + 5.5 * 3600000)
    cohorts.push({ label: `Claimed ${d.getUTCDate()} ${d.toLocaleString('en-IN', { month: 'short', timeZone: 'UTC' })}`, size: members.length, cells })
  }

  // ── Where new dentists came from (last 30 days) ──
  const thirty = now - 30 * DAY
  const srcCount = new Map<string, number>()
  const bump = (k: string, n = 1) => srcCount.set(k, (srcCount.get(k) || 0) + n)
  const fieldCodes = new Map<string, number>()
  for (const r of regs.filter(r => ts(r.created_at) >= thirty)) {
    const code = String(r.ref_code || '').trim().toUpperCase()
    if (!code) bump('Found us (no code)')
    else if (inviteOwner.has(code)) bump('Colleague invite link')
    else { bump('Field visit / ref code'); fieldCodes.set(code, (fieldCodes.get(code) || 0) + 1) }
  }
  const claims30 = claims.filter(d => ts(d.network_claimed_at) >= thirty).length
  if (claims30) bump('Claimed dentistinindia.in profile', claims30)
  const outreach30 = (outreachRes as any).count ?? 0
  if (outreach30) bump('Cold email', outreach30)
  const sources = [...srcCount.entries()].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n)
  const topReferrers = [
    ...[...referrers.entries()].map(([id, n]) => ({ name: byId.get(id)?.name || 'Dentist', n })),
    ...[...fieldCodes.entries()].map(([code, n]) => ({ name: `Code ${code}`, n })),
  ].sort((a, b) => b.n - a.n).slice(0, 5)

  // ── Patients by city (current vs previous period) ──
  const cityAgg = new Map<string, CityRow>()
  const row = (c: string) => {
    let r = cityAgg.get(c)
    if (!r) { r = { city: c, views: 0, taps: 0, bookings: 0, prevBookings: 0 }; cityAgg.set(c, r) }
    return r
  }
  for (const e of patientEvRes.rows) {
    if (ts(e.created_at) < curStart) continue
    const c = byId.get(e.dentist_id)?.city
    if (!c || (city && c !== city)) continue
    if (e.event_type === 'profile_view') row(c).views++
    else if (e.event_type === 'whatsapp_click' || e.event_type === 'call_click') row(c).taps++
  }
  for (const a of appts) {
    const c = byId.get(a.dentist_id)?.city
    if (!c) continue
    const t = ts(a.created_at)
    if (t >= curStart) row(c).bookings++
    else if (t >= prevStart) row(c).prevBookings++
  }
  const cities = [...cityAgg.values()].sort((a, b) => b.bookings - a.bookings || b.views - a.views)

  // ── Zero-result searches ──
  let searchMisses: CommandCentre['searchMisses'] = null
  if (!missesRes.error) {
    const m = new Map<string, { q: string; city: string; n: number }>()
    for (const r of missesRes.rows) {
      if (city && r.city !== city) continue
      const k = `${r.city}|${String(r.q).toLowerCase()}`
      const cur = m.get(k) || { q: String(r.q).toLowerCase(), city: r.city || '', n: 0 }
      cur.n++
      m.set(k, cur)
    }
    searchMisses = [...m.values()].sort((a, b) => b.n - a.n).slice(0, 10)
  } else if (!isMissingColumnError(missesRes.error)) {
    notes.push('Could not read zero-result searches.')
  }

  // ── WhatsApp health (booking messages) ──
  let whatsapp: CommandCentre['whatsapp'] = null
  if (!sendLogRes.error) {
    const rows = sendLogRes.rows.filter(r => inCity(r.dentist_id))
    const errs = new Map<string, number>()
    for (const r of rows) if (r.status === 'failed') {
      const k = String(r.error || 'unknown').slice(0, 80)
      errs.set(k, (errs.get(k) || 0) + 1)
    }
    let alertsOff: number | null = null
    if (!prefsRes.error) {
      alertsOff = prefsRes.rows.filter(r => { const p = readPrefs(r.network_alert_prefs); return !p.whatsapp_summary || !p.whatsapp_digest || !p.whatsapp_week }).length
    }
    whatsapp = {
      sent: rows.length,
      delivered: rows.filter(r => r.status === 'delivered' || r.status === 'read').length,
      read: rows.filter(r => r.status === 'read').length,
      failed: rows.filter(r => r.status === 'failed').length,
      topErrors: [...errs.entries()].map(([error, n]) => ({ error, n })).sort((a, b) => b.n - a.n).slice(0, 3),
      alertsOff,
    }
  }

  return {
    period: P,
    generatedAt: new Date(now).toISOString(),
    needs,
    kpis,
    funnel,
    neverPosted,
    network,
    cohorts,
    sources,
    topReferrers,
    cities,
    citiesCapped: patientEvRes.capped,
    searchMisses,
    whatsapp,
    money: {
      planPaise: planCur, eventRupees: evCur, refundsDue,
      lastMonthPlanPaise: planLast, lastMonthEventRupees: evLast,
      expiringCount: expiring.length,
      expiring: expiring.slice(0, 10).map(d => ({ name: d.name || 'Dentist', tier: d.tier, expires: d.tier_expires_at })),
    },
    health,
    notes,
  }
}

