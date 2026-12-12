/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows */
// DentistIn Contests (rules draft + mockup agreed with Ashish, 5 Dec 2026).
// One goal: more registered and verified dentists. Success = new verified
// dentists who joined with a CONTEST- ref code.
//
//   - Types: Case of the Month (enter one of your own approved cases posted
//     this month) and Dental Photo of the Month (upload a photo). More types
//     are rows in contest_types later; every type shares these rules.
//   - No judges. Most likes from verified dentists (dentists.verified_at)
//     in the month wins; a tie goes to the entry that got there first.
//     Top 3 are recognised.
//   - To enter: the verification badge + at least 100 VERIFIED followers (students,
//     practising and non-practising dentists all count). No upper limit.
//   - To like: the verification badge, follower or not. One like per
//     dentist per entry, none on your own. Unverified dentists can't like.
//   - Ask for likes (Ashish, 5 Dec 2026): sharing on the dentist's own
//     WhatsApp (a wa.me link, no template, no MSG91 cost) is NOT limited or
//     counted, since it's their own number. Asks sent inside DentistIn (an
//     alert to a colleague) are limited to 5 per entry per month.
//   - Award titles: Popular Winner = most verified likes (automatic).
//     Clinical Excellence = picked by DentistIn in Admin > Contests, per
//     track, with a short public reason (Ashish, 5 Dec 2026).
//   - Tracks: national, city, Endo, Prostho, Ortho, Implant, female, male,
//     student. A track is awarded only once it has MIN_TRACK_ENTRIES.
//   - Others see only name, city, entry and like count. Who liked, follower
//     lists and contact details stay private.
//
//   - Students (12 Dec 2026, student plan): a student enters and likes once
//     their college ID is approved (dentists.student_verified_at). Their
//     Race is to 25 verified followers, not 100. The "My College" track
//     ranks the student entries of one college, and once 5 students of a
//     college compete, its top man and top woman by likes are that month's
//     Mr Dentist and Miss Dentist of the college. Likes from verified
//     students count like any verified like (contests-students SQL).
//
// Off until CONTESTS_ENABLED=true (Ashish must approve before it is turned
// on). Needs contests/1-run-in-supabase.sql.

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, cityNameOf } from '@/lib/national'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { casePath } from '@/lib/caseSlug'
import { drName } from '@/lib/dentistName'
import { addAlert } from '@/lib/networkAlerts'
import { shownPhoto } from '@/lib/networkPrivacy'

export function contestsEnabled(): boolean {
  return process.env.CONTESTS_ENABLED === 'true'
}

/** Weekly challenge (9 Dec 2026): on with WEEKLY_CHALLENGE_ENABLED=true, after weekly-challenge/1-run-in-supabase.sql. */
export function weeklyEnabled(): boolean {
  return contestsEnabled() && process.env.WEEKLY_CHALLENGE_ENABLED === 'true'
}

export const MIN_FOLLOWERS = 100
/** Students race to 25 verified followers instead of 100 (12 Dec 2026). */
export const MIN_FOLLOWERS_STUDENT = 25
export const minFollowersFor = (student: boolean): number => student ? MIN_FOLLOWERS_STUDENT : MIN_FOLLOWERS
export const MAX_ASKS = 5
export const MAX_ENTRIES_PER_CONTEST = 5
export const MIN_TRACK_ENTRIES = 5
/** Entries close on this day of the month (India time); likes count to month end. */
export const ENTRIES_CLOSE_DAY = 25
export const CAPTION_MAX = 200
/** Winners go live at a fixed time each month: the 2nd, 8 PM India time. */
export const ANNOUNCE_DAY = 2
export const ANNOUNCE_HOUR_IST = 20
/** The week's #1 wins Week's Best once the week has this many entries. */
export const MIN_WEEK_ENTRIES = 3
/** Weeks end on Sunday at this hour, India time. */
export const WEEK_END_HOUR_IST = 20

export type TrackKey = 'national' | 'city' | 'endo' | 'prostho' | 'ortho' | 'implant' | 'female' | 'male' | 'student' | 'college'
export const TRACK_LABELS: Record<TrackKey, string> = {
  national: 'All India', city: 'City', endo: 'Endo', prostho: 'Prostho', ortho: 'Ortho',
  implant: 'Implant', female: 'Female', male: 'Male', student: 'Students', college: 'My College',
}
const DEPARTMENT_OF: Record<string, 'endo' | 'prostho' | 'ortho' | 'implant'> = {
  endodontics: 'endo', prosthodontics: 'prostho', 'full-mouth': 'prostho', orthodontics: 'ortho', implants: 'implant',
}
export const GENDERS = [
  { slug: 'female', label: 'Female' },
  { slug: 'male', label: 'Male' },
  { slug: 'other', label: 'Other' },
  { slug: 'prefer not to say', label: 'Prefer not to say' },
] as const

export interface ContestType {
  slug: string; name: string; submission: 'case' | 'photo'; tracks: TrackKey[]; reward_text: string | null
}
export interface Contest {
  id: string; type_slug: string; month: string
  opens_at: string; entries_close_at: string; likes_close_at: string; status: string
}

function isMissingTable(err: { code?: string; message?: string } | null | undefined): boolean {
  return !!err && (err.code === '42P01' || err.code === 'PGRST205' || /does not exist|schema cache/i.test(err.message || ''))
}

// ── Month maths (India time, UTC+5:30, no daylight saving) ────────────────
const IST_MS = 330 * 60 * 1000
function istParts(now = Date.now()) {
  const d = new Date(now + IST_MS)
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() }
}
function istMidnight(y: number, m: number, day: number): Date {
  return new Date(Date.UTC(y, m, day) - IST_MS)
}
export function monthWindow(now = Date.now()) {
  const { y, m } = istParts(now)
  const opens = istMidnight(y, m, 1)
  const nextMonth = istMidnight(y, m + 1, 1)
  return {
    month: `${y}-${String(m + 1).padStart(2, '0')}-01`,
    opens_at: opens.toISOString(),
    entries_close_at: new Date(istMidnight(y, m, ENTRIES_CLOSE_DAY + 1).getTime() - 1000).toISOString(),
    likes_close_at: new Date(nextMonth.getTime() - 1000).toISOString(),
  }
}
/** Entries for this contest are still open. */
export function entriesOpen(c: { entries_close_at: string } | null): boolean {
  return !!c && Date.now() <= new Date(c.entries_close_at).getTime()
}

/** Can a dentist enter now? After the 25th, with the weekly challenge on, yes, for the week only. */
export function entryOpenness(c: { entries_close_at: string; likes_close_at: string } | null): { open: boolean; weekOnly: boolean } {
  if (entriesOpen(c)) return { open: true, weekOnly: false }
  const late = !!c && weeklyEnabled() && Date.now() <= new Date(c.likes_close_at).getTime()
  return { open: late, weekOnly: late }
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}
/** When the winners of a contest month ("2027-01-01") are announced. */
export function announceAt(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(istMidnight(y, m, ANNOUNCE_DAY).getTime() + ANNOUNCE_HOUR_IST * 3_600_000).toISOString()
}

export interface Countdown {
  /** likes = this month's likes are open; winners = last month's results are due; week = this week's challenge ends. */
  kind: 'likes' | 'winners' | 'week'
  label: string
  at: string
}

/**
 * The one countdown to show. From month end until the announcement on the
 * 2nd it counts down to last month's winners; otherwise to this month's
 * likes closing.
 */
