/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows */
// Dentist communities (mockup approved by Ashish 6 Dec 2026,
// https://claude.ai/artifact/Q3kj5moqGjbsg8J9AA11wQ).
//
// Rules from the approved mockup and decisions:
//   - Only council-verified dentists (verified_at) can start one, up to 2
//     each. Students and other dentists can join, not start.
//   - Open: anyone joins. Ask To Join: anyone can find it, the admin
//     approves (the admin's invite link lets people straight in). Private:
//     hidden, invite link only.
//   - Inside: posts, cases (photos need the patient consent tick), questions
//     and polls; events are admin/moderator only. No group chat.
//   - Everything stays inside: never in the public feed, /cases or Google.
//   - Limits: 500 members per community, 20 posts a day and 60 replies an
//     hour per dentist. 3 reports hide a post or reply until the admin acts;
//     reports open for 48 hours show in Admin > Communities.
//   - Alerts: a phone alert for replies to your post and for join requests;
//     one weekly nudge per dentist (cron community-weekly), WhatsApp only
//     with COMMUNITIES_WHATSAPP_ENABLED and the community_weekly template.
//
// Off until COMMUNITIES_ENABLED=true. Needs communities/1-run-in-supabase.sql.

import { randomBytes } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, cityNameOf, isMissingColumnError } from '@/lib/national'
import { cleanName, drName } from '@/lib/dentistName'
import { loadBlockedIds } from '@/lib/blocks'
import { cleanPoll, cleanPostPhotos } from '@/lib/postTopics'
import { notifyNetwork } from '@/lib/push'
import { NATIONAL_ORIGIN } from '@/config/cities'

export const MAX_COMMUNITIES_PER_DENTIST = 2
export const MAX_MEMBERS = 500
export const POSTS_PER_DAY = 20
export const REPLIES_PER_HOUR = 60
export const HIDE_AFTER_REPORTS = 3
export const ESCALATE_AFTER_HOURS = 48
const HOUR = 3600 * 1000
const DAY = 24 * HOUR

export function communitiesEnabled(): boolean {
  return process.env.COMMUNITIES_ENABLED === 'true'
}

// ── Options ──────────────────────────────────────────────────────────
export const COMMUNITY_KINDS = [
  { slug: 'study_club', label: 'Study Club' },
  { slug: 'college_batch', label: 'College Batch' },
  { slug: 'city', label: 'City Dentists' },
  { slug: 'specialty', label: 'Specialty Group' },
  { slug: 'other', label: 'Other' },
] as const
export type CommunityKind = (typeof COMMUNITY_KINDS)[number]['slug']

export const PRIVACY_OPTIONS = [
  { slug: 'open', label: 'Open', line: 'Any dentist can join. Easy to grow.' },
  { slug: 'ask', label: 'Ask To Join', line: 'Anyone can find it. You approve each dentist. Your invite link lets people straight in.' },
  { slug: 'private', label: 'Private', line: 'Hidden from search. Invite link only.' },
] as const
export type Privacy = (typeof PRIVACY_OPTIONS)[number]['slug']

export const POST_KINDS = [
  { slug: 'case', label: 'Case' },
  { slug: 'question', label: 'Question' },
  { slug: 'poll', label: 'Poll' },
  { slug: 'post', label: 'Post' },
  { slug: 'event', label: 'Event' },
] as const
export type PostKind = (typeof POST_KINDS)[number]['slug']

export type Role = 'admin' | 'moderator' | 'member' | 'pending'

export function kindLabel(k: string | null | undefined): string {
  return COMMUNITY_KINDS.find(x => x.slug === k)?.label || 'Community'
}
export function privacyLabel(p: string | null | undefined): string {
  return PRIVACY_OPTIONS.find(x => x.slug === p)?.label || 'Ask To Join'
}
export function postKindLabel(k: string | null | undefined): string {
  return POST_KINDS.find(x => x.slug === k)?.label || 'Post'
}
export function isManager(role: Role | null | undefined): boolean {
  return role === 'admin' || role === 'moderator'
}
export function isMember(role: Role | null | undefined): boolean {
  return role === 'admin' || role === 'moderator' || role === 'member'
}

// ── Types ────────────────────────────────────────────────────────────
export interface CommunityRow {
  id: string; slug: string; name: string; about: string | null; rules: string | null
  kind: CommunityKind; privacy: Privacy; city: string | null; college: string | null
  created_by: string; invite_code: string; member_count: number; post_count: number
  last_post_at: string | null; status: 'live' | 'hidden'; created_at: string
}
const COMMUNITY_COLS = 'id, slug, name, about, rules, kind, privacy, city, college, created_by, invite_code, member_count, post_count, last_post_at, status, created_at'

export interface CommunityCard {
  id: string; slug: string; name: string; about: string | null
  kind: string; kindLabel: string; privacy: Privacy; privacyLabel: string
  members: number; place: string | null; initials: string
  role: Role | null; unread: number
  /** "3 dentists you follow are in it" */
  friends: number
}

export interface Person {
  id: string; name: string; slug: string; photo: string | null; line: string; verified: boolean; student: boolean
}

export interface PostView {
  id: string; communityId: string; kind: PostKind; kindLabel: string
  title: string | null; body: string; photos: string[]; tags: string[]
  author: Person; mine: boolean; at: string
  replies: number; helpful: number; solved: boolean; pinned: boolean
  poll: { options: string[]; counts: number[]; total: number; myVote: number | null } | null
  event: { at: string; place: string | null } | null
  hidden: boolean
}

export interface ReplyView {
  id: string; body: string; author: Person; mine: boolean; at: string; helpful: boolean; hidden: boolean
  /** Changed by its author after posting (7 Dec 2026). */
  edited?: boolean
}

