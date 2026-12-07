// Milestones, part 1: special dates (6 Dec 2026, approved by Ashish).
// Mockup: https://claude.ai/artifact/YW7VyGiYXgKDarS5rZoLzr
//
// Like birthdays on normal social media, but for a dentist's working life:
// - 1 year (2, 3…) on DentistIn: from dentists.created_at, automatic.
// - Clinic anniversary and years in practice: from the dates the dentist adds
//   once on /milestones (dentist_special_dates).
// - Birthday: only if the dentist adds it AND chooses to tell colleagues.
//   Never shown on the profile or to patients.
//
// On the day (and for 6 days after, in case they don't open DentistIn that
// day) the dentist sees "Today Is Special" on home with Share / Not This Year.
// Sharing saves a dentist_milestones row; colleagues who follow them or work
// in the same city see it in "Colleagues Celebrating" with Congratulate.
// Birthdays need no share: colleagues who follow them see "Wish".
//
// Rules (Claude's defaults, Ashish can change): anniversaries are safe for
// patients to see on the profile; birthdays are colleagues only and opt-in;
// one milestone shared per dentist per day.

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, isMissingColumnError } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { shownPhoto } from '@/lib/networkPrivacy'
import { leadingNumber } from '@/lib/proudNumbers'

export type DateKind = 'birthday' | 'clinic_anniversary' | 'practice_anniversary' | 'dentistin_anniversary'
export type MilestoneKind = DateKind | 'career_first' | 'number'

/** How many days after the date the home card still offers to share. */
export const SHARE_WINDOW_DAYS = 6
/** How long a shared milestone stays in "Colleagues Celebrating". */
const CELEBRATE_DAYS = 7

export interface SpecialDates {
  birthday: string | null
  birthdayShow: boolean
  clinicOpenedOn: string | null
  practiceStartedOn: string | null
}

export const EMPTY_DATES: SpecialDates = { birthday: null, birthdayShow: false, clinicOpenedOn: null, practiceStartedOn: null }

export function istDate(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

function dayNo(iso: string): number {
  return Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86400000)
}