export function contestCountdown(likesCloseAt: string, now = Date.now()): Countdown {
  const { y, m } = istParts(now)
  const last = `${m === 0 ? y - 1 : y}-${String(m === 0 ? 12 : m).padStart(2, '0')}-01`
  const lastAt = announceAt(last)
  if (now < new Date(lastAt).getTime()) return { kind: 'winners', label: `${monthLabel(last)} winners announced in`, at: lastAt }
  return { kind: 'likes', label: 'Likes close in', at: likesCloseAt }
}

// ── Week maths (Weekly challenge, 9 Dec 2026) ────────────────────────────
// A week runs from Sunday 8 PM to the next Sunday 8 PM, India time, so the
// weeks follow each other with no gap. Shown as Monday to Sunday.
export interface WeekWindow { start: string; end: string; label: string }
const DAY_MS = 86_400_000
export function weekWindow(now = Date.now()): WeekWindow {
  const d = new Date(now + IST_MS)
  const sunday = istMidnight(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - d.getUTCDay()).getTime() + WEEK_END_HOUR_IST * 3_600_000
  const end = now < sunday ? sunday : sunday + 7 * DAY_MS
  const start = end - 7 * DAY_MS
  return { start: new Date(start).toISOString(), end: new Date(end).toISOString(), label: weekLabel(start + 4 * 3_600_000, end) }
}
function weekLabel(monday: number, sunday: number): string {
  const f = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', ...o })
  const sameMonth = f(monday, { month: 'short' }) === f(sunday, { month: 'short' })
  return sameMonth ? `${f(monday, { day: 'numeric' })}–${f(sunday, { day: 'numeric', month: 'short' })}` : `${f(monday, { day: 'numeric', month: 'short' })} – ${f(sunday, { day: 'numeric', month: 'short' })}`
}
/** "Case of the Month" -> "Case of the Week". */
export function weekName(typeName: string): string {
  return typeName.replace(/of the Month/i, 'of the Week')
}

function daysLeft(until: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(until).getTime() - now) / 86_400_000))
}

// ── Short-lived shared answers (9 Dec 2026) ───────────────────────────────
// Contest pages are read far more often than they change, and the busiest
// moment (the 8 PM results announcement) sends everyone at once. Each server
// instance keeps these read-only answers for up to 60 seconds and shares one
// database call between requests that arrive together. Failed or empty
// answers are not kept, so a hiccup never sticks.
const MEMO_TTL_MS = 60_000
const memoStore = new Map<string, { at: number; value: Promise<unknown> }>()
function memo<T>(key: string, make: () => Promise<T>, keep: (v: T) => boolean = () => true): Promise<T> {
  const hit = memoStore.get(key)
  if (hit && Date.now() - hit.at < MEMO_TTL_MS) return hit.value as Promise<T>
  const value = make()
  const slot = { at: Date.now(), value: value as Promise<unknown> }
  memoStore.set(key, slot)
  const drop = () => { if (memoStore.get(key) === slot) memoStore.delete(key) }
  value.then(v => { if (!keep(v)) drop() }, drop)
  if (memoStore.size > 500) memoStore.delete(memoStore.keys().next().value as string)
  return value
}
function forgetMemo(prefix: string): void {
  for (const k of [...memoStore.keys()]) if (k.startsWith(prefix)) memoStore.delete(k)
}

// ── Types and the current month's contest ─────────────────────────────────
export function contestTypes(db: SupabaseClient = adminDb()): Promise<{ ready: boolean; types: ContestType[] }> {
  return memo('types', () => readContestTypes(db), v => v.ready)
}

async function readContestTypes(db: SupabaseClient): Promise<{ ready: boolean; types: ContestType[] }> {
  const { data, error } = await db.from('contest_types').select('slug, name, submission, tracks, reward_text').eq('active', true).order('sort')
  if (error) {
    if (!isMissingTable(error)) console.error('[contests] types', error.message)
    return { ready: false, types: [] }
  }
  return { ready: true, types: (data || []) as ContestType[] }
}

/** This month's contest of a type, made the first time anyone asks for it. */
export function currentContest(typeSlug: string, db: SupabaseClient = adminDb()): Promise<Contest | null> {
  const w = monthWindow()
  return memo(`contest:${typeSlug}:${w.month}`, () => findOrMakeContest(typeSlug, w, db), v => !!v)
}

async function findOrMakeContest(typeSlug: string, w: ReturnType<typeof monthWindow>, db: SupabaseClient): Promise<Contest | null> {
  const sel = 'id, type_slug, month, opens_at, entries_close_at, likes_close_at, status'
  const found = await db.from('contests').select(sel).eq('type_slug', typeSlug).eq('month', w.month).maybeSingle()
  if (found.data) return found.data as Contest
  const made = await db.from('contests').upsert({ type_slug: typeSlug, ...w }, { onConflict: 'type_slug,month', ignoreDuplicates: true }).select(sel).maybeSingle()
  if (made.data) return made.data as Contest
  const again = await db.from('contests').select(sel).eq('type_slug', typeSlug).eq('month', w.month).maybeSingle()
  return (again.data as Contest) || null
}

// ── Who may enter / like ──────────────────────────────────────────────────
export interface Eligibility {
  verified: boolean; followers: number; canEnter: boolean; canLike: boolean
  /** Race to 100: entries count for prizes only once the dentist has MIN_FOLLOWERS followers at month end. */
  prizeReady: boolean
  /** Plain sentence about the follower race, or null once at 100. */
  race: string | null
  gender: string | null; city: string | null; student: boolean
  /** Followers needed for a prize: 100, or 25 for students. */
  minFollowers: number
  /** The student's college (student-verification SQL), for the My College track. */
  collegeId: string | null
  /** Plain sentence for the first thing still missing, or null. */
  missing: string | null
}

/** Student fields from student-verification SQL; nulls until it runs. */
async function studentFields(dentistId: string, db: SupabaseClient): Promise<{ verifiedAt: string | null; collegeId: string | null }> {
  const { data, error } = await db.from('dentists').select('student_verified_at, college_id').eq('id', dentistId).maybeSingle()
  if (error || !data) return { verifiedAt: null, collegeId: null }
  return { verifiedAt: (data as any).student_verified_at ?? null, collegeId: (data as any).college_id ?? null }
}

export async function eligibilityOf(dentistId: string, db: SupabaseClient = adminDb()): Promise<Eligibility> {
  const [me, fol, stu] = await Promise.all([
    db.from('dentists').select('verified_at, gender, city, account_type').eq('id', dentistId).maybeSingle(),
    verifiedFollowerCounts([dentistId], db),
    studentFields(dentistId, db),
  ])
  const row = me.data as any
  const student = row?.account_type === 'student'
  // Students have no council registration: an approved college ID counts.
  const verified = !!row?.verified_at || (student && !!stu.verifiedAt)
  const minFollowers = minFollowersFor(student)
  // Only followers with the verification badge count (Ashish, 9 Dec 2026):
  // fake sign-ups can follow, so they must not push anyone to 100.
  const followers = fol.get(dentistId) ?? 0
  // Race to 100 (Ashish, 5 Dec 2026: "build up and contest goes hand in
  // hand"): any verified dentist enters now and collects likes; the entry
  // counts for prizes once they have 100 followers by the time likes close.
  const missing = verified ? null : student
    ? 'Verify your college ID first: open Get Verified (dentistinindia.in/verify) and upload your college ID card.'
    : 'Get your verification badge first: open Get Verified (dentistinindia.in/verify) and send your dental council registration.'
  const prizeReady = followers >= minFollowers
  const race = prizeReady ? null
    : `Race to ${minFollowers}: you have ${followers} verified followers. Reach ${minFollowers} before the month ends and your entry can win a prize. Ask verified ${student ? 'classmates and seniors' : 'colleagues'} to follow you.`
  return {
    verified, followers, canEnter: verified, canLike: verified, prizeReady, race,
    gender: row?.gender ?? null, city: row?.city ?? null, student, minFollowers, collegeId: student ? stu.collegeId : null, missing,
  }
}