// ── Small helpers ────────────────────────────────────────────────────
function clean(s: unknown, max: number): string {
  return String(s ?? '').replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim().slice(0, max)
}
export function initialsOfName(name: string): string {
  return name.split(/\s+/).filter(w => /^[A-Za-z0-9]/.test(w)).map(w => w[0]).slice(0, 2).join('').toUpperCase() || 'DC'
}
function slugify(name: string): string {
  return name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'community'
}
function code(len = 8): string {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const b = randomBytes(len)
  return Array.from(b, x => abc[x % abc.length]).join('')
}
export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v)
}
/** A phone number in a post would go to every member. */
export function hasPhoneNumber(s: string): boolean {
  return /(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/.test(s)
}
export function cleanTags(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  const out: string[] = []
  for (const t of v) {
    const s = String(t ?? '').toLowerCase().replace(/[^a-z0-9 +-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24)
    if (s && !out.includes(s)) out.push(s)
    if (out.length >= 3) break
  }
  return out
}
export function inviteUrl(c: { slug: string; invite_code: string }): string {
  return `${NATIONAL_ORIGIN}/c/${c.slug}?i=${c.invite_code}`
}

function toPerson(d: any): Person {
  const student = d?.account_type === 'student'
  const spec = student ? (d?.student_course || 'Dental Student') : (Array.isArray(d?.specialties) && d.specialties.length ? String(d.specialties[0]) : 'Dentist')
  const place = student ? (d?.college || null) : cityNameOf(d?.city)
  return {
    id: d?.id || '', name: drName(d?.name, 'Dentist'), slug: d?.slug || '', photo: d?.profile_photo || null,
    line: [spec, place].filter(Boolean).join(' · '), verified: !!d?.verified_at, student,
  }
}
const PERSON_COLS = 'id, name, slug, profile_photo, specialties, city, verified_at, account_type, student_course, college'

async function people(db: SupabaseClient, ids: string[]): Promise<Map<string, Person>> {
  const uniq = Array.from(new Set(ids.filter(Boolean)))
  const out = new Map<string, Person>()
  for (let i = 0; i < uniq.length; i += 200) {
    let res: { data: any[] | null; error: any } = await db.from('dentists').select(PERSON_COLS).in('id', uniq.slice(i, i + 200))
    // Before the student SQL ran on some copy of the DB: fall back.
    if (res.error && isMissingColumnError(res.error)) res = await db.from('dentists').select('id, name, slug, profile_photo, specialties, city').in('id', uniq.slice(i, i + 200))
    for (const d of res.data || []) out.set(d.id, toPerson(d))
  }
  return out
}
const unknownPerson = (id: string): Person => ({ id, name: 'Dentist', slug: '', photo: null, line: '', verified: false, student: false })

// ── Reading communities ─────────────────────────────────────────────
export async function loadCommunity(slugOrId: string, db: SupabaseClient = adminDb()): Promise<CommunityRow | null> {
  const col = isUuid(slugOrId) ? 'id' : 'slug'
  const { data, error } = await db.from('communities').select(COMMUNITY_COLS).eq(col, slugOrId).maybeSingle()
  if (error || !data) return null
  return data as CommunityRow
}

export async function roleIn(communityId: string, dentistId: string | null | undefined, db: SupabaseClient = adminDb()): Promise<Role | null> {
  if (!dentistId) return null
  const { data } = await db.from('community_members').select('role').eq('community_id', communityId).eq('dentist_id', dentistId).maybeSingle()
  return ((data as any)?.role as Role) || null
}

function toCard(c: CommunityRow, role: Role | null, unread = 0, friends = 0): CommunityCard {
  return {
    id: c.id, slug: c.slug, name: c.name, about: c.about, kind: c.kind, kindLabel: kindLabel(c.kind),
    privacy: c.privacy, privacyLabel: privacyLabel(c.privacy), members: c.member_count,
    place: c.college || cityNameOf(c.city) || null, initials: initialsOfName(c.name), role, unread, friends,
  }
}

/** The tables exist (SQL run)? */
export async function communitiesReady(db: SupabaseClient = adminDb()): Promise<boolean> {
  const { error } = await db.from('communities').select('id', { head: true, count: 'exact' }).limit(1)
  return !error
}

export async function myCommunities(dentistId: string, db: SupabaseClient = adminDb()): Promise<CommunityCard[]> {
  const { data: mem, error } = await db.from('community_members').select('community_id, role, last_seen_at').eq('dentist_id', dentistId).limit(200)
  if (error || !mem?.length) return []
  const ids = (mem as any[]).map(m => m.community_id)
  const { data: cs } = await db.from('communities').select(COMMUNITY_COLS).in('id', ids).eq('status', 'live')
  const rows = (cs || []) as CommunityRow[]
  const memBy = new Map((mem as any[]).map(m => [m.community_id, m]))
  const cards = await Promise.all(rows.map(async c => {
    const m = memBy.get(c.id)
    let unread = 0
    if (isMember(m.role) && c.last_post_at && new Date(c.last_post_at) > new Date(m.last_seen_at)) {
      const { count } = await db.from('community_posts').select('id', { count: 'exact', head: true })
        .eq('community_id', c.id).eq('status', 'live').neq('dentist_id', dentistId).gt('created_at', m.last_seen_at)
      unread = count ?? 0
    }
    return toCard(c, m.role, unread)
  }))
  return cards.sort((a, b) => b.unread - a.unread || b.members - a.members)
}

/** Open and Ask To Join communities this dentist isn't in, nearest first. */
export async function suggestedCommunities(viewer: { id: string; city: string | null } | null, q: string | null, db: SupabaseClient = adminDb()): Promise<CommunityCard[]> {
  let query = db.from('communities').select(COMMUNITY_COLS).eq('status', 'live').in('privacy', ['open', 'ask'])
  const term = (q || '').replace(/[%_,()]/g, ' ').trim().slice(0, 60)
  if (term) query = query.or(`name.ilike.%${term}%,college.ilike.%${term}%,about.ilike.%${term}%`)
  const { data, error } = await query.order('member_count', { ascending: false }).limit(60)
  if (error) return []
  let rows = (data || []) as CommunityRow[]
  let mine = new Set<string>()
  let following = new Set<string>()
  let college: string | null = null
  if (viewer) {
    const [{ data: mem }, { data: fol }, { data: me }] = await Promise.all([
      db.from('community_members').select('community_id').eq('dentist_id', viewer.id).limit(200),
      db.from('dentist_follows').select('following_id').eq('follower_id', viewer.id).limit(1000),
      db.from('dentists').select('college').eq('id', viewer.id).maybeSingle(),
    ])
    mine = new Set(((mem || []) as any[]).map(m => m.community_id))
    following = new Set(((fol || []) as any[]).map(f => f.following_id))
    college = ((me as any)?.college || '').toLowerCase().trim() || null
    rows = rows.filter(c => !mine.has(c.id))
  }
  // Dentists you follow inside each community.
  const friends = new Map<string, number>()
  if (following.size && rows.length) {
    const { data: fm } = await db.from('community_members').select('community_id, dentist_id')
      .in('community_id', rows.map(c => c.id)).in('dentist_id', Array.from(following).slice(0, 300)).neq('role', 'pending').limit(1000)
    for (const r of (fm || []) as any[]) friends.set(r.community_id, (friends.get(r.community_id) || 0) + 1)
  }
  const score = (c: CommunityRow) =>
    (viewer?.city && c.city === viewer.city ? 50 : 0) + (college && (c.college || '').toLowerCase().includes(college) ? 80 : 0)
    + (friends.get(c.id) || 0) * 10 + Math.log10(1 + c.member_count) * 5
  return rows.sort((a, b) => score(b) - score(a)).slice(0, 20).map(c => toCard(c, null, 0, friends.get(c.id) || 0))
}

// ── Starting a community ────────────────────────────────────────────
export async function canStart(dentistId: string, db: SupabaseClient = adminDb()): Promise<{ ok: boolean; reason: string | null }> {
  let { data: d, error } = await db.from('dentists').select('verified_at, account_type, is_active').eq('id', dentistId).maybeSingle()
  if (error && isMissingColumnError(error)) ({ data: d, error } = await db.from('dentists').select('is_active').eq('id', dentistId).maybeSingle())
  if (!d || (d as any).is_active === false) return { ok: false, reason: 'Your profile is not active.' }
  if ((d as any).account_type === 'student') return { ok: false, reason: 'Students can join communities. Starting one needs a verified dentist profile.' }
  if (!(d as any).verified_at) return { ok: false, reason: 'Only verified dentists can start a community. Ask for your State Dental Council check on your profile, then come back.' }
  const { count } = await db.from('communities').select('id', { count: 'exact', head: true }).eq('created_by', dentistId).eq('status', 'live')
  if ((count ?? 0) >= MAX_COMMUNITIES_PER_DENTIST) return { ok: false, reason: `You already run ${MAX_COMMUNITIES_PER_DENTIST} communities, the most for now.` }
  return { ok: true, reason: null }
}

export interface CommunityInput {
  name: string; about: string | null; rules: string | null; kind: CommunityKind; privacy: Privacy; city: string | null; college: string | null
}

export function readCommunityInput(b: any): { ok: true; value: CommunityInput } | { ok: false; error: string } {
  const name = clean(b?.name, 60)
  if (name.length < 4) return { ok: false, error: 'Give the community a name (at least 4 letters).' }
  const kind = COMMUNITY_KINDS.some(k => k.slug === b?.kind) ? b.kind as CommunityKind : 'study_club'
  const privacy = PRIVACY_OPTIONS.some(p => p.slug === b?.privacy) ? b.privacy as Privacy : 'ask'
  const about = clean(b?.about, 600) || null
  const rules = clean(b?.rules, 600) || null
  if (hasPhoneNumber(`${name} ${about || ''} ${rules || ''}`)) return { ok: false, error: 'Please remove the phone number. Members can message each other on DentistIn.' }
  const city = typeof b?.city === 'string' && /^[a-z-]{2,40}$/.test(b.city) ? b.city : null
  const college = clean(b?.college, 120) || null
  return { ok: true, value: { name, about, rules, kind, privacy, city, college } }
}

export const DEFAULT_RULES = 'No patient names, faces or phone numbers. No selling without the admin\'s OK. Be kind about other dentists\' work.'

export async function createCommunity(dentistId: string, v: CommunityInput, db: SupabaseClient = adminDb()): Promise<{ ok: true; community: CommunityRow } | { ok: false; error: string; status: number }> {
  const gate = await canStart(dentistId, db)
  if (!gate.ok) return { ok: false, error: gate.reason || 'Not allowed.', status: 403 }
  const base = slugify(v.name)
  for (let attempt = 0; attempt < 4; attempt++) {
    const slug = attempt === 0 ? base : `${base}-${code(4).toLowerCase()}`
    const { data, error } = await db.from('communities').insert({
      slug, name: v.name, about: v.about, rules: v.rules || DEFAULT_RULES, kind: v.kind, privacy: v.privacy,
      city: v.city, college: v.college, created_by: dentistId, invite_code: code(8), member_count: 1,
    }).select(COMMUNITY_COLS).single()
    if (error) {
      if ((error as any).code === '23505') continue // slug or code taken
      if (isMissingColumnError(error)) return { ok: false, error: 'Communities open soon.', status: 503 }
      return { ok: false, error: 'Could not create the community. Please try again.', status: 500 }
    }
    await db.from('community_members').insert({ community_id: data.id, dentist_id: dentistId, role: 'admin' })
    return { ok: true, community: data as CommunityRow }
  }
  return { ok: false, error: 'That name is taken. Try a slightly different name.', status: 409 }
}

export async function updateCommunity(c: CommunityRow, v: CommunityInput, db: SupabaseClient = adminDb()): Promise<boolean> {
  const { error } = await db.from('communities').update({
    name: v.name, about: v.about, rules: v.rules || DEFAULT_RULES, kind: v.kind, privacy: v.privacy,
    city: v.city, college: v.college, updated_at: new Date().toISOString(),
  }).eq('id', c.id)
  return !error
}

async function recountMembers(db: SupabaseClient, communityId: string): Promise<number> {
  const { count } = await db.from('community_members').select('dentist_id', { count: 'exact', head: true })
    .eq('community_id', communityId).neq('role', 'pending')
  await db.from('communities').update({ member_count: count ?? 0 }).eq('id', communityId)
  return count ?? 0
}

// ── Joining and leaving ─────────────────────────────────────────────
export type JoinResult = { ok: true; state: 'joined' | 'pending' | 'already' } | { ok: false; error: string; status: number }

export async function joinCommunity(c: CommunityRow, dentistId: string, inviteCode: string | null, db: SupabaseClient = adminDb()): Promise<JoinResult> {
  if (c.status !== 'live') return { ok: false, error: 'This community is closed.', status: 404 }
  const role = await roleIn(c.id, dentistId, db)
  if (isMember(role)) return { ok: true, state: 'already' }
  const viaLink = !!inviteCode && inviteCode === c.invite_code
  if (c.privacy === 'private' && !viaLink) return { ok: false, error: 'This community is private. Ask the admin for the invite link.', status: 403 }
  const { blocked } = await blockedByAdmins(db, c.id, dentistId)
  if (blocked) return { ok: false, error: 'You can\'t join this community.', status: 403 }
  if (c.member_count >= MAX_MEMBERS) return { ok: false, error: `This community is full (${MAX_MEMBERS} members). Ask the admin.`, status: 409 }
  const direct = c.privacy === 'open' || viaLink
  if (role === 'pending' && !direct) return { ok: true, state: 'pending' }
  const { error } = await db.from('community_members').upsert({
    community_id: c.id, dentist_id: dentistId, role: direct ? 'member' : 'pending', via_link: viaLink,
    joined_at: new Date().toISOString(), last_seen_at: new Date(Date.now() - 30 * DAY).toISOString(),
  }, { onConflict: 'community_id,dentist_id' })
  if (error) return { ok: false, error: 'Could not join. Please try again.', status: 500 }
  if (direct) { await recountMembers(db, c.id); return { ok: true, state: 'joined' } }
  // Ask To Join: tell the admins and moderators.
  const who = (await people(db, [dentistId])).get(dentistId)
  const managers = await managerIds(db, c.id)
  await Promise.allSettled(managers.map(id => notifyNetwork(id, {
    title: `${who?.name || 'A dentist'} asked to join`, body: `${c.name}: approve or decline in Manage.`, url: `/c/${c.slug}/manage`, tag: `community-join-${c.id}`,
  })))
  return { ok: true, state: 'pending' }
}

async function managerIds(db: SupabaseClient, communityId: string): Promise<string[]> {
  const { data } = await db.from('community_members').select('dentist_id').eq('community_id', communityId).in('role', ['admin', 'moderator']).limit(10)
  return ((data || []) as any[]).map(r => r.dentist_id)
}

/** An admin or moderator blocked this dentist (or the other way round): keep them apart. */
async function blockedByAdmins(db: SupabaseClient, communityId: string, dentistId: string): Promise<{ blocked: boolean }> {
  const managers = await managerIds(db, communityId)
  if (!managers.length) return { blocked: false }
  const { data } = await db.from('dentist_blocks').select('blocker_id').eq('blocked_id', dentistId).in('blocker_id', managers).limit(1)
  return { blocked: !!(data || []).length }
}

export async function leaveCommunity(c: CommunityRow, dentistId: string, db: SupabaseClient = adminDb()): Promise<{ ok: boolean; error?: string }> {
  const role = await roleIn(c.id, dentistId, db)
  if (!role) return { ok: true }
  if (role === 'admin') {
    const { count } = await db.from('community_members').select('dentist_id', { count: 'exact', head: true }).eq('community_id', c.id).eq('role', 'admin')
    if ((count ?? 0) <= 1) return { ok: false, error: 'You are the only admin. Make another member admin first.' }
  }
  await db.from('community_members').delete().eq('community_id', c.id).eq('dentist_id', dentistId)
  await recountMembers(db, c.id)
  return { ok: true }
}

export async function markSeen(communityId: string, dentistId: string, db: SupabaseClient = adminDb()): Promise<void> {
  await db.from('community_members').update({ last_seen_at: new Date().toISOString() })
    .eq('community_id', communityId).eq('dentist_id', dentistId).neq('role', 'pending')
}

// ── Posts ────────────────────────────────────────────────────────────
const POST_COLS = 'id, community_id, dentist_id, kind, title, body, photos, poll_options, tags, solved, pinned, event_at, event_place, status, reply_count, helpful_count, created_at'

export interface FeedFilter {
  tab: 'posts' | 'library' | 'events'
  q?: string | null
  tag?: string | null
  solved?: boolean
}

export async function loadFeed(c: CommunityRow, viewerId: string, viewerRole: Role | null, f: FeedFilter, db: SupabaseClient = adminDb()): Promise<{ posts: PostView[]; tags: Array<{ tag: string; count: number }>; total: number }> {
  const manager = isManager(viewerRole)
  let query = db.from('community_posts').select(POST_COLS, { count: 'exact' }).eq('community_id', c.id)
  query = manager ? query.in('status', ['live', 'hidden']) : query.eq('status', 'live')
  if (f.tab === 'library') query = query.in('kind', ['case', 'question'])
  if (f.tab === 'events') query = query.eq('kind', 'event')
  if (f.solved) query = query.eq('solved', true)
  if (f.tag) query = query.contains('tags', [f.tag])
  const term = (f.q || '').replace(/[%_,()]/g, ' ').trim().slice(0, 60)
  if (term) query = query.or(`title.ilike.%${term}%,body.ilike.%${term}%`)
  query = f.tab === 'events'
    ? query.order('event_at', { ascending: false })
    : f.tab === 'posts' ? query.order('pinned', { ascending: false }).order('created_at', { ascending: false }) : query.order('created_at', { ascending: false })
  const { data, count, error } = await query.limit(f.tab === 'library' ? 100 : 50)
  if (error) return { posts: [], tags: [], total: 0 }
  const blocked = await loadBlockedIds(db, viewerId)
  const rows = ((data || []) as any[]).filter(p => !blocked.has(p.dentist_id))
  const posts = await toPostViews(db, rows, viewerId)

  let tags: Array<{ tag: string; count: number }> = []
  if (f.tab === 'library') {
    const { data: t } = await db.from('community_posts').select('tags').eq('community_id', c.id).eq('status', 'live').in('kind', ['case', 'question']).order('created_at', { ascending: false }).limit(300)
    const m = new Map<string, number>()
    for (const r of (t || []) as any[]) for (const tag of r.tags || []) m.set(tag, (m.get(tag) || 0) + 1)
    tags = Array.from(m, ([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count).slice(0, 8)
  }
  return { posts, tags, total: Math.max(0, (count ?? rows.length) - (((data || []) as any[]).length - rows.length)) }
}

async function toPostViews(db: SupabaseClient, rows: any[], viewerId: string): Promise<PostView[]> {
  const who = await people(db, rows.map(r => r.dentist_id))
  const pollIds = rows.filter(r => Array.isArray(r.poll_options) && r.poll_options.length).map(r => r.id)
  const votes = new Map<string, number[]>()
  const mine = new Map<string, number>()
  if (pollIds.length) {
    const { data: v } = await db.from('community_poll_votes').select('post_id, dentist_id, option_index').in('post_id', pollIds).limit(5000)
    for (const r of (v || []) as any[]) {
      const arr = votes.get(r.post_id) || [0, 0, 0, 0]
      arr[r.option_index] = (arr[r.option_index] || 0) + 1
      votes.set(r.post_id, arr)
      if (r.dentist_id === viewerId) mine.set(r.post_id, r.option_index)
    }
  }
  return rows.map(r => {
    const opts: string[] = Array.isArray(r.poll_options) ? r.poll_options : []
    const counts = opts.map((_, i) => (votes.get(r.id) || [])[i] || 0)
    return {
      id: r.id, communityId: r.community_id, kind: r.kind, kindLabel: postKindLabel(r.kind),
      title: r.title || null, body: r.body, photos: r.photos || [], tags: r.tags || [],
      author: who.get(r.dentist_id) || unknownPerson(r.dentist_id), mine: r.dentist_id === viewerId, at: r.created_at,
      replies: r.reply_count || 0, helpful: r.helpful_count || 0, solved: !!r.solved, pinned: !!r.pinned,
      poll: opts.length ? { options: opts, counts, total: counts.reduce((a, b) => a + b, 0), myVote: mine.has(r.id) ? mine.get(r.id)! : null } : null,
      event: r.kind === 'event' && r.event_at ? { at: r.event_at, place: r.event_place || null } : null,
      hidden: r.status !== 'live',
    }
  })
}

export interface PostInput {
  kind: PostKind; title: string | null; body: string; photos: string[]; poll: string[] | null; tags: string[]
  consent: boolean; eventAt: string | null; eventPlace: string | null
}

export function readPostInput(b: any): { ok: true; value: PostInput } | { ok: false; error: string } {
  const kind = POST_KINDS.some(k => k.slug === b?.kind) ? b.kind as PostKind : 'post'
  const title = clean(b?.title, 120) || null
  const body = String(b?.body ?? '').replace(/\r\n/g, '\n').trim().slice(0, 3000)
  if (body.length < 10) return { ok: false, error: 'Write a little more (at least 10 characters).' }
  if (hasPhoneNumber(`${title || ''} ${body}`)) return { ok: false, error: 'Please remove the phone number. No patient or personal numbers in posts.' }
  const photos = cleanPostPhotos(b?.photos)
  const consent = b?.consent === true
  if (photos.length && !consent) return { ok: false, error: 'Tick the patient consent box to share clinical photos.' }
  let poll: string[] | null = null
  if (kind === 'poll') {
    const p = cleanPoll(b?.poll)
    if (p === 'bad' || !p) return { ok: false, error: 'A poll needs 2 to 4 different choices, each under 60 characters.' }
    poll = p
  }
  if ((kind === 'case' || kind === 'question') && !title) return { ok: false, error: 'Add a short title so others can find it later.' }
  let eventAt: string | null = null
  let eventPlace: string | null = null
  if (kind === 'event') {
    const t = Date.parse(String(b?.eventAt || ''))
    if (!Number.isFinite(t)) return { ok: false, error: 'Pick the date and time of the event.' }
    eventAt = new Date(t).toISOString()
    eventPlace = clean(b?.eventPlace, 120) || null
    if (!title) return { ok: false, error: 'Give the event a title.' }
  }
  return { ok: true, value: { kind, title, body, photos, poll, tags: cleanTags(b?.tags), consent, eventAt, eventPlace } }
}

export async function createPost(c: CommunityRow, dentistId: string, role: Role | null, v: PostInput, db: SupabaseClient = adminDb()): Promise<{ ok: true; id: string } | { ok: false; error: string; status: number }> {
  if (!isMember(role)) return { ok: false, error: 'Join the community to post.', status: 403 }
  if (v.kind === 'event' && !isManager(role)) return { ok: false, error: 'Only the admin and moderators can post events.', status: 403 }
  const since = new Date(Date.now() - DAY).toISOString()
  const { count } = await db.from('community_posts').select('id', { count: 'exact', head: true }).eq('dentist_id', dentistId).gte('created_at', since)
  if ((count ?? 0) >= POSTS_PER_DAY) return { ok: false, error: 'You have posted a lot today. Please try again tomorrow.', status: 429 }
  const { data, error } = await db.from('community_posts').insert({
    community_id: c.id, dentist_id: dentistId, kind: v.kind, title: v.title, body: v.body, photos: v.photos,
    poll_options: v.poll, tags: v.tags, patient_consent: v.consent, event_at: v.eventAt, event_place: v.eventPlace,
  }).select('id, created_at').single()
  if (error || !data) return { ok: false, error: 'Could not post. Please try again.', status: 500 }
  const { count: posts } = await db.from('community_posts').select('id', { count: 'exact', head: true }).eq('community_id', c.id).eq('status', 'live')
  await db.from('communities').update({ post_count: posts ?? 0, last_post_at: data.created_at }).eq('id', c.id)
  await markSeen(c.id, dentistId, db)
  return { ok: true, id: data.id }
}

export async function loadPost(postId: string, db: SupabaseClient = adminDb()): Promise<any | null> {
  if (!isUuid(postId)) return null
  const { data } = await db.from('community_posts').select(POST_COLS).eq('id', postId).maybeSingle()
  return data || null
}

export async function postWithReplies(post: any, viewerId: string, role: Role | null, db: SupabaseClient = adminDb()): Promise<{ post: PostView; replies: ReplyView[] }> {
  const manager = isManager(role)
  const [pv] = await toPostViews(db, [post], viewerId)
  const q = (cols: string) => {
    const base = db.from('community_replies').select(cols).eq('post_id', post.id)
    return (manager ? base.in('status', ['live', 'hidden']) : base.eq('status', 'live'))
      .order('helpful', { ascending: false }).order('created_at', { ascending: true }).limit(300)
  }
  // edited_at (edit-delete SQL, 7 Dec 2026): read without it until it runs.
  const withEdit = await q('id, dentist_id, body, helpful, status, created_at, edited_at')
  const data = withEdit.error ? (await q('id, dentist_id, body, helpful, status, created_at')).data : withEdit.data
  const blocked = await loadBlockedIds(db, viewerId)
  const rows = ((data || []) as any[]).filter(r => !blocked.has(r.dentist_id))
  const who = await people(db, rows.map(r => r.dentist_id))
  return {
    post: pv,
    replies: rows.map(r => ({ id: r.id, body: r.body, author: who.get(r.dentist_id) || unknownPerson(r.dentist_id), mine: r.dentist_id === viewerId, at: r.created_at, helpful: !!r.helpful, hidden: r.status !== 'live', edited: !!r.edited_at })),
  }
}

async function recountReplies(db: SupabaseClient, postId: string): Promise<void> {
  const [{ count: replies }, { count: helpful }] = await Promise.all([
    db.from('community_replies').select('id', { count: 'exact', head: true }).eq('post_id', postId).eq('status', 'live'),
    db.from('community_replies').select('id', { count: 'exact', head: true }).eq('post_id', postId).eq('status', 'live').eq('helpful', true),
  ])
  await db.from('community_posts').update({ reply_count: replies ?? 0, helpful_count: helpful ?? 0 }).eq('id', postId)
}

export async function addReply(c: CommunityRow, post: any, dentistId: string, role: Role | null, bodyRaw: unknown, db: SupabaseClient = adminDb()): Promise<{ ok: true; id: string } | { ok: false; error: string; status: number }> {
  if (!isMember(role)) return { ok: false, error: 'Join the community to reply.', status: 403 }
  if (post.status !== 'live') return { ok: false, error: 'This post is closed.', status: 403 }
  const body = String(bodyRaw ?? '').replace(/\r\n/g, '\n').trim().slice(0, 2000)
  if (body.length < 2) return { ok: false, error: 'Write your reply first.', status: 400 }
  if (hasPhoneNumber(body)) return { ok: false, error: 'Please remove the phone number. Use a private message instead.', status: 400 }
  const blocked = await loadBlockedIds(db, dentistId)
  if (blocked.has(post.dentist_id)) return { ok: false, error: 'You can\'t reply to this post.', status: 403 }
  const since = new Date(Date.now() - HOUR).toISOString()
  const { count } = await db.from('community_replies').select('id', { count: 'exact', head: true }).eq('dentist_id', dentistId).gte('created_at', since)
  if ((count ?? 0) >= REPLIES_PER_HOUR) return { ok: false, error: 'Slow down a little. Try again in a few minutes.', status: 429 }
  const { data, error } = await db.from('community_replies').insert({ post_id: post.id, community_id: c.id, dentist_id: dentistId, body }).select('id').single()
  if (error || !data) return { ok: false, error: 'Could not reply. Please try again.', status: 500 }
  await recountReplies(db, post.id)
  if (post.dentist_id !== dentistId) {
    const who = (await people(db, [dentistId])).get(dentistId)
    await notifyNetwork(post.dentist_id, {
      title: `${who?.name || 'A dentist'} replied in ${c.name}`,
      body: clip(body, 110), url: `/c/${c.slug}/p/${post.id}`, tag: `community-post-${post.id}`,
    }).catch(() => false)
  }
  return { ok: true, id: data.id }
}

function clip(s: string, n: number): string {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t
}

/** The post's author marks (or unmarks) a reply as helpful. */
export async function setHelpful(post: any, replyId: string, dentistId: string, helpful: boolean, db: SupabaseClient = adminDb()): Promise<{ ok: boolean; error?: string }> {
  if (post.dentist_id !== dentistId) return { ok: false, error: 'Only the person who posted can mark replies helpful.' }
  const { data: r } = await db.from('community_replies').select('id, dentist_id, post_id').eq('id', replyId).maybeSingle()
  if (!r || (r as any).post_id !== post.id) return { ok: false, error: 'Reply not found.' }
  if ((r as any).dentist_id === dentistId) return { ok: false, error: 'You can\'t mark your own reply.' }
  await db.from('community_replies').update({ helpful }).eq('id', replyId)
  await recountReplies(db, post.id)
  return { ok: true }
}

export async function vote(post: any, dentistId: string, role: Role | null, option: number, db: SupabaseClient = adminDb()): Promise<{ ok: boolean; error?: string }> {
  if (!isMember(role)) return { ok: false, error: 'Join the community to vote.' }
  const opts: string[] = Array.isArray(post.poll_options) ? post.poll_options : []
  if (!Number.isInteger(option) || option < 0 || option >= opts.length) return { ok: false, error: 'Pick one of the choices.' }
  const { error } = await db.from('community_poll_votes').upsert({ post_id: post.id, dentist_id: dentistId, option_index: option }, { onConflict: 'post_id,dentist_id' })
  return error ? { ok: false, error: 'Could not save your vote.' } : { ok: true }
}

/** Author: solve / delete. Managers: pin / delete / hide / restore. */
export async function updatePost(c: CommunityRow, post: any, dentistId: string, role: Role | null, action: string, db: SupabaseClient = adminDb()): Promise<{ ok: boolean; error?: string }> {
  const author = post.dentist_id === dentistId
  const manager = isManager(role)
  const now = new Date().toISOString()
  let patch: Record<string, unknown> | null = null
  if (action === 'solve' && author) patch = { solved: true }
  else if (action === 'unsolve' && author) patch = { solved: false }
  else if (action === 'pin' && manager) patch = { pinned: true }
  else if (action === 'unpin' && manager) patch = { pinned: false }
  else if (action === 'delete' && (author || manager)) patch = { status: 'removed' }
  else if (action === 'restore' && manager) patch = { status: 'live', report_count: 0 }
  if (!patch) return { ok: false, error: 'Not allowed.' }
  await db.from('community_posts').update({ ...patch, updated_at: now }).eq('id', post.id)
  if (action === 'delete' || action === 'restore') {
    await db.from('community_reports').update({ resolved_at: now, resolution: action === 'delete' ? 'removed' : 'kept' }).eq('post_id', post.id).is('resolved_at', null)
    const { count } = await db.from('community_posts').select('id', { count: 'exact', head: true }).eq('community_id', c.id).eq('status', 'live')
    await db.from('communities').update({ post_count: count ?? 0 }).eq('id', c.id)
  }
  return { ok: true }
}

export async function deleteReply(c: CommunityRow, replyId: string, dentistId: string, role: Role | null, db: SupabaseClient = adminDb()): Promise<{ ok: boolean; error?: string }> {
  const { data: r } = await db.from('community_replies').select('id, post_id, dentist_id, community_id').eq('id', replyId).maybeSingle()
  if (!r || (r as any).community_id !== c.id) return { ok: false, error: 'Reply not found.' }
  if ((r as any).dentist_id !== dentistId && !isManager(role)) return { ok: false, error: 'Not allowed.' }
  await db.from('community_replies').update({ status: 'removed' }).eq('id', replyId)
  await db.from('community_reports').update({ resolved_at: new Date().toISOString(), resolution: 'removed' }).eq('reply_id', replyId).is('resolved_at', null)
  await recountReplies(db, (r as any).post_id)
  return { ok: true }
}

// ── Reports ──────────────────────────────────────────────────────────
export async function report(c: CommunityRow, target: { postId?: string | null; replyId?: string | null }, dentistId: string, role: Role | null, reasonRaw: unknown, db: SupabaseClient = adminDb()): Promise<{ ok: boolean; error?: string }> {
  if (!isMember(role)) return { ok: false, error: 'Join the community to report.' }
  const reason = clean(reasonRaw, 300) || 'Not specified'
  const table = target.replyId ? 'community_replies' : 'community_posts'
  const id = target.replyId || target.postId
  if (!isUuid(id)) return { ok: false, error: 'Not found.' }
  const { data: row } = await db.from(table).select('id, community_id, dentist_id').eq('id', id).maybeSingle()
  if (!row || (row as any).community_id !== c.id) return { ok: false, error: 'Not found.' }
  if ((row as any).dentist_id === dentistId) return { ok: false, error: 'You can delete your own post instead.' }
  const { error } = await db.from('community_reports').insert({
    community_id: c.id, post_id: target.replyId ? null : id, reply_id: target.replyId ? id : null, reporter_id: dentistId, reason,
  })
  if (error && (error as any).code !== '23505') return { ok: false, error: 'Could not send the report.' }
  if (error) return { ok: true } // already reported by this dentist
  const col = target.replyId ? 'reply_id' : 'post_id'
  const { count } = await db.from('community_reports').select('id', { count: 'exact', head: true }).eq(col, id).is('resolved_at', null)
  await db.from(table).update({ report_count: count ?? 1 }).eq('id', id)
  // Third report: hidden until the admin decides (removed stays removed).
  if ((count ?? 0) >= HIDE_AFTER_REPORTS) await db.from(table).update({ status: 'hidden' }).eq('id', id).eq('status', 'live')
  const managers = await managerIds(db, c.id)
  await Promise.allSettled(managers.map(m => notifyNetwork(m, {
    title: `A ${target.replyId ? 'reply' : 'post'} was reported in ${c.name}`, body: 'Open Manage to keep or remove it.', url: `/c/${c.slug}/manage`, tag: `community-report-${c.id}`,
  })))
  return { ok: true }
}

export interface OpenReport {
  id: string; kind: 'post' | 'reply'; targetId: string; postId: string; text: string; author: Person; reasons: string[]; count: number; hidden: boolean; oldestAt: string
}

export async function openReports(communityId: string, db: SupabaseClient = adminDb()): Promise<OpenReport[]> {
  const { data } = await db.from('community_reports').select('id, post_id, reply_id, reason, created_at').eq('community_id', communityId).is('resolved_at', null).order('created_at').limit(300)
  return groupReports(db, (data || []) as any[])
}

async function groupReports(db: SupabaseClient, rows: any[]): Promise<OpenReport[]> {
  const groups = new Map<string, any[]>()
  for (const r of rows) {
    const k = r.reply_id ? `r:${r.reply_id}` : `p:${r.post_id}`
    groups.set(k, [...(groups.get(k) || []), r])
  }
  const postIds = rows.filter(r => !r.reply_id).map(r => r.post_id)
  const replyIds = rows.filter(r => r.reply_id).map(r => r.reply_id)
  const [{ data: ps }, { data: rs }] = await Promise.all([
    postIds.length ? db.from('community_posts').select('id, dentist_id, title, body, status').in('id', postIds) : Promise.resolve({ data: [] as any[] }),
    replyIds.length ? db.from('community_replies').select('id, post_id, dentist_id, body, status').in('id', replyIds) : Promise.resolve({ data: [] as any[] }),
  ])
  const pm = new Map(((ps || []) as any[]).map(p => [p.id, p]))
  const rm = new Map(((rs || []) as any[]).map(r => [r.id, r]))
  const who = await people(db, [...((ps || []) as any[]).map(p => p.dentist_id), ...((rs || []) as any[]).map(r => r.dentist_id)])
  const out: OpenReport[] = []
  for (const [k, list] of groups) {
    const isReply = k.startsWith('r:')
    const t = isReply ? rm.get(list[0].reply_id) : pm.get(list[0].post_id)
    if (!t) continue
    out.push({
      id: list[0].id, kind: isReply ? 'reply' : 'post', targetId: t.id, postId: isReply ? t.post_id : t.id,
      text: clip([t.title, t.body].filter(Boolean).join(': '), 200), author: who.get(t.dentist_id) || unknownPerson(t.dentist_id),
      reasons: Array.from(new Set(list.map(r => r.reason))).slice(0, 3), count: list.length, hidden: t.status !== 'live', oldestAt: list[0].created_at,
    })
  }
  return out
}

/** Admin/moderator decides: remove it, keep it, or remove it and its author. */
export async function resolveReport(c: CommunityRow, rep: { kind: 'post' | 'reply'; targetId: string }, decision: 'remove' | 'keep' | 'remove_member', actorId: string, actorRole: Role | null, db: SupabaseClient = adminDb()): Promise<{ ok: boolean; error?: string }> {
  if (!isManager(actorRole)) return { ok: false, error: 'Only the admin and moderators can do this.' }
  const table = rep.kind === 'reply' ? 'community_replies' : 'community_posts'
  const { data: t } = await db.from(table).select('id, community_id, dentist_id, post_id').eq('id', rep.targetId).maybeSingle()
  if (!t || (t as any).community_id !== c.id) return { ok: false, error: 'Not found.' }
  const now = new Date().toISOString()
  const col = rep.kind === 'reply' ? 'reply_id' : 'post_id'
  if (decision === 'keep') {
    await db.from(table).update({ status: 'live', report_count: 0 }).eq('id', rep.targetId)
    await db.from('community_reports').update({ resolved_at: now, resolution: 'kept' }).eq(col, rep.targetId).is('resolved_at', null)
  } else {
    await db.from(table).update({ status: 'removed' }).eq('id', rep.targetId)
    await db.from('community_reports').update({ resolved_at: now, resolution: decision === 'remove' ? 'removed' : 'member_removed' }).eq(col, rep.targetId).is('resolved_at', null)
    if (decision === 'remove_member') {
      const res = await memberAction(c, (t as any).dentist_id, 'remove', actorId, actorRole, db)
      if (!res.ok) return res
    }
  }
  if (rep.kind === 'reply') await recountReplies(db, (t as any).post_id)
  else {
    const { count } = await db.from('community_posts').select('id', { count: 'exact', head: true }).eq('community_id', c.id).eq('status', 'live')
    await db.from('communities').update({ post_count: count ?? 0 }).eq('id', c.id)
  }
  return { ok: true }
}

// ── Members (manage) ────────────────────────────────────────────────
export interface MemberView { person: Person; role: Role; joinedAt: string; viaLink: boolean }

export async function loadMembers(communityId: string, roles: Role[], db: SupabaseClient = adminDb(), limit = 500): Promise<MemberView[]> {
  const { data } = await db.from('community_members').select('dentist_id, role, joined_at, via_link').eq('community_id', communityId).in('role', roles)
    .order('joined_at', { ascending: true }).limit(limit)
  const rows = (data || []) as any[]
  const who = await people(db, rows.map(r => r.dentist_id))
  const order: Record<string, number> = { admin: 0, moderator: 1, member: 2, pending: 3 }
  return rows.map(r => ({ person: who.get(r.dentist_id) || unknownPerson(r.dentist_id), role: r.role, joinedAt: r.joined_at, viaLink: !!r.via_link }))
    .sort((a, b) => order[a.role] - order[b.role])
}

export type MemberActionKind = 'approve' | 'decline' | 'make_moderator' | 'make_member' | 'make_admin' | 'remove'

export async function memberAction(c: CommunityRow, targetId: string, action: MemberActionKind, actorId: string, actorRole: Role | null, db: SupabaseClient = adminDb()): Promise<{ ok: boolean; error?: string }> {
  if (!isManager(actorRole)) return { ok: false, error: 'Only the admin and moderators can do this.' }
  const target = await roleIn(c.id, targetId, db)
  if (!target) return { ok: false, error: 'Member not found.' }
  if (targetId === actorId) return { ok: false, error: 'Use Leave Community for yourself.' }
  const adminOnly = action === 'make_moderator' || action === 'make_member' || action === 'make_admin'
  if (adminOnly && actorRole !== 'admin') return { ok: false, error: 'Only the admin can change roles.' }
  if ((target === 'admin' || target === 'moderator') && actorRole !== 'admin') return { ok: false, error: 'Only the admin can remove a moderator.' }
  if (target === 'admin') return { ok: false, error: 'An admin can\'t be removed. They can leave themselves.' }
  if (action === 'approve') {
    if (target !== 'pending') return { ok: true }
    if (c.member_count >= MAX_MEMBERS) return { ok: false, error: `The community is full (${MAX_MEMBERS} members).` }
    await db.from('community_members').update({ role: 'member', joined_at: new Date().toISOString() }).eq('community_id', c.id).eq('dentist_id', targetId)
    await recountMembers(db, c.id)
    await notifyNetwork(targetId, { title: `You're in: ${c.name}`, body: 'Your request to join was approved. Say hello and share a case.', url: `/c/${c.slug}`, tag: `community-${c.id}` }).catch(() => false)
    return { ok: true }
  }
  if (action === 'decline' || action === 'remove') {
    await db.from('community_members').delete().eq('community_id', c.id).eq('dentist_id', targetId)
    await recountMembers(db, c.id)
    return { ok: true }
  }
  if (target === 'pending') return { ok: false, error: 'Approve them first.' }
  if (action === 'make_admin') {
    // Hand over: the target becomes admin, the current admin a moderator.
    await db.from('community_members').update({ role: 'admin' }).eq('community_id', c.id).eq('dentist_id', targetId)
    await db.from('community_members').update({ role: 'moderator' }).eq('community_id', c.id).eq('dentist_id', actorId)
    return { ok: true }
  }
  if (action === 'make_moderator') {
    const { count } = await db.from('community_members').select('dentist_id', { count: 'exact', head: true }).eq('community_id', c.id).eq('role', 'moderator')
    if ((count ?? 0) >= 3) return { ok: false, error: 'Up to 3 moderators.' }
  }
  await db.from('community_members').update({ role: action === 'make_moderator' ? 'moderator' : 'member' }).eq('community_id', c.id).eq('dentist_id', targetId)
  return { ok: true }
}

export async function inviteStats(c: CommunityRow, db: SupabaseClient = adminDb()): Promise<{ viaLink: number; newToDentistIn: number }> {
  const { data } = await db.from('community_members').select('dentist_id, joined_at').eq('community_id', c.id).eq('via_link', true).neq('role', 'pending').limit(1000)
  const rows = (data || []) as any[]
  if (!rows.length) return { viaLink: 0, newToDentistIn: 0 }
  const { data: ds } = await db.from('dentists').select('id, created_at').in('id', rows.map(r => r.dentist_id))
  const created = new Map(((ds || []) as any[]).map(d => [d.id, new Date(d.created_at).getTime()]))
  // "New to DentistIn": their account is at most 2 days older than the day they joined.
  const fresh = rows.filter(r => (created.get(r.dentist_id) || 0) >= new Date(r.joined_at).getTime() - 2 * DAY).length
  return { viaLink: rows.length, newToDentistIn: fresh }
}

// ── Profile credit ──────────────────────────────────────────────────
export interface ProfileCredit {
  roles: Array<{ name: string; slug: string; role: 'Founder' | 'Admin' | 'Moderator'; members: number }>
  helpful: number
}

/** "Founder, Pune Endo Study Club" and helpful answers. Private communities are never named. */
export async function profileCredit(dentistId: string, db: SupabaseClient = adminDb()): Promise<ProfileCredit | null> {
  if (!communitiesEnabled()) return null
  const [{ data: mem, error }, { count }] = await Promise.all([
    db.from('community_members').select('community_id, role').eq('dentist_id', dentistId).in('role', ['admin', 'moderator']).limit(20),
    db.from('community_replies').select('id', { count: 'exact', head: true }).eq('dentist_id', dentistId).eq('helpful', true).eq('status', 'live'),
  ])
  if (error) return null
  const ids = ((mem || []) as any[]).map(m => m.community_id)
  const roles: ProfileCredit['roles'] = []
  if (ids.length) {
    const { data: cs } = await db.from('communities').select('id, name, slug, created_by, member_count, privacy, status').in('id', ids)
    const roleBy = new Map(((mem || []) as any[]).map(m => [m.community_id, m.role]))
    for (const c of (cs || []) as any[]) {
      if (c.status !== 'live' || c.privacy === 'private') continue
      roles.push({ name: c.name, slug: c.slug, members: c.member_count, role: c.created_by === dentistId ? 'Founder' : roleBy.get(c.id) === 'admin' ? 'Admin' : 'Moderator' })
    }
  }
  if (!roles.length && !(count ?? 0)) return null
  return { roles: roles.sort((a, b) => b.members - a.members), helpful: count ?? 0 }
}

// ── DentistIn admin (Admin > Communities) ───────────────────────────
export async function adminOverview(db: SupabaseClient): Promise<{ ready: boolean; communities: any[]; overdue: Array<OpenReport & { community: string; slug: string }> }> {
  const { data, error } = await db.from('communities').select(COMMUNITY_COLS).order('created_at', { ascending: false }).limit(300)
  if (error) return { ready: false, communities: [], overdue: [] }
  const rows = (data || []) as CommunityRow[]
  const who = await people(db, rows.map(r => r.created_by))
  const cutoff = new Date(Date.now() - ESCALATE_AFTER_HOURS * HOUR).toISOString()
  const { data: reps } = await db.from('community_reports').select('id, community_id, post_id, reply_id, reason, created_at').is('resolved_at', null).lte('created_at', cutoff).order('created_at').limit(300)
  const byC = new Map<string, any[]>()
  for (const r of (reps || []) as any[]) byC.set(r.community_id, [...(byC.get(r.community_id) || []), r])
  const overdue: Array<OpenReport & { community: string; slug: string }> = []
  for (const [cid, list] of byC) {
    const c = rows.find(x => x.id === cid)
    for (const g of await groupReports(db, list)) overdue.push({ ...g, community: c?.name || 'Community', slug: c?.slug || '' })
  }
  return {
    ready: true, overdue,
    communities: rows.map(c => ({
      id: c.id, slug: c.slug, name: c.name, kind: kindLabel(c.kind), privacy: privacyLabel(c.privacy), members: c.member_count,
      posts: c.post_count, status: c.status, created_at: c.created_at, lastPostAt: c.last_post_at,
      founder: who.get(c.created_by) ? { name: who.get(c.created_by)!.name, slug: who.get(c.created_by)!.slug } : null,
    })),
  }
}

// ── Weekly nudge (cron community-weekly) ────────────────────────────
export function firstName(name: string | null | undefined): string {
  return cleanName(name).split(' ')[0] || 'Doctor'
}
