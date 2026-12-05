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
//   - To enter: the verification badge + at least 100 followers (students,
//     practising and non-practising dentists all count). No upper limit.
//   - To like: the verification badge, follower or not. One like per
//     dentist per entry, none on your own. Unverified dentists can't like.
//   - Ask for likes (Ashish, 5 Dec 2026): sharing on the dentist's own
//     WhatsApp (a wa.me link, no template, no MSG91 cost) is NOT limited or
//     counted, since it's their own number. Asks sent inside DentistIn (an
//     alert to a colleague) are limited to 5 per entry per month.
//   - Tracks: national, city, Endo, Prostho, Ortho, Implant, female, male,
//     student. A track is awarded only once it has MIN_TRACK_ENTRIES.
//   - Others see only name, city, entry and like count. Who liked, follower
//     lists and contact details stay private.
//
// Off until CONTESTS_ENABLED=true (Ashish must approve before it is turned
// on). Needs contests/1-run-in-supabase.sql.

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, cityNameOf } from '@/lib/national'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { casePath } from '@/lib/caseSlug'
import { drName } from '@/lib/dentistName'
import { addAlert } from '@/lib/networkAlerts'

export function contestsEnabled(): boolean {
  return process.env.CONTESTS_ENABLED === 'true'
}

export const MIN_FOLLOWERS = 100
export const MAX_ASKS = 5
export const MAX_ENTRIES_PER_CONTEST = 5
export const MIN_TRACK_ENTRIES = 5
/** Entries close on this day of the month (India time); likes count to month end. */
export const ENTRIES_CLOSE_DAY = 25
export const CAPTION_MAX = 200

export type TrackKey = 'national' | 'city' | 'endo' | 'prostho' | 'ortho' | 'implant' | 'female' | 'male' | 'student'
export const TRACK_LABELS: Record<TrackKey, string> = {
  national: 'All India', city: 'City', endo: 'Endo', prostho: 'Prostho', ortho: 'Ortho',
  implant: 'Implant', female: 'Female', male: 'Male', student: 'Students',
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

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}
function daysLeft(until: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(until).getTime() - now) / 86_400_000))
}

// ── Types and the current month's contest ─────────────────────────────────
export async function contestTypes(db: SupabaseClient = adminDb()): Promise<{ ready: boolean; types: ContestType[] }> {
  const { data, error } = await db.from('contest_types').select('slug, name, submission, tracks, reward_text').eq('active', true).order('sort')
  if (error) {
    if (!isMissingTable(error)) console.error('[contests] types', error.message)
    return { ready: false, types: [] }
  }
  return { ready: true, types: (data || []) as ContestType[] }
}

/** This month's contest of a type, made the first time anyone asks for it. */
export async function currentContest(typeSlug: string, db: SupabaseClient = adminDb()): Promise<Contest | null> {
  const w = monthWindow()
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
  gender: string | null; city: string | null; student: boolean
  /** Plain sentence for the first thing still missing, or null. */
  missing: string | null
}

export async function eligibilityOf(dentistId: string, db: SupabaseClient = adminDb()): Promise<Eligibility> {
  const [me, fol] = await Promise.all([
    db.from('dentists').select('verified_at, gender, city, account_type').eq('id', dentistId).maybeSingle(),
    db.from('dentist_follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', dentistId),
  ])
  const row = me.data as any
  const verified = !!row?.verified_at
  const followers = fol.count ?? 0
  const missing = !verified
    ? 'Get your verification badge first: open Get Verified (dentistinindia.in/verify) and send your dental council registration.'
    : followers < MIN_FOLLOWERS
      ? `You need ${MIN_FOLLOWERS} followers to enter. You have ${followers}. Post good cases and invite colleagues to follow you.`
      : null
  return {
    verified, followers, canEnter: verified && followers >= MIN_FOLLOWERS, canLike: verified,
    gender: row?.gender ?? null, city: row?.city ?? null, student: row?.account_type === 'student', missing,
  }
}

// ── Leaderboard ───────────────────────────────────────────────────────────
export interface BoardRow {
  rank: number; entryId: string; title: string; name: string; cityName: string | null
  likes: number; gap: number | null; mine: boolean; photo: string | null; caseId: string | null; liked: boolean; href: string
}
export interface Board {
  ready: boolean
  types: Array<{ slug: string; name: string }>
  type: ContestType | null
  contest: (Contest & { label: string; daysLeft: number; entriesOpen: boolean; likesOpen: boolean }) | null
  tracks: Array<{ key: TrackKey; label: string }>
  track: TrackKey
  cityName: string | null
  rows: BoardRow[]
  total: number
  awarded: boolean
  me: { entryId: string; rank: number; likes: number; behind: number | null; asksLeft: number } | null
}