// ── Leaderboard ───────────────────────────────────────────────────────────
export interface BoardRow {
  rank: number; entryId: string; title: string; name: string; cityName: string | null
  likes: number; gap: number | null; mine: boolean
  /** Owner has 100 followers, so this entry can win a prize. */
  qualified: boolean; photo: string | null; caseId: string | null; liked: boolean; href: string
  /** Followers this entrant needs for a prize (100, or 25 for a student). */
  need: number
}
export interface Board {
  ready: boolean
  types: Array<{ slug: string; name: string }>
  type: ContestType | null
  contest: (Contest & { label: string; daysLeft: number; entriesOpen: boolean; likesOpen: boolean; announceAt: string }) | null
  countdown: Countdown | null
  tracks: Array<{ key: TrackKey; label: string }>
  track: TrackKey
  cityName: string | null
  rows: BoardRow[]
  total: number
  awarded: boolean
  me: { entryId: string; rank: number; likes: number; behind: number | null; asksLeft: number; followers: number; prizeReady: boolean } | null
  /** Top entry that can win a prize in this track (owner at 100 followers). */
  prizeLeaderId: string | null
  /** Clinical Excellence pick for this track, once DentistIn has made it. */
  excellence: { entryId: string; title: string; name: string; reason: string | null } | null
  /** Weekly challenge is switched on (shows the This Week / This Month tabs). */
  weeklyOn: boolean
  /** My College track: the college's name, and its Mr / Miss Dentist once 5 students compete. */
  college: { name: string; minEntries: number; mr: CollegeTitle | null; miss: CollegeTitle | null } | null
  /** Set on the week view: this week's dates, how many entries it needs, last week's winner. */
  week: { label: string; name: string; start: string; end: string; minEntries: number; lastWinner: WeekWinner | null } | null
}

export interface CollegeTitle { entryId: string; name: string; title: string; likes: number }

interface EntryRow {
  id: string; dentist_id: string; case_id: string | null; photo_url: string | null; caption: string | null
  department: string | null; city: string | null; gender: string | null; student: boolean; created_at: string
  college_id?: string | null
}

// contest_entries.college_id comes with contests-students SQL. Until then
// reads leave it out. Checked at most every 5 minutes per server instance.
let collegeCol: { at: number; has: boolean } | null = null
async function hasCollegeCol(db: SupabaseClient): Promise<boolean> {
  if (collegeCol && (collegeCol.has || Date.now() - collegeCol.at < 300_000)) return collegeCol.has
  const { error } = await db.from('contest_entries').select('college_id').limit(1)
  collegeCol = { at: Date.now(), has: !error }
  return collegeCol.has
}
async function entryCols(db: SupabaseClient): Promise<string> {
  return `id, dentist_id, case_id, photo_url, caption, department, city, gender, student, created_at${(await hasCollegeCol(db)) ? ', college_id' : ''}`
}

function inTrack(e: EntryRow, track: TrackKey, city: string | null, college: string | null = null): boolean {
  switch (track) {
    case 'national': return true
    case 'city': return !!city && e.city === city
    case 'female': return e.gender === 'female'
    case 'male': return e.gender === 'male'
    case 'student': return e.student
    case 'college': return e.student && !!college && e.college_id === college
    default: return e.department === track
  }
}

// PostgREST returns at most 1,000 rows per request, so lists that can grow
// past that are read in pages (reliability review, 6 Dec 2026).
const PAGE = 1000
async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    if (error) { console.error('[contests] page read', error); break }
    out.push(...(data || []))
    if (!data || data.length < PAGE) break
  }
  return out
}

/** Verified-follower counts of the contest's entrants: one grouped SQL call, else paged rows. */
async function entrantFollowers(contestId: string, owners: string[], db: SupabaseClient): Promise<Map<string, number>> {
  if (!owners.length) return new Map()
  // contest_follower_counts counts verified followers only once
  // security-check-dec5/3-run-in-supabase.sql has run (it adds `verified_only`).
  const rpc = await readAll<{ dentist_id: string; followers: number; verified_only?: boolean }>((a, b) =>
    db.rpc('contest_follower_counts', { p_contest: contestId }).range(a, b))
  if (rpc.length && rpc[0].verified_only === true) {
    const fol = new Map<string, number>()
    for (const r of rpc) fol.set(r.dentist_id, Number(r.followers) || 0)
    return fol
  }
  return verifiedFollowerCounts(owners, db)
}

/** How many followers with the verification badge each dentist has. */
async function verifiedFollowerCounts(owners: string[], db: SupabaseClient): Promise<Map<string, number>> {
  const fol = new Map<string, number>()
  for (let i = 0; i < owners.length; i += 200) {
    const ids = owners.slice(i, i + 200)
    const rows = await readAll<{ follower_id: string; following_id: string }>((a, b) =>
      db.from('dentist_follows').select('follower_id, following_id').in('following_id', ids).order('following_id').order('follower_id').range(a, b))
    const followerIds = [...new Set(rows.map(r => r.follower_id))]
    const verified = new Set<string>()
    for (let j = 0; j < followerIds.length; j += 200) {
      const part = followerIds.slice(j, j + 200)
      // Verified students (approved college ID) count too, once that SQL has run.
      const both = await db.from('dentists').select('id').in('id', part).or('verified_at.not.is.null,student_verified_at.not.is.null')
      const data = both.error ? (await db.from('dentists').select('id').in('id', part).not('verified_at', 'is', null)).data : both.data
      for (const d of (data || []) as Array<{ id: string }>) verified.add(d.id)
    }
    for (const r of rows) if (verified.has(r.follower_id)) fol.set(r.following_id, (fol.get(r.following_id) ?? 0) + 1)
  }
  return fol
}

type Ranked = EntryRow & { likes: number; reached: string | null; followers: number; qualified: boolean }

// The full ranking is the costly part of every leaderboard view, and the
// busiest moment is the results announcement. Each server instance keeps it
// for 60 seconds and shares one computation between concurrent requests.
// A like or a new entry on this instance drops that contest's copy.
const RANK_TTL_MS = 60_000
const rankCache = new Map<string, { at: number; list: Promise<Ranked[]> }>()
export function forgetRanking(contestId: string | null | undefined): void {
  if (contestId) rankCache.delete(contestId)
  // A like or entry can change any week's board of the type: drop them all.
  weekCache.clear()
}

// Week boards, kept the same way (60s per instance), by type and week.
const weekCache = new Map<string, { at: number; list: Promise<Ranked[]> }>()
function rankedWeek(typeSlug: string, w: WeekWindow, db: SupabaseClient): Promise<Ranked[]> {
  const key = `${typeSlug}:${w.start}`
  const hit = weekCache.get(key)
  if (hit && Date.now() - hit.at < RANK_TTL_MS) return hit.list
  const list = computeWeekRanking(typeSlug, w, db)
  weekCache.set(key, { at: Date.now(), list })
  list.catch(() => weekCache.delete(key))
  if (weekCache.size > 50) weekCache.delete(weekCache.keys().next().value as string)
  return list
}