/** The date in `year` that matches the month and day of `iso` (29 Feb → 28 Feb in other years). */
function sameDayIn(iso: string, year: number): string {
  const m = Number(iso.slice(5, 7)), d = Number(iso.slice(8, 10))
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
  const day = m === 2 && d === 29 && !leap ? 28 : d
  return `${year}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function isValidDate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const t = Date.parse(`${s}T00:00:00Z`)
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s
}

export interface DueMilestone {
  kind: DateKind
  /** The anniversary date this year, e.g. 2026-12-06. */
  occurredOn: string
  years: number
  /** "Smile Studio turns 5", "5 years in practice"… */
  title: string
  /** Short line for the big number on cards: "5 Years". */
  big: string
  /** Patients may see it (profile) or colleagues only. */
  audience: 'everyone' | 'dentists'
  /** 0 = today, 1 = yesterday… */
  daysAgo: number
}

function yearsLabel(n: number): string { return `${n} Year${n === 1 ? '' : 's'}` }

/**
 * Milestones whose date falls today or in the last SHARE_WINDOW_DAYS days
 * (India time). Only whole years of 1 or more count.
 */
export function dueMilestones(
  d: { created_at: string | null; clinic_name?: string | null },
  dates: SpecialDates,
  today = istDate(),
): DueMilestone[] {
  const out: DueMilestone[] = []
  const tYear = Number(today.slice(0, 4))
  const check = (kind: DateKind, start: string | null, make: (years: number) => Pick<DueMilestone, 'title' | 'big' | 'audience'>) => {
    if (!start) return
    for (const y of [tYear, tYear - 1]) {
      const on = sameDayIn(start, y)
      const ago = dayNo(today) - dayNo(on)
      const years = y - Number(start.slice(0, 4))
      if (ago >= 0 && ago <= SHARE_WINDOW_DAYS && years >= 1) {
        out.push({ kind, occurredOn: on, years, daysAgo: ago, ...make(years) })
        return
      }
    }
  }
  const clinic = (d.clinic_name || '').trim()
  check('clinic_anniversary', dates.clinicOpenedOn, n => ({
    title: clinic ? `${clinic} turns ${n}` : `My clinic turns ${n}`, big: yearsLabel(n), audience: 'everyone',
  }))
  check('practice_anniversary', dates.practiceStartedOn, n => ({
    title: `${n} year${n === 1 ? '' : 's'} in practice`, big: yearsLabel(n), audience: 'everyone',
  }))
  check('dentistin_anniversary', d.created_at ? istDate(new Date(d.created_at)) : null, n => ({
    title: `${n} year${n === 1 ? '' : 's'} on DentistIn`, big: yearsLabel(n), audience: 'everyone',
  }))
  // Birthdays: colleagues wish them; nothing to share, so only today counts.
  if (dates.birthday && dates.birthdayShow && sameDayIn(dates.birthday, tYear) === today) {
    out.push({ kind: 'birthday', occurredOn: today, years: 0, daysAgo: 0, title: 'Birthday', big: 'Happy Birthday', audience: 'dentists' })
  }
  return out
}

export async function loadSpecialDates(dentistId: string, db: SupabaseClient = adminDb()): Promise<SpecialDates | null> {
  const { data, error } = await db.from('dentist_special_dates')
    .select('birthday, birthday_show, clinic_opened_on, practice_started_on').eq('dentist_id', dentistId).maybeSingle()
  if (error) {
    if (!isMissingColumnError(error)) console.error('[milestones] dates', error)
    return null
  }
  if (!data) return EMPTY_DATES
  return {
    birthday: data.birthday, birthdayShow: !!data.birthday_show,
    clinicOpenedOn: data.clinic_opened_on, practiceStartedOn: data.practice_started_on,
  }
}

/** False until the SQL has been run (tables missing). */
export async function milestonesReady(db: SupabaseClient = adminDb()): Promise<boolean> {
  const { error } = await db.from('dentist_milestones').select('id', { head: true, count: 'exact' }).limit(1)
  return !error
}

// ── Home: my milestone today ──────────────────────────────────────────

export interface MyMilestoneCard {
  due: DueMilestone
  /** Set once shared: the row id (for the share card) and congrats so far. */
  sharedId: string | null
  congrats: number
}

export interface MyMilestones {
  /** False until the SQL is run. */
  ready: boolean
  /** No special dates saved yet: show the gentle "Add Your Special Dates" line. */
  noDates: boolean
  cards: MyMilestoneCard[]
}

export async function loadMyMilestones(me: { id: string; created_at: string | null; clinic_name?: string | null }): Promise<MyMilestones> {
  const db = adminDb()
  const dates = await loadSpecialDates(me.id, db)
  if (!dates) return { ready: false, noDates: false, cards: [] }
  const due = dueMilestones(me, dates)
  const noDates = !dates.clinicOpenedOn && !dates.practiceStartedOn && !dates.birthday
  if (!due.length) return { ready: true, noDates, cards: [] }
  const { data: rows } = await db.from('dentist_milestones').select('id, kind, occurred_on, status')
    .eq('dentist_id', me.id).in('occurred_on', Array.from(new Set(due.map(x => x.occurredOn))))
  const cards: MyMilestoneCard[] = []
  for (const m of due) {
    const row = (rows || []).find(r => r.kind === m.kind && r.occurred_on === m.occurredOn)
    if (row?.status === 'skipped') continue
    cards.push({ due: m, sharedId: row?.status === 'shared' ? row.id : null, congrats: 0 })
  }
  const ids = cards.map(c => c.sharedId).filter(Boolean) as string[]
  if (ids.length) {
    const { data: cg } = await db.from('milestone_congrats').select('milestone_id').in('milestone_id', ids)
    for (const c of cards) c.congrats = (cg || []).filter(r => r.milestone_id === c.sharedId).length
  }
  // Birthdays first (they are only today), then the rest.
  cards.sort((a, b) => (a.due.kind === 'birthday' ? -1 : 0) - (b.due.kind === 'birthday' ? -1 : 0))
  return { ready: true, noDates, cards }
}

// ── Home: colleagues celebrating ──────────────────────────────────────

export interface Celebration {
  /** Milestone row id, or null for a birthday nobody has wished yet. */
  milestoneId: string | null
  dentist: { id: string; name: string; slug: string; photo: string | null }
  kind: MilestoneKind
  title: string
  congrats: number
  iCongratulated: boolean
  /** 'self' = Self-Declared, 'verified' = counted by DentistIn (number milestones). */
  proof: string
}

/**
 * Up to `limit` colleagues with a milestone right now: people I follow first,
 * then dentists in my city. Shared in the last 7 days, plus birthdays today
 * of people I follow who chose to tell colleagues.
 */
export async function loadCelebrations(me: { id: string; city: string | null }, limit = 4): Promise<Celebration[]> {
  const db = adminDb()
  const since = new Date(Date.now() - CELEBRATE_DAYS * 86400000).toISOString()
  const [{ data: fol }, { data: blocks }] = await Promise.all([
    db.from('dentist_follows').select('following_id').eq('follower_id', me.id).limit(2000),
    db.from('dentist_blocks').select('blocker_id, blocked_id').or(`blocker_id.eq.${me.id},blocked_id.eq.${me.id}`).limit(500),
  ])
  const following = new Set((fol || []).map(r => r.following_id as string))
  const blocked = new Set((blocks || []).map(b => (b.blocker_id === me.id ? b.blocked_id : b.blocker_id) as string))

  const { data: recent, error } = await db.from('dentist_milestones')
    .select('id, dentist_id, kind, title, proof, created_at')
    .eq('status', 'shared').neq('dentist_id', me.id).gte('created_at', since)
    .order('created_at', { ascending: false }).limit(200)
  if (error) return []

  // Birthdays today of people I follow (opt-in only).
  const today = istDate()
  const followIds = Array.from(following).filter(id => !blocked.has(id)).slice(0, 1000)
  let birthdayIds: string[] = []
  if (followIds.length) {
    const { data: bd } = await db.from('dentist_special_dates').select('dentist_id, birthday')
      .in('dentist_id', followIds).eq('birthday_show', true).not('birthday', 'is', null)
    birthdayIds = (bd || []).filter(r => r.birthday && sameDayIn(r.birthday, Number(today.slice(0, 4))) === today).map(r => r.dentist_id)
  }

  const ids = Array.from(new Set([...(recent || []).map(r => r.dentist_id as string), ...birthdayIds])).filter(id => !blocked.has(id))
  if (!ids.length) return []
  const { data: people } = await db.from('dentists').select('id, name, slug, city, profile_photo, network_privacy, is_active').in('id', ids)
  const pMap = new Map((people || []).filter(p => p.is_active !== false).map(p => [p.id as string, p]))
  const near = (id: string) => following.has(id) || (!!me.city && pMap.get(id)?.city === me.city)

  type Pick = { milestoneId: string | null; dentistId: string; kind: MilestoneKind; title: string; proof: string; rank: number }
  const picks: Pick[] = []
  const seen = new Set<string>()
  for (const id of birthdayIds) {
    if (!pMap.has(id) || seen.has(id)) continue
    seen.add(id)
    picks.push({ milestoneId: null, dentistId: id, kind: 'birthday', title: 'Birthday', proof: 'auto', rank: 0 })
  }
  for (const r of recent || []) {
    const id = r.dentist_id as string
    if (!pMap.has(id) || seen.has(id) || !near(id) || r.kind === 'birthday') continue
    seen.add(id)
    picks.push({ milestoneId: r.id, dentistId: id, kind: r.kind, title: r.title, proof: r.proof, rank: following.has(id) ? 1 : 2 })
  }
  picks.sort((a, b) => a.rank - b.rank)
  const top = picks.slice(0, limit)

  // A birthday someone already wished has a row: use it so counts add up.
  const bdTop = top.filter(p => p.kind === 'birthday')
  if (bdTop.length) {
    const { data: rows } = await db.from('dentist_milestones').select('id, dentist_id')
      .eq('kind', 'birthday').eq('occurred_on', today).in('dentist_id', bdTop.map(p => p.dentistId))
    for (const p of bdTop) p.milestoneId = (rows || []).find(r => r.dentist_id === p.dentistId)?.id ?? null
  }
  const mIds = top.map(p => p.milestoneId).filter(Boolean) as string[]
  const { data: cg } = mIds.length
    ? await db.from('milestone_congrats').select('milestone_id, dentist_id').in('milestone_id', mIds)
    : { data: [] as Array<{ milestone_id: string; dentist_id: string }> }

  return top.map(p => {
    const person = pMap.get(p.dentistId)!
    const mine = (cg || []).filter(r => r.milestone_id === p.milestoneId)
    return {
      milestoneId: p.milestoneId,
      dentist: { id: p.dentistId, name: drName(person.name), slug: person.slug, photo: shownPhoto(person) },
      kind: p.kind, title: p.title, proof: p.proof,
      congrats: mine.length,
      iCongratulated: mine.some(r => r.dentist_id === me.id),
    }
  })
}

// ── Profile: milestones strip ─────────────────────────────────────────

export interface ProfileMilestone {
  id: string | null
  kind: MilestoneKind
  big: string
  label: string
  sub: string
  /** Self-Declared / Verified mark for number milestones. */
  mark: string | null
}

/**
 * The strip on /professional/<slug>: clinic age and years in practice (from
 * the dates, always current), then shared milestones. Birthdays never show.
 * `forDentists` adds milestones marked dentists-only (number boasts, part 3).
 */
export async function loadProfileMilestones(d: { id: string; clinic_name?: string | null }, forDentists: boolean): Promise<ProfileMilestone[]> {
  const db = adminDb()
  const dates = await loadSpecialDates(d.id, db)
  if (!dates) return []
  const out: ProfileMilestone[] = []
  const today = istDate()
  const fullYears = (start: string) => {
    const y = Number(today.slice(0, 4)) - Number(start.slice(0, 4))
    return sameDayIn(start, Number(today.slice(0, 4))) > today ? y - 1 : y
  }
  if (dates.practiceStartedOn) {
    const n = fullYears(dates.practiceStartedOn)
    if (n >= 1) out.push({ id: null, kind: 'practice_anniversary', big: `${n}`, label: `Year${n === 1 ? '' : 's'} In Practice`, sub: `Since ${dates.practiceStartedOn.slice(0, 4)}`, mark: null })
  }
  if (dates.clinicOpenedOn) {
    const n = fullYears(dates.clinicOpenedOn)
    const clinic = (d.clinic_name || '').trim()
    if (n >= 1) out.push({ id: null, kind: 'clinic_anniversary', big: `${n} Yr${n === 1 ? '' : 's'}`, label: clinic || 'Clinic', sub: `Opened ${dates.clinicOpenedOn.slice(0, 4)}`, mark: null })
  }
  let q = db.from('dentist_milestones').select('id, kind, title, years, occurred_on, audience, proof')
    .eq('dentist_id', d.id).eq('status', 'shared').neq('kind', 'birthday')
    .not('kind', 'in', '(clinic_anniversary,practice_anniversary)')
    .order('occurred_on', { ascending: false }).limit(12)
  if (!forDentists) q = q.eq('audience', 'everyone')
  const { data } = await q
  for (const r of data || []) {
    const num = r.kind === 'number' ? leadingNumber(r.title) : null
    out.push({
      id: r.id, kind: r.kind,
      big: num ?? (r.years ? `${r.years} Yr${r.years === 1 ? '' : 's'}` : r.occurred_on.slice(0, 4)),
      label: num ? r.title.slice(num.length).trim().replace(/^./, (c: string) => c.toUpperCase()) : r.title,
      sub: new Date(`${r.occurred_on}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
      mark: r.kind === 'number' ? (r.proof === 'verified' ? 'Verified' : 'Self-Declared') : null,
    })
  }
  return out
}