interface EntryRow {
  id: string; dentist_id: string; case_id: string | null; photo_url: string | null; caption: string | null
  department: string | null; city: string | null; gender: string | null; student: boolean; created_at: string
}

function inTrack(e: EntryRow, track: TrackKey, city: string | null): boolean {
  switch (track) {
    case 'national': return true
    case 'city': return !!city && e.city === city
    case 'female': return e.gender === 'female'
    case 'male': return e.gender === 'male'
    case 'student': return e.student
    default: return e.department === track
  }
}

/** Ranked entries of one contest (all tracks), with counted likes. */
async function rankedEntries(contestId: string, db: SupabaseClient) {
  const [{ data: entries }, { data: counts }] = await Promise.all([
    db.from('contest_entries')
      .select('id, dentist_id, case_id, photo_url, caption, department, city, gender, student, created_at')
      .eq('contest_id', contestId).eq('status', 'active'),
    db.rpc('contest_standings', { p_contest: contestId }),
  ])
  const by = new Map<string, { likes: number; reached_at: string | null }>()
  for (const c of (counts || []) as any[]) by.set(c.entry_id, { likes: c.likes ?? 0, reached_at: c.reached_at })
  const list = ((entries || []) as EntryRow[]).map(e => ({ ...e, likes: by.get(e.id)?.likes ?? 0, reached: by.get(e.id)?.reached_at ?? null }))
  list.sort((a, b) =>
    b.likes - a.likes
    || (a.reached && b.reached ? a.reached.localeCompare(b.reached) : 0)
    || a.created_at.localeCompare(b.created_at))
  return list
}