/** Entries of one type made in the week, ranked by verified likes given in the week. No follower minimum. */
async function computeWeekRanking(typeSlug: string, w: WeekWindow, db: SupabaseClient): Promise<Ranked[]> {
  const cols = await entryCols(db)
  const [entries, counts] = await Promise.all([
    readAll<EntryRow>((a, b) => db.from('contest_entries')
      .select(`${cols}, contests!inner(type_slug)`)
      .eq('contests.type_slug', typeSlug).eq('status', 'active')
      .gte('created_at', w.start).lt('created_at', w.end).order('id').range(a, b) as any),
    readAll<{ entry_id: string; likes: number; reached_at: string | null }>((a, b) =>
      db.rpc('contest_week_standings', { p_type: typeSlug, p_from: w.start, p_to: w.end }).range(a, b)),
  ])
  const by = new Map<string, { likes: number; reached_at: string | null }>()
  for (const c of counts) by.set(c.entry_id, { likes: c.likes ?? 0, reached_at: c.reached_at })
  const list: Ranked[] = entries.map(e => {
    const { contests: _t, ...row } = e as EntryRow & { contests?: unknown }
    void _t
    return { ...row, likes: by.get(e.id)?.likes ?? 0, reached: by.get(e.id)?.reached_at ?? null, followers: 0, qualified: true }
  })
  list.sort((a, b) =>
    b.likes - a.likes
    || (a.reached && b.reached ? a.reached.localeCompare(b.reached) : 0)
    || a.created_at.localeCompare(b.created_at))
  return list
}

// ── Week's Best winners ───────────────────────────────────────────────────
export interface WeekWinner {
  typeSlug: string; typeName: string; weekLabel: string
  entryId: string; dentistId: string; name: string; slug: string | null; cityName: string | null
  photo: string | null; title: string; likes: number; href: string; caseHref: string | null
}

/**
 * The winner of a finished week, saved the first time anyone asks after
 * Sunday 8 PM. Needs MIN_WEEK_ENTRIES entries and at least one like.
 * Null while the week is running, when nobody won, or before the SQL is run.
 */
export function settleWeek(type: ContestType, w: WeekWindow, db: SupabaseClient = adminDb()): Promise<WeekWinner | null> {
  if (Date.now() < new Date(w.end).getTime()) return Promise.resolve(null)
  return memo(`weekwin:${type.slug}:${w.start}`, async () => {
    const sel = 'entry_id, dentist_id, likes'
    let row = (await db.from('contest_week_winners').select(sel).eq('type_slug', type.slug).eq('week_start', w.start).maybeSingle()).data as any
    if (!row) {
      const list = await computeWeekRanking(type.slug, w, db)
      const top = list[0]
      if (!top || list.length < MIN_WEEK_ENTRIES || top.likes <= 0) return null
      await db.from('contest_week_winners').upsert({
        type_slug: type.slug, week_start: w.start, week_end: w.end, entry_id: top.id, dentist_id: top.dentist_id, likes: top.likes, entries: list.length,
      }, { onConflict: 'type_slug,week_start', ignoreDuplicates: true })
      row = (await db.from('contest_week_winners').select(sel).eq('type_slug', type.slug).eq('week_start', w.start).maybeSingle()).data as any
      if (!row) return null
    }
    const [{ data: d }, { data: e }] = await Promise.all([
      db.from('dentists').select('name, slug, city, profile_photo, network_privacy').eq('id', row.dentist_id).maybeSingle(),
      db.from('contest_entries').select('case_id, caption').eq('id', row.entry_id).maybeSingle(),
    ])
    const c = (e as any)?.case_id ? (await db.from('cases').select('id, title').eq('id', (e as any).case_id).maybeSingle()).data as any : null
    const dd = d as any
    return {
      typeSlug: type.slug, typeName: type.name, weekLabel: w.label,
      entryId: row.entry_id, dentistId: row.dentist_id,
      name: drName(dd?.name, 'Dentist'), slug: dd?.slug ?? null, cityName: cityNameOf(dd?.city),
      photo: dd ? shownPhoto(dd) : null,
      title: c?.title || (e as any)?.caption || 'Dental photo',
      likes: row.likes ?? 0,
      href: `/contests/e/${row.entry_id}`,
      caseHref: c ? casePath({ id: c.id, title: c.title, city: dd?.city }) : null,
    } as WeekWinner
  }, v => !!v).catch(() => null)
}

/** Last week's winners (one per contest type): shown on Home for the 7 days after. */
export async function lastWeekWinners(db: SupabaseClient = adminDb()): Promise<WeekWinner[]> {
  if (!weeklyEnabled()) return []
  const { ready, types } = await contestTypes(db)
  if (!ready) return []
  const last = weekWindow(Date.now() - 7 * DAY_MS)
  const got = await Promise.all(types.map(t => settleWeek(t, last, db)))
  return got.filter(Boolean) as WeekWinner[]
}

/** How many weeks this dentist has won (profile badge). 0 before the SQL is run. */
export async function weekBestCount(dentistId: string, db: SupabaseClient = adminDb()): Promise<number> {
  const { count, error } = await db.from('contest_week_winners').select('id', { count: 'exact', head: true }).eq('dentist_id', dentistId)
  return error ? 0 : count ?? 0
}

/** Ranked entries of one contest (all tracks), with counted likes. */
async function rankedEntries(contestId: string, db: SupabaseClient): Promise<Ranked[]> {
  const hit = rankCache.get(contestId)
  if (hit && Date.now() - hit.at < RANK_TTL_MS) return hit.list
  const list = computeRanking(contestId, db)
  rankCache.set(contestId, { at: Date.now(), list })
  list.catch(() => rankCache.delete(contestId))
  if (rankCache.size > 50) rankCache.delete(rankCache.keys().next().value as string)
  return list
}

async function computeRanking(contestId: string, db: SupabaseClient): Promise<Ranked[]> {
  const cols = await entryCols(db)
  const [entries, counts] = await Promise.all([
    readAll<EntryRow>((a, b) => {
      const q = db.from('contest_entries')
        .select(cols)
        .eq('contest_id', contestId).eq('status', 'active')
      // Entries made after the 25th count for their week only (9 Dec 2026).
      return (weeklyEnabled() ? q.eq('weekly_only', false) : q).order('id').range(a, b) as any
    }),
    readAll<{ entry_id: string; likes: number; reached_at: string | null }>((a, b) =>
      db.rpc('contest_standings', { p_contest: contestId }).range(a, b)),
  ])
  const by = new Map<string, { likes: number; reached_at: string | null }>()
  for (const c of counts) by.set(c.entry_id, { likes: c.likes ?? 0, reached_at: c.reached_at })
  // Follower counts of every entrant, for the Race to 100.
  const fol = await entrantFollowers(contestId, [...new Set(entries.map(e => e.dentist_id))], db)
  const list: Ranked[] = entries.map(e => ({
    ...e, likes: by.get(e.id)?.likes ?? 0, reached: by.get(e.id)?.reached_at ?? null,
    followers: fol.get(e.dentist_id) ?? 0, qualified: (fol.get(e.dentist_id) ?? 0) >= minFollowersFor(e.student),
  }))
  list.sort((a, b) =>
    b.likes - a.likes
    || (a.reached && b.reached ? a.reached.localeCompare(b.reached) : 0)
    || a.created_at.localeCompare(b.created_at))
  return list
}