/** One milestone for its share card and page. */
export async function loadMilestone(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { data: m } = await adminDb().from('dentist_milestones')
    .select('id, dentist_id, kind, title, years, occurred_on, audience, status, note, proof').eq('id', id).maybeSingle()
  if (!m || m.status !== 'shared') return null
  const { data: d } = await adminDb().from('dentists').select('*').eq('id', m.dentist_id).maybeSingle()
  if (!d || d.is_active === false) return null
  return { m, d }
}

/** Both home cards in one call: my milestone today and colleagues celebrating. */
export async function loadHomeMilestones(me: { id: string; city: string | null }): Promise<{ mine: MyMilestones; celebrating: Celebration[] }> {
  const { data: d } = await adminDb().from('dentists').select('created_at, clinic_name').eq('id', me.id).maybeSingle()
  const mine = await loadMyMilestones({ id: me.id, created_at: d?.created_at ?? null, clinic_name: d?.clinic_name ?? null })
  const celebrating = mine.ready ? await loadCelebrations(me) : []
  return { mine, celebrating }
}

/**
 * Part 3 (6 Dec 2026): approved cases this dentist posted on DentistIn in a
 * specialty, all time or since the start of this year / month (India time).
 * This is what a Verified number counts.
 */
export async function countVerifiedCases(dentistId: string, specialty: string, period: 'all' | 'year' | 'month' | 'day'): Promise<number> {
  if (period === 'day') return 0
  const today = istDate()
  let q = adminDb().from('cases').select('id', { count: 'exact', head: true })
    .eq('dentist_id', dentistId).eq('status', 'approved').eq('specialty', specialty)
  if (period === 'year') q = q.gte('created_at', new Date(`${today.slice(0, 4)}-01-01T00:00:00+05:30`).toISOString())
  if (period === 'month') q = q.gte('created_at', new Date(`${today.slice(0, 7)}-01T00:00:00+05:30`).toISOString())
  const { count } = await q
  return count ?? 0
}