export async function contestBoard(opts: {
  type?: string | null; track?: string | null; city?: string | null; viewerId?: string | null; limit?: number
}, db: SupabaseClient = adminDb()): Promise<Board> {
  const empty: Board = { ready: false, types: [], type: null, contest: null, tracks: [], track: 'national', cityName: null, rows: [], total: 0, awarded: false, me: null }
  const { ready, types } = await contestTypes(db)
  if (!ready || types.length === 0) return empty
  const type = types.find(t => t.slug === opts.type) || types[0]
  const contest = await currentContest(type.slug, db)
  if (!contest) return { ...empty, ready: true, types }

  // City track: the city asked for, else the viewer's own.
  let viewerCity: string | null = null
  if (opts.viewerId) {
    const { data } = await db.from('dentists').select('city').eq('id', opts.viewerId).maybeSingle()
    viewerCity = (data as any)?.city ?? null
  }
  const city = opts.city || (viewerCity && cityNameOf(viewerCity) ? viewerCity : null)
  const tracks = type.tracks.filter(k => k in TRACK_LABELS && (k !== 'city' || !!city))
  const track = (tracks.includes(opts.track as TrackKey) ? opts.track : 'national') as TrackKey

  const all = await rankedEntries(contest.id, db)
  const inThis = all.filter(e => inTrack(e, track, city))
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
  const [dRes, cRes, pRes, myCaseLikes, myPhotoLikes] = await Promise.all([
    dentistIds.length ? db.from('dentists').select('id, name, city').in('id', dentistIds) : Promise.resolve({ data: [] }),
    caseIds.length ? db.from('cases').select('id, title').in('id', caseIds) : Promise.resolve({ data: [] }),
    caseIds.length ? db.from('case_photos').select('case_id, url, kind, display_order').in('case_id', caseIds).order('display_order') : Promise.resolve({ data: [] }),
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
      photo: e.case_id ? (afterPhoto.get(e.case_id) || firstPhoto.get(e.case_id) || null) : e.photo_url,
      caseId: e.case_id,
      liked: iLiked.has(e.case_id ? `c:${e.case_id}` : `e:${e.id}`),
      href: `/contests/e/${e.id}`,
    }
  })

  let me: Board['me'] = null
  if (myIdx >= 0) {
    const mine = inThis[myIdx]
    const { count } = await db.from('contest_asks').select('id', { count: 'exact', head: true }).eq('entry_id', mine.id)
    me = {
      entryId: mine.id, rank: myIdx + 1, likes: mine.likes,
      behind: myIdx > 0 ? inThis[myIdx - 1].likes - mine.likes : null,
      asksLeft: Math.max(0, MAX_ASKS - (count ?? 0)),
    }
  }

  const now = Date.now()
  return {
    ready: true,
    types: types.map(t => ({ slug: t.slug, name: t.name })),
    type,
    contest: {
      ...contest, label: monthLabel(contest.month), daysLeft: daysLeft(contest.likes_close_at, now),
      entriesOpen: now <= new Date(contest.entries_close_at).getTime(),
      likesOpen: now <= new Date(contest.likes_close_at).getTime(),
    },
    tracks: tracks.map(k => ({ key: k, label: k === 'city' ? (cityNameOf(city) || 'City') : TRACK_LABELS[k] })),
    track,
    cityName: cityNameOf(city),
    rows,
    total: inThis.length,
    awarded: inThis.length >= MIN_TRACK_ENTRIES,
    me,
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
  if (Date.now() > new Date(contest.entries_close_at).getTime()) return { ok: false, status: 400, error: `Entries for ${monthLabel(contest.month)} are closed. Next month opens on the 1st.` }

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

  const base = {
    contest_id: contest.id, dentist_id: dentistId,
    city: el.student ? null : el.city, gender: gender === 'female' || gender === 'male' ? gender : null, student: el.student,
  }

  if (type.submission === 'case') {
    if (!input.caseId) return { ok: false, status: 400, error: 'Pick one of your cases.' }
    const { data: c } = await db.from('cases').select('id, dentist_id, status, specialty, created_at').eq('id', input.caseId).maybeSingle()
    if (!c || (c as any).dentist_id !== dentistId) return { ok: false, status: 404, error: 'Case not found.' }
    if ((c as any).status !== 'approved') return { ok: false, status: 400, error: 'Only approved cases can enter. This one is still in review.' }
    if (new Date((c as any).created_at).getTime() < new Date(contest.opens_at).getTime()) return { ok: false, status: 400, error: 'Only cases posted this month can enter.' }
    const ins = await db.from('contest_entries').insert({ ...base, case_id: c.id, department: DEPARTMENT_OF[(c as any).specialty] || null }).select('id').single()
    if (ins.error) return { ok: false, status: ins.error.code === '23505' ? 400 : 500, error: ins.error.code === '23505' ? 'This case is already entered.' : 'Could not save. Please try again.' }
    return { ok: true, entryId: ins.data.id }
  }

  const url = (input.photoUrl || '').trim()
  if (!/^https:\/\/res\.cloudinary\.com\//.test(url)) return { ok: false, status: 400, error: 'Upload your photo first.' }
  if (!input.consent) return { ok: false, status: 400, error: 'Please confirm you took this photo and have consent for anyone in it.' }
  const caption = (input.caption || '').trim().slice(0, CAPTION_MAX)
  if (!caption) return { ok: false, status: 400, error: 'Add a short title for your photo.' }
  const ins = await db.from('contest_entries').insert({ ...base, photo_url: url, caption }).select('id').single()
  if (ins.error) return { ok: false, status: 500, error: 'Could not save. Please try again.' }
  return { ok: true, entryId: ins.data.id }
}

// ── One entry, liking, asking ─────────────────────────────────────────────
export async function loadEntry(entryId: string, viewerId: string | null, db: SupabaseClient = adminDb()) {
  const { data: e } = await db.from('contest_entries')
    .select('id, contest_id, dentist_id, case_id, photo_url, caption, status, contests(id, type_slug, month, opens_at, entries_close_at, likes_close_at, status)')
    .eq('id', entryId).maybeSingle()
  if (!e || (e as any).status !== 'active') return null
  const contest = (e as any).contests as Contest
  const [d, c, counts, myLike] = await Promise.all([
    db.from('dentists').select('name, city, slug').eq('id', (e as any).dentist_id).maybeSingle(),
    (e as any).case_id ? db.from('cases').select('id, title').eq('id', (e as any).case_id).maybeSingle() : Promise.resolve({ data: null }),
    db.rpc('contest_standings', { p_contest: contest.id }),
    viewerId ? likedBy(e as any, viewerId, db) : Promise.resolve(false),
  ])
  const likes = ((counts.data || []) as any[]).find(r => r.entry_id === entryId)?.likes ?? 0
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
  const { data: e } = await db.from('contest_entries').select('id, dentist_id, case_id, status, contests(likes_close_at)').eq('id', entryId).maybeSingle()
  if (!e || (e as any).status !== 'active') return { ok: false, status: 404, error: 'Entry not found.' }
  if ((e as any).dentist_id === viewerId) return { ok: false, status: 400, error: 'You can’t like your own entry.' }
  const el = await eligibilityOf(viewerId, db)
  if (!el.canLike) return { ok: false, status: 403, error: 'Only dentists with the verification badge can like. Open Get Verified (dentistinindia.in/verify) to get it.' }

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