export async function contestBoard(opts: {
  type?: string | null; track?: string | null; city?: string | null; viewerId?: string | null; limit?: number
  /** week = this week's challenge board (9 Dec 2026); anything else = the month. */
  view?: string | null
}, db: SupabaseClient = adminDb()): Promise<Board> {
  const empty: Board = { ready: false, types: [], type: null, contest: null, tracks: [], track: 'national', cityName: null, rows: [], total: 0, awarded: false, me: null, excellence: null, countdown: null, prizeLeaderId: null, week: null, weeklyOn: weeklyEnabled(), college: null }
  const { ready, types } = await contestTypes(db)
  if (!ready || types.length === 0) return empty
  const type = types.find(t => t.slug === opts.type) || types[0]
  const contest = await currentContest(type.slug, db)
  if (!contest) return { ...empty, ready: true, types }

  // City track: the city asked for, else the viewer's own.
  let viewerCity: string | null = null
  // My College track: only for a student whose college is on file (12 Dec 2026).
  let viewerCollege: string | null = null
  if (opts.viewerId) {
    const [{ data }, stu] = await Promise.all([
      db.from('dentists').select('city, account_type').eq('id', opts.viewerId).maybeSingle(),
      studentFields(opts.viewerId, db),
    ])
    viewerCity = (data as any)?.city ?? null
    if ((data as any)?.account_type === 'student') viewerCollege = stu.collegeId
  }
  const city = opts.city || (viewerCity && cityNameOf(viewerCity) ? viewerCity : null)
  // The college track shows for every type that has the student track.
  const typeTracks = type.tracks.includes('student') && !type.tracks.includes('college') ? [...type.tracks, 'college' as TrackKey] : type.tracks
  const tracks = typeTracks.filter(k => k in TRACK_LABELS && (k !== 'city' || !!city) && (k !== 'college' || !!viewerCollege))
  const track = (tracks.includes(opts.track as TrackKey) ? opts.track : 'national') as TrackKey

  const weekView = opts.view === 'week' && weeklyEnabled()
  const w = weekView ? weekWindow() : null
  const [all, lastWinner] = await Promise.all([
    w ? rankedWeek(type.slug, w, db) : rankedEntries(contest.id, db),
    w ? settleWeek(type, weekWindow(Date.now() - 7 * DAY_MS), db) : Promise.resolve(null),
  ])
  const inThis = all.filter(e => inTrack(e, track, city, viewerCollege))
  const limit = opts.limit ?? 50
  const shown = inThis.slice(0, limit)
  const myIdx = opts.viewerId ? inThis.findIndex(e => e.dentist_id === opts.viewerId) : -1
  if (myIdx >= limit) shown.push(inThis[myIdx])

  // Names, case titles and first photos for the rows shown.
  const dentistIds = [...new Set(shown.map(e => e.dentist_id))]
  const caseIds = shown.map(e => e.case_id).filter(Boolean) as string[]
  const photoEntryIds = shown.filter(e => !e.case_id).map(e => e.id)
  const vid = opts.viewerId
  const none = Promise.resolve({ data: [] as any[] })
  // Names, titles and photos are the same for every viewer: shared for 60s.
  const decorKey = `decor:${contest.id}:${dentistIds.join(',')}|${caseIds.join(',')}`
  const [[dRes, cRes, pRes], myCaseLikes, myPhotoLikes] = await Promise.all([
    memo(decorKey, async () => {
      const got = await Promise.all([
        dentistIds.length ? db.from('dentists').select('id, name, city').in('id', dentistIds) : Promise.resolve({ data: [], error: null }),
        caseIds.length ? db.from('cases').select('id, title').in('id', caseIds) : Promise.resolve({ data: [], error: null }),
        caseIds.length ? db.from('case_photos').select('case_id, url, kind, display_order').in('case_id', caseIds).order('display_order') : Promise.resolve({ data: [], error: null }),
      ])
      return got.map(r => ({ data: (r.data || []) as any[], error: r.error }))
    }, v => v.every(r => !r.error)),
    vid && caseIds.length ? db.from('case_likes').select('case_id').eq('dentist_id', vid).in('case_id', caseIds) : none,
    vid && photoEntryIds.length ? db.from('contest_likes').select('entry_id').eq('dentist_id', vid).in('entry_id', photoEntryIds) : none,
  ])
  const iLiked = new Set<string>([
    ...((myCaseLikes.data || []) as any[]).map(r => `c:${r.case_id}`),
    ...((myPhotoLikes.data || []) as any[]).map(r => `e:${r.entry_id}`),
  ])
  const dent = new Map(((dRes.data || []) as any[]).map(d => [d.id, d]))
  const cases = new Map(((cRes.data || []) as any[]).map(c => [c.id, c]))
  // Prefer the first "after" photo, else the first photo of the case.
  const firstPhoto = new Map<string, string>()
  const afterPhoto = new Map<string, string>()
  for (const p of (pRes.data || []) as any[]) {
    if (!firstPhoto.has(p.case_id)) firstPhoto.set(p.case_id, p.url)
    if (p.kind === 'after' && !afterPhoto.has(p.case_id)) afterPhoto.set(p.case_id, p.url)
  }

  const rows: BoardRow[] = shown.map(e => {
    const rank = inThis.indexOf(e) + 1
    const prev = rank > 1 ? inThis[rank - 2] : null
    const d = dent.get(e.dentist_id)
    const c = e.case_id ? cases.get(e.case_id) : null
    return {
      rank, entryId: e.id,
      title: c?.title || e.caption || 'Dental photo',
      name: drName(d?.name, 'Dentist'),
      cityName: cityNameOf(e.city),
      likes: e.likes, gap: prev ? prev.likes - e.likes : null,
      mine: e.dentist_id === opts.viewerId,
      qualified: e.qualified,
      photo: e.case_id ? (afterPhoto.get(e.case_id) || firstPhoto.get(e.case_id) || null) : e.photo_url,
      caseId: e.case_id,
      liked: iLiked.has(e.case_id ? `c:${e.case_id}` : `e:${e.id}`),
      href: `/contests/e/${e.id}`,
      need: minFollowersFor(e.student),
    }
  })

  // Mr Dentist and Miss Dentist of the college (12 Dec 2026): the top man
  // and top woman by likes in the month, once 5 students of the college
  // compete. Needs at least one like. Recognition, not a prize.
  let college: Board['college'] = null
  if (track === 'college' && viewerCollege) {
    const { data: c } = await db.from('colleges').select('name').eq('id', viewerCollege).maybeSingle()
    const name = (c as any)?.name || 'My College'
    let mr: CollegeTitle | null = null
    let miss: CollegeTitle | null = null
    if (!w && inThis.length >= MIN_TRACK_ENTRIES) {
      const pick = async (g: 'male' | 'female'): Promise<CollegeTitle | null> => {
        const e = inThis.find(x => x.gender === g && x.likes > 0)
        if (!e) return null
        const row = rows.find(r => r.entryId === e.id)
        if (row) return { entryId: e.id, name: row.name, title: row.title, likes: e.likes }
        const full = await loadEntry(e.id, null, db)
        return full ? { entryId: e.id, name: full.name, title: full.title, likes: e.likes } : null
      }
      ;[mr, miss] = await Promise.all([pick('male'), pick('female')])
    }
    college = { name, minEntries: MIN_TRACK_ENTRIES, mr, miss }
  }

  let me: Board['me'] = null
  if (myIdx >= 0) {
    const mine = inThis[myIdx]
    const { count } = await db.from('contest_asks').select('id', { count: 'exact', head: true }).eq('entry_id', mine.id)
    me = {
      entryId: mine.id, rank: myIdx + 1, likes: mine.likes,
      behind: myIdx > 0 ? inThis[myIdx - 1].likes - mine.likes : null,
      asksLeft: Math.max(0, MAX_ASKS - (count ?? 0)),
      followers: mine.followers, prizeReady: mine.qualified,
    }
  }

  // Clinical Excellence for this track (missing table = SQL not run yet).
  const awardTrack = track === 'city' ? `city:${city}` : track
  const excellence: Board['excellence'] = w ? null : await memo(`excellence:${contest.id}:${awardTrack}`, async () => {
    const aw = await db.from('contest_awards').select('entry_id, reason').eq('contest_id', contest.id).eq('track', awardTrack).eq('title', 'excellence').maybeSingle()
    if (!aw.data) return null
    const e = await loadEntry((aw.data as any).entry_id, null, db)
    return e ? { entryId: e.id, title: e.title, name: e.name, reason: (aw.data as any).reason ?? null } : null
  })

  const now = Date.now()
  return {
    ready: true,
    types: types.map(t => ({ slug: t.slug, name: t.name })),
    type,
    contest: {
      ...contest, label: monthLabel(contest.month), daysLeft: daysLeft(contest.likes_close_at, now),
      entriesOpen: now <= new Date(contest.entries_close_at).getTime(),
      likesOpen: now <= new Date(contest.likes_close_at).getTime(),
      announceAt: announceAt(contest.month),
    },
    countdown: w ? { kind: 'week', label: `${weekName(type.name)} picked in`, at: w.end } : contestCountdown(contest.likes_close_at, now),
    tracks: tracks.map(k => ({ key: k, label: k === 'city' ? (cityNameOf(city) || 'City') : TRACK_LABELS[k] })),
    college,
    track,
    cityName: cityNameOf(city),
    rows,
    total: inThis.length,
    awarded: inThis.length >= (w ? MIN_WEEK_ENTRIES : MIN_TRACK_ENTRIES),
    me,
    excellence,
    prizeLeaderId: inThis.find(e => e.qualified)?.id ?? null,
    weeklyOn: weeklyEnabled(),
    week: w ? { label: w.label, name: weekName(type.name), start: w.start, end: w.end, minEntries: MIN_WEEK_ENTRIES, lastWinner } : null,
  }
}

// ── Entering ──────────────────────────────────────────────────────────────
/** The dentist's own approved cases posted this month that can still enter. */
export async function enterableCases(dentistId: string, contest: Contest, db: SupabaseClient = adminDb()) {
  const [{ data: cases }, { data: taken }] = await Promise.all([
    db.from('cases').select('id, title, specialty, created_at').eq('dentist_id', dentistId).eq('status', 'approved')
      .gte('created_at', contest.opens_at).order('created_at', { ascending: false }).limit(30),
    db.from('contest_entries').select('case_id').eq('contest_id', contest.id).not('case_id', 'is', null),
  ])
  const used = new Set(((taken || []) as any[]).map(t => t.case_id))
  return ((cases || []) as any[]).filter(c => !used.has(c.id)).map(c => ({ id: c.id as string, title: c.title as string, specialty: c.specialty as string }))
}

export type EnterResult = { ok: true; entryId: string } | { ok: false; status: number; error: string }

export async function enterContest(dentistId: string, input: {
  type: string; caseId?: string | null; photoUrl?: string | null; caption?: string | null; gender?: string | null; consent?: boolean
}, db: SupabaseClient = adminDb()): Promise<EnterResult> {
  const { types } = await contestTypes(db)
  const type = types.find(t => t.slug === input.type)
  if (!type) return { ok: false, status: 404, error: 'This contest is not open.' }
  const contest = await currentContest(type.slug, db)
  if (!contest) return { ok: false, status: 503, error: 'This contest is not open yet.' }
  const how = entryOpenness(contest)
  if (!how.open) return { ok: false, status: 400, error: `Entries for ${monthLabel(contest.month)} are closed. Next month opens on the 1st.` }
  // After the 25th the entry counts for this week's challenge only (9 Dec 2026).
  const weekOnly = how.weekOnly ? { weekly_only: true } : {}

  const el = await eligibilityOf(dentistId, db)
  if (!el.canEnter) return { ok: false, status: 403, error: el.missing || 'You can’t enter yet.' }

  const { count } = await db.from('contest_entries').select('id', { count: 'exact', head: true })
    .eq('contest_id', contest.id).eq('dentist_id', dentistId).eq('status', 'active')
  if ((count ?? 0) >= MAX_ENTRIES_PER_CONTEST) return { ok: false, status: 400, error: `You can enter up to ${MAX_ENTRIES_PER_CONTEST} times a month.` }

  // Self-declared gender for the female / male lists (optional).
  let gender = el.gender
  if (input.gender && GENDERS.some(g => g.slug === input.gender) && input.gender !== el.gender) {
    const up = await db.from('dentists').update({ gender: input.gender }).eq('id', dentistId)
    if (!up.error) gender = input.gender
  }

  const base: Record<string, unknown> = {
    contest_id: contest.id, dentist_id: dentistId,
    city: el.student ? null : el.city, gender: gender === 'female' || gender === 'male' ? gender : null, student: el.student,
  }
  // The student's college, for the My College track (contests-students SQL).
  if (el.student && el.collegeId && await hasCollegeCol(db)) base.college_id = el.collegeId

  if (type.submission === 'case') {
    if (!input.caseId) return { ok: false, status: 400, error: 'Pick one of your cases.' }
    const { data: c } = await db.from('cases').select('id, dentist_id, status, specialty, created_at').eq('id', input.caseId).maybeSingle()
    if (!c || (c as any).dentist_id !== dentistId) return { ok: false, status: 404, error: 'Case not found.' }
    if ((c as any).status !== 'approved') return { ok: false, status: 400, error: 'Only approved cases can enter. This one is still in review.' }
    if (new Date((c as any).created_at).getTime() < new Date(contest.opens_at).getTime()) return { ok: false, status: 400, error: 'Only cases posted this month can enter.' }
    const ins = await db.from('contest_entries').insert({ ...base, ...weekOnly, case_id: c.id, department: DEPARTMENT_OF[(c as any).specialty] || null }).select('id').single()
    if (ins.error) return { ok: false, status: ins.error.code === '23505' ? 400 : 500, error: ins.error.code === '23505' ? 'This case is already entered.' : 'Could not save. Please try again.' }
    forgetRanking(contest.id)
    return { ok: true, entryId: ins.data.id }
  }

  const url = (input.photoUrl || '').trim()
  if (!/^https:\/\/res\.cloudinary\.com\//.test(url)) return { ok: false, status: 400, error: 'Upload your photo first.' }
  if (!input.consent) return { ok: false, status: 400, error: 'Please confirm you took this photo and have consent for anyone in it.' }
  const caption = (input.caption || '').trim().slice(0, CAPTION_MAX)
  if (!caption) return { ok: false, status: 400, error: 'Add a short title for your photo.' }
  const ins = await db.from('contest_entries').insert({ ...base, ...weekOnly, photo_url: url, caption }).select('id').single()
  if (ins.error) return { ok: false, status: 500, error: 'Could not save. Please try again.' }
  forgetRanking(contest.id)
  return { ok: true, entryId: ins.data.id }
}

// ── One entry, liking, asking ─────────────────────────────────────────────
export async function loadEntry(entryId: string, viewerId: string | null, db: SupabaseClient = adminDb()) {
  const { data: e } = await db.from('contest_entries')
    .select('id, contest_id, dentist_id, case_id, photo_url, caption, status, contests(id, type_slug, month, opens_at, entries_close_at, likes_close_at, status)')
    .eq('id', entryId).maybeSingle()
  if (!e || (e as any).status !== 'active') return null
  const contest = (e as any).contests as Contest
  const [d, c, ranked, myLike] = await Promise.all([
    db.from('dentists').select('name, city, slug').eq('id', (e as any).dentist_id).maybeSingle(),
    (e as any).case_id ? db.from('cases').select('id, title').eq('id', (e as any).case_id).maybeSingle() : Promise.resolve({ data: null }),
    // Like count from the shared 60s ranking instead of a full count per view.
    rankedEntries(contest.id, db).catch(() => [] as Ranked[]),
    viewerId ? likedBy(e as any, viewerId, db) : Promise.resolve(false),
  ])
  const likes = ranked.find(r => r.id === entryId)?.likes ?? 0
  const caseRow = c.data as any
  return {
    id: entryId, contest, typeSlug: contest.type_slug,
    title: caseRow?.title || (e as any).caption || 'Dental photo',
    photo: (e as any).photo_url as string | null,
    caseId: (e as any).case_id as string | null,
    caseHref: caseRow ? casePath({ id: caseRow.id, title: caseRow.title, city: (d.data as any)?.city }) : null,
    name: drName((d.data as any)?.name, 'Dentist'),
    cityName: cityNameOf((d.data as any)?.city),
    mine: viewerId === (e as any).dentist_id,
    likes, liked: myLike,
    likesOpen: Date.now() <= new Date(contest.likes_close_at).getTime(),
  }
}

async function likedBy(e: { id: string; case_id: string | null }, viewerId: string, db: SupabaseClient): Promise<boolean> {
  const q = e.case_id
    ? db.from('case_likes').select('id').eq('case_id', e.case_id).eq('dentist_id', viewerId).maybeSingle()
    : db.from('contest_likes').select('id').eq('entry_id', e.id).eq('dentist_id', viewerId).maybeSingle()
  const { data } = await q
  return !!data
}

export type LikeResult = { ok: true; liked: boolean; caseId: string | null; ownerId: string } | { ok: false; status: number; error: string }

/** Toggle the viewer's like. Case entries toggle the normal case like. */
export async function toggleLike(entryId: string, viewerId: string, db: SupabaseClient = adminDb()): Promise<LikeResult> {
  const { data: e } = await db.from('contest_entries').select('id, contest_id, dentist_id, case_id, status, contests(likes_close_at)').eq('id', entryId).maybeSingle()
  if (!e || (e as any).status !== 'active') return { ok: false, status: 404, error: 'Entry not found.' }
  if ((e as any).dentist_id === viewerId) return { ok: false, status: 400, error: 'You can’t like your own entry.' }
  const el = await eligibilityOf(viewerId, db)
  if (!el.canLike) return { ok: false, status: 403, error: el.student
    ? 'Verify your college ID to like entries. Open Get Verified (dentistinindia.in/verify) and upload your college ID card.'
    : 'Only dentists with the verification badge can like. Open Get Verified (dentistinindia.in/verify) to get it.' }

  const liked = await likedBy(e as any, viewerId, db)
  const caseId = (e as any).case_id as string | null
  if (caseId) {
    if (liked) await db.from('case_likes').delete().eq('case_id', caseId).eq('dentist_id', viewerId)
    else {
      const ins = await db.from('case_likes').insert({ case_id: caseId, dentist_id: viewerId })
      if (ins.error && ins.error.code !== '23505') return { ok: false, status: 500, error: 'Could not save.' }
    }
    const { count } = await db.from('case_likes').select('id', { count: 'exact', head: true }).eq('case_id', caseId)
    await db.from('cases').update({ like_count: count ?? 0 }).eq('id', caseId)
  } else if (liked) {
    await db.from('contest_likes').delete().eq('entry_id', entryId).eq('dentist_id', viewerId)
  } else {
    const ins = await db.from('contest_likes').insert({ entry_id: entryId, dentist_id: viewerId })
    if (ins.error && ins.error.code !== '23505') return { ok: false, status: 500, error: 'Could not save.' }
  }
  forgetRanking((e as any).contest_id)
  return { ok: true, liked: !liked, caseId, ownerId: (e as any).dentist_id }
}

async function ownEntryOpen(entryId: string, viewerId: string, db: SupabaseClient) {
  const entry = await loadEntry(entryId, viewerId, db)
  if (!entry || !entry.mine) return { entry: null, error: { ok: false as const, status: 404, error: 'Entry not found.' } }
  if (!entry.likesOpen) return { entry: null, error: { ok: false as const, status: 400, error: 'Likes for this month are closed.' } }
  return { entry, error: null }
}

export type ShareResult = { ok: true; url: string; text: string } | { ok: false; status: number; error: string }

/** WhatsApp share link for my own entry. Not limited: it's my own number. */
export async function whatsAppShare(entryId: string, viewerId: string, db: SupabaseClient = adminDb()): Promise<ShareResult> {
  const { entry, error } = await ownEntryOpen(entryId, viewerId, db)
  if (!entry) return error!
  const { types } = await contestTypes(db)
  const typeName = types.find(t => t.slug === entry.typeSlug)?.name || 'DentistIn Contests'
  const link = `${NATIONAL_ORIGIN}/contests/e/${entryId}?ref=CONTEST-WA`
  const text = `Hi! My entry "${entry.title}" is in DentistIn's ${typeName}. If you like it, please tap Like (verified dentists only): ${link}`
  return { ok: true, url: `https://wa.me/?text=${encodeURIComponent(text)}`, text }
}

export interface AskCandidate { id: string; name: string; cityName: string | null; photo: string | null }

/** In-app asks used on this entry, and colleagues I could still ask:
 *  verified dentists who follow me or whom I follow, not asked yet. */
export async function askCandidates(entryId: string, viewerId: string, db: SupabaseClient = adminDb()): Promise<{ asksLeft: number; candidates: AskCandidate[] }> {
  const [{ data: asked }, { data: f1 }, { data: f2 }] = await Promise.all([
    db.from('contest_asks').select('recipient_id').eq('entry_id', entryId),
    db.from('dentist_follows').select('follower_id').eq('following_id', viewerId).limit(500),
    db.from('dentist_follows').select('following_id').eq('follower_id', viewerId).limit(500),
  ])
  const askedIds = new Set(((asked || []) as any[]).map(a => a.recipient_id))
  const asksLeft = Math.max(0, MAX_ASKS - askedIds.size)
  const ids = [...new Set([...((f1 || []) as any[]).map(r => r.follower_id), ...((f2 || []) as any[]).map(r => r.following_id)])]
    .filter(id => id !== viewerId && !askedIds.has(id)).slice(0, 300)
  if (!ids.length) return { asksLeft, candidates: [] }
  const { data: people } = await db.from('dentists').select('id, name, city, profile_photo').in('id', ids).not('verified_at', 'is', null).order('name').limit(60)
  return {
    asksLeft,
    candidates: ((people || []) as any[]).map(p => ({ id: p.id, name: drName(p.name, 'Dentist'), cityName: cityNameOf(p.city), photo: p.profile_photo || null })),
  }
}

export type AskResult = { ok: true; sent: number; asksLeft: number } | { ok: false; status: number; error: string }

/** Ask colleagues inside DentistIn: an alert each, max 5 per entry per month. */
export async function askInApp(entryId: string, viewerId: string, recipientIds: string[], db: SupabaseClient = adminDb()): Promise<AskResult> {
  const { entry, error } = await ownEntryOpen(entryId, viewerId, db)
  if (!entry) return error!
  const { asksLeft, candidates } = await askCandidates(entryId, viewerId, db)
  const allowed = new Set(candidates.map(c => c.id))
  const pick = [...new Set(recipientIds)].filter(id => allowed.has(id))
  if (!pick.length) return { ok: false, status: 400, error: 'Pick at least one colleague.' }
  if (pick.length > asksLeft) return { ok: false, status: 400, error: asksLeft ? `You can ask ${asksLeft} more ${asksLeft === 1 ? 'colleague' : 'colleagues'} in the app for this entry. WhatsApp sharing has no limit.` : `You have asked ${MAX_ASKS} colleagues in the app for this entry. You can still share it on WhatsApp.` }
  const ins = await db.from('contest_asks').insert(pick.map(id => ({ entry_id: entryId, dentist_id: viewerId, recipient_id: id })))
  if (ins.error) return { ok: false, status: ins.error.code === '23505' ? 400 : 500, error: ins.error.code === '23505' ? 'You already asked one of them.' : 'Could not send. Please try again.' }
  // The entry id rides in snippet (not shown for this kind) so the alert can link to it.
  await Promise.all(pick.map(id => addAlert({ recipientId: id, actorId: viewerId, kind: 'contest_ask', caseId: entry.caseId, snippet: entryId }, db)))
  return { ok: true, sent: pick.length, asksLeft: asksLeft - pick.length }
}

// ── Admin: Clinical Excellence pick ───────────────────────────────────────
export const EXCELLENCE_CRITERIA = [
  'Clinical result: the outcome is good and shown, ideally with a follow-up.',
  'Clear records: before and after photos or X-rays that show what was done.',
  'Clear write-up: diagnosis, plan and steps another dentist can follow.',
  'Teaching value: a useful lesson or tip for colleagues.',
  'Rules kept: consent ticked, no patient names or faces.',
]

/** This month's contests with their entries (all tracks' data) for Admin > Contests. */
export async function adminContestOverview(db: SupabaseClient = adminDb()) {
  const { ready, types } = await contestTypes(db)
  if (!ready) return { ready: false, contests: [] as any[] }
  const out: any[] = []
  for (const t of types) {
    const c = await currentContest(t.slug, db)
    if (!c) continue
    const [ranked, { data: awards }] = await Promise.all([
      rankedEntries(c.id, db),
      db.from('contest_awards').select('track, entry_id, reason').eq('contest_id', c.id).eq('title', 'excellence'),
    ])
    const top = ranked.slice(0, 60)
    const ids = [...new Set(top.map(e => e.dentist_id))]
    const caseIds = top.map(e => e.case_id).filter(Boolean) as string[]
    const [{ data: ds }, { data: cs }] = await Promise.all([
      ids.length ? db.from('dentists').select('id, name').in('id', ids) : Promise.resolve({ data: [] as any[] }),
      caseIds.length ? db.from('cases').select('id, title').in('id', caseIds) : Promise.resolve({ data: [] as any[] }),
    ])
    const dn = new Map(((ds || []) as any[]).map(d => [d.id, d.name]))
    const ct = new Map(((cs || []) as any[]).map(x => [x.id, x.title]))
    out.push({
      id: c.id, type: t.name, month: monthLabel(c.month),
      tracks: t.tracks,
      awards: awards || [],
      entries: top.map((e, i) => ({
        id: e.id, rank: i + 1, likes: e.likes, title: (e.case_id && ct.get(e.case_id)) || e.caption || 'Dental photo',
        name: drName(dn.get(e.dentist_id), 'Dentist'), city: e.city, department: e.department, gender: e.gender, student: e.student, followers: e.followers,
        href: `/contests/e/${e.id}`,
      })),
    })
  }
  return { ready: true, contests: out }
}

export async function setExcellence(input: { contestId: string; entryId: string; track: string; reason: string | null; by: string }, db: SupabaseClient = adminDb()): Promise<{ ok: boolean; error?: string }> {
  const { data: e } = await db.from('contest_entries').select('id, contest_id, status').eq('id', input.entryId).maybeSingle()
  if (!e || (e as any).contest_id !== input.contestId || (e as any).status !== 'active') return { ok: false, error: 'Entry not found in this contest.' }
  const { error } = await db.from('contest_awards').upsert({
    contest_id: input.contestId, track: input.track.slice(0, 80), title: 'excellence', entry_id: input.entryId,
    reason: (input.reason || '').trim().slice(0, 300) || null, picked_by_email: input.by, created_at: new Date().toISOString(),
  }, { onConflict: 'contest_id,track,title' })
  forgetMemo(`excellence:${input.contestId}:`)
  return error ? { ok: false, error: 'Could not save. Has contests/2-run-in-supabase.sql been run?' } : { ok: true }
}

export async function clearExcellence(contestId: string, track: string, db: SupabaseClient = adminDb()): Promise<void> {
  await db.from('contest_awards').delete().eq('contest_id', contestId).eq('track', track).eq('title', 'excellence')
  forgetMemo(`excellence:${contestId}:`)
}

// ── Rank share card (5 Dec 2026) ──────────────────────────────────────────
// "Ranked #3 in Endo, All India, on DentistIn" for WhatsApp status and
// Instagram stories. The card uses the dentist's own profile photo and the
// entry title only: never a case photo or the contest photo, so no patient
// face can reach a status update.
export interface RankCard {
  typeName: string; monthLabel: string; trackLabel: string
  rank: number; total: number; likes: number
  /** entered = no likes yet; ranked = in progress; winner = #1 after announcement. */
  stage: 'entered' | 'ranked' | 'winner' | 'final'
  title: string; dentistId: string; cityName: string | null
}

export async function rankCardFor(entryId: string, trackIn: string | null, db: SupabaseClient = adminDb()): Promise<RankCard | null> {
  if (!/^[0-9a-f-]{36}$/i.test(entryId)) return null
  const { data: e } = await db.from('contest_entries')
    .select('id, dentist_id, case_id, caption, city, status, contests(id, type_slug, month, likes_close_at)')
    .eq('id', entryId).maybeSingle()
  if (!e || (e as any).status !== 'active') return null
  const contest = (e as any).contests as { id: string; type_slug: string; month: string; likes_close_at: string }
  const [{ types }, all, caseRow] = await Promise.all([
    contestTypes(db),
    rankedEntries(contest.id, db),
    (e as any).case_id ? db.from('cases').select('title').eq('id', (e as any).case_id).maybeSingle() : Promise.resolve({ data: null }),
  ])
  const type = types.find(t => t.slug === contest.type_slug)
  if (!type) return null
  const city = (e as any).city as string | null
  const tracks = type.tracks.filter(k => k in TRACK_LABELS && (k !== 'city' || !!cityNameOf(city)))
  const track = (tracks.includes(trackIn as TrackKey) ? trackIn : 'national') as TrackKey
  const inThis = all.filter(x => inTrack(x, track, city))
  const idx = inThis.findIndex(x => x.id === entryId)
  if (idx < 0) return null
  const me = inThis[idx]
  const announced = Date.now() >= new Date(announceAt(contest.month)).getTime()
  const stage: RankCard['stage'] = announced
    ? (inThis.find(x => x.qualified)?.id === entryId && inThis.length >= MIN_TRACK_ENTRIES ? 'winner' : 'final')
    : me.likes === 0 ? 'entered' : 'ranked'
  const trackLabel = track === 'national' ? 'All India'
    : track === 'city' ? (cityNameOf(city) || 'City')
    : `${TRACK_LABELS[track]}, All India`
  return {
    typeName: type.name, monthLabel: monthLabel(contest.month), trackLabel,
    rank: idx + 1, total: inThis.length, likes: me.likes, stage,
    title: (caseRow.data as any)?.title || (e as any).caption || 'Dental photo',
    dentistId: (e as any).dentist_id, cityName: cityNameOf(city),
  }
}
