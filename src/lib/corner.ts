// Ask Anonymously (12 Dec 2026), grown out of the Difficult Patient Corner
// (6 Dec 2026, features dentists will love, batch 3).
//
// A private, dentists-only place to ask what you would never ask by name:
// clinic income, fees, staff, career, mistakes, difficult patients, and the
// student topics (MDS or clinic, going abroad, stipend, ragging, first job).
//   - Questions are always anonymous. Others see only the state and years in
//     practice ("A dentist in Maharashtra · 0 to 5 years"), never the city,
//     clinic or college. The team can see who asked, only to stop misuse.
//   - Only verified people ask and answer: council-verified dentists
//     (dentists.verified_at) and students whose college ID the team approved
//     (dentists.student_verified_at, built in the student features work).
//     Everyone else signed in can read.
//   - Every new question waits for the team's check (Admin > Anonymous
//     Questions) with an AI pre-check note; the team approves or sends it
//     back with a note. Answers go live at once; 3 reports hide a question or
//     an answer until the team looks.
//   - Answers show the name by default, and can be posted without it.
//   - Never shown to patients or Google. Questions stay forever, searchable.
// No patient names, phone numbers or emails: the server refuses text that
// looks like one. Tables: corner_posts, corner_replies, corner_reports
// (SQL dentists-love/3), topics/check columns + corner_helpful
// (SQL ask-anonymously/1).

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, isMissingColumnError } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { shownPhoto } from '@/lib/networkPrivacy'
import { loadBlockedIds } from '@/lib/blocks'
import { CITY_CONFIGS } from '@/config/cities'
import { callClaude, AIUnavailableError } from '@/lib/anthropic'

/* eslint-disable @typescript-eslint/no-explicit-any */

import { TOPICS, STUDENT_FILTER, isTopic, topicLabel, type TopicKey } from '@/lib/cornerTopics'
export { TOPICS, STUDENT_FILTER, REPORT_REASONS, isTopic, topicLabel, isUuid } from '@/lib/cornerTopics'
export type { TopicKey }
const STUDENT_TOPIC_KEYS = TOPICS.filter(t => 'student' in t && t.student).map(t => t.key) as string[]

export interface CornerAuthor {
  anonymous: boolean; name: string; slug: string | null; photo: string | null; mine: boolean
  /** "0 to 5 years in practice", "BDS Intern", "Clinic owner, 12 years" … */
  line: string
  verified: 'dentist' | 'student' | null
}
export interface CornerReply { id: string; body: string; at: string; author: CornerAuthor }
export interface CornerPost {
  id: string; body: string; at: string; author: CornerAuthor; replies: CornerReply[]
  topic: string; topicLabel: string; helpful: number; helpedByMe: boolean
  /** Only on the asker's own questions: pending | live | sent_back. */
  status: string; reviewNote: string | null
}
export interface CornerAccess { canAsk: boolean; kind: 'dentist' | 'student' | null; reason: string }

/** Reason the text can't be posted, or null. Keeps patient details out. */
export function privacyProblem(text: string): string | null {
  if (/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/.test(text)) return 'Please remove the phone number. Never share patient details here.'
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(text)) return 'Please remove the email address. Never share patient details here.'
  if (/\b(?:[Mm]r|[Mm]rs|[Mm]s|[Mm]iss|[Ss]mt|[Ss]hri)\.?\s+[A-Z][a-z]+/.test(text)) return 'Please remove the person’s name. Say "a patient" or "a 40-year-old man" instead.'
  return null
}

const STATE_BY_CITY = new Map<string, string>()
for (const c of Object.values(CITY_CONFIGS) as Array<{ citySlug: string; cityName: string; state?: string }>) {
  if (!c.state) continue
  STATE_BY_CITY.set(c.citySlug, c.state)
  STATE_BY_CITY.set(c.cityName.toLowerCase(), c.state)
}
function stateOf(d: any): string | null {
  return STATE_BY_CITY.get(String(d?.city || '')) || STATE_BY_CITY.get(String(d?.student_place || '').trim().toLowerCase()) || null
}
function yearsBand(y: unknown): string {
  const n = typeof y === 'number' ? y : Number(y)
  if (!Number.isFinite(n) || n <= 0) return ''
  if (n <= 5) return '0 to 5 years in practice'
  if (n <= 10) return '5 to 10 years in practice'
  if (n <= 20) return '10 to 20 years in practice'
  return '20+ years in practice'
}
function studyLine(d: any): string {
  const course = String(d?.student_course || '')
  if (/intern/i.test(course)) return 'Intern'
  if (course === 'MDS') return d?.study_year ? `MDS, year ${d.study_year}` : 'MDS'
  return d?.study_year ? `BDS, year ${d.study_year}` : 'BDS'
}
function verifiedKind(d: any): 'dentist' | 'student' | null {
  if (d?.account_type === 'student') return d?.student_verified_at ? 'student' : null
  return d?.verified_at ? 'dentist' : null
}

function who(d: any, anonymous: boolean, viewerId: string): CornerAuthor {
  const mine = d?.id === viewerId
  const student = d?.account_type === 'student'
  const verified = verifiedKind(d)
  if (anonymous) {
    const state = stateOf(d)
    const base = student ? 'A dental student' : 'A dentist'
    return {
      anonymous: true, name: mine ? 'You (anonymous)' : state ? `${base} in ${state}` : base, slug: null, photo: null, mine,
      line: student ? studyLine(d) : yearsBand(d?.experience_years), verified,
    }
  }
  const years = typeof d?.experience_years === 'number' && d.experience_years > 0 ? `${d.experience_years} years` : ''
  return {
    anonymous: false, name: mine ? 'You' : student ? (String(d?.name || '').trim() || 'A student') : drName(d?.name), slug: d?.slug || null,
    photo: shownPhoto(d), mine, line: student ? `Student · ${studyLine(d)}` : years, verified,
  }
}

const PERSON = 'id, name, slug, city, profile_photo, network_privacy, account_type, experience_years, verified_at, student_course, study_year, student_place'
// student_verified_at comes from the student features SQL; read it when it exists.
async function people(db: SupabaseClient, ids: string[]): Promise<Map<string, any>> {
  const map = new Map<string, any>()
  if (!ids.length) return map
  let { data, error }: { data: any[] | null; error: any } = await db.from('dentists').select(`${PERSON}, student_verified_at`).in('id', ids)
  if (error && isMissingColumnError(error)) ({ data, error } = await db.from('dentists').select(PERSON).in('id', ids))
  for (const d of (data || []) as any[]) map.set(d.id, d)
  return map
}

/** Who may ask and answer: verified dentists and college-ID-verified students. */
export async function cornerAccess(viewerId: string, db: SupabaseClient = adminDb()): Promise<CornerAccess> {
  const d = (await people(db, [viewerId])).get(viewerId)
  const kind = verifiedKind(d)
  if (kind) return { canAsk: true, kind, reason: '' }
  return d?.account_type === 'student'
    ? { canAsk: false, kind: null, reason: 'Verify your college ID once to ask and answer. Your ID is only seen by the dentistIN team.' }
    : { canAsk: false, kind: null, reason: 'Only verified dentists can ask and answer, so every reply comes from a real dentist. Ask for your State Dental Council check on your profile.' }
}

export async function loadCorner(
  viewerId: string,
  opts: { topic?: string | null; q?: string | null } = {},
  db: SupabaseClient = adminDb(),
): Promise<{ posts: CornerPost[]; mine: CornerPost[]; enabled: boolean; ready: boolean }> {
  const topic = opts.topic === STUDENT_FILTER || isTopic(opts.topic) ? opts.topic : null
  const q = String(opts.q || '').replace(/[%_,()\\]/g, ' ').trim().slice(0, 80)
  const cols = 'id, body, anonymous, created_at, dentist_id, status, topic, review_note, helpful_count'
  let feed = db.from('corner_posts').select(cols).eq('status', 'live')
  if (topic === STUDENT_FILTER) feed = feed.in('topic', STUDENT_TOPIC_KEYS)
  else if (topic) feed = feed.eq('topic', topic)
  if (q) feed = feed.ilike('body', `%${q}%`)
  const [live, own] = await Promise.all([
    feed.order('created_at', { ascending: false }).limit(50),
    db.from('corner_posts').select(cols).eq('dentist_id', viewerId).in('status', ['pending', 'sent_back']).order('created_at', { ascending: false }).limit(10),
  ])
  if (live.error) {
    // SQL ask-anonymously/1 not run yet: show the old corner as it was.
    if (!isMissingColumnError(live.error)) return { posts: [], mine: [], enabled: false, ready: false }
    const old = await db.from('corner_posts').select('id, body, anonymous, created_at, dentist_id').eq('status', 'live')
      .order('created_at', { ascending: false }).limit(40)
    if (old.error) return { posts: [], mine: [], enabled: false, ready: false }
    const built = await build(db, viewerId, (old.data || []) as any[], false)
    return { posts: built, mine: [], enabled: true, ready: false }
  }
  const blocked = await loadBlockedIds(db, viewerId)
  const rows = ((live.data || []) as any[]).filter(p => !blocked.has(p.dentist_id))
  return {
    posts: await build(db, viewerId, rows, true),
    mine: await build(db, viewerId, (own.data || []) as any[], true),
    enabled: true, ready: true,
  }
}

async function build(db: SupabaseClient, viewerId: string, rows: any[], ready: boolean): Promise<CornerPost[]> {
  if (!rows.length) return []
  const blocked = await loadBlockedIds(db, viewerId)
  const ids = rows.map(p => p.id)
  const replies = new Map<string, Array<{ r: any }>>()
  let rq = db.from('corner_replies').select('id, post_id, body, anonymous, created_at, dentist_id' + (ready ? ', status' : '')).in('post_id', ids)
  if (ready) rq = rq.eq('status', 'live')
  const [{ data: rs }, helped] = await Promise.all([
    rq.order('created_at', { ascending: true }).limit(1000),
    ready ? db.from('corner_helpful').select('post_id').eq('dentist_id', viewerId).in('post_id', ids) : Promise.resolve({ data: [] as any[] }),
  ])
  for (const r of (rs || []) as any[]) {
    if (blocked.has(r.dentist_id)) continue
    const list = replies.get(r.post_id) || []
    list.push({ r })
    replies.set(r.post_id, list)
  }
  const persons = await people(db, Array.from(new Set([...rows.map(p => p.dentist_id), ...((rs || []) as any[]).map(r => r.dentist_id)])))
  const helpedSet = new Set(((helped.data || []) as any[]).map(h => h.post_id))
  return rows.map(p => {
    const mine = p.dentist_id === viewerId
    return {
      id: p.id, body: p.body, at: p.created_at,
      // Questions are always anonymous since 12 Dec 2026; older named corner posts stay named.
      author: who(persons.get(p.dentist_id) || { id: p.dentist_id }, p.anonymous !== false, viewerId),
      replies: (replies.get(p.id) || []).map(({ r }) => ({ id: r.id, body: r.body, at: r.created_at, author: who(persons.get(r.dentist_id) || { id: r.dentist_id }, !!r.anonymous, viewerId) })),
      topic: p.topic || 'difficult_patients', topicLabel: topicLabel(p.topic),
      helpful: Number(p.helpful_count) || 0, helpedByMe: helpedSet.has(p.id),
      status: mine ? (p.status || 'live') : 'live', reviewNote: mine ? (p.review_note || null) : null,
    }
  })
}

/**
 * AI pre-check for the team (Admin > Anonymous Questions). Never blocks the
 * question: it only writes a short note the reviewer sees. 'OK' or the issues.
 */
export async function aiPrecheck(postId: string, body: string, db: SupabaseClient = adminDb()): Promise<void> {
  let note: string
  try {
    const out = await callClaude({
      system: 'You check anonymous questions that dentists post for other dentists on a private professional forum in India. '
        + 'Flag ONLY these problems: (1) names or identifies a specific person (patient, dentist, teacher, staff); (2) names a specific clinic, hospital, dental college or company in a negative or accusing way; '
        + '(3) patient details that could identify them (name, phone, address, photo description with name); (4) abuse, hate or harassment; (5) spam or advertising. '
        + 'Reply with exactly "OK" if none apply. Otherwise reply with one short line listing the problems, e.g. "Names a college (XYZ Dental College)". No other text.',
      user: body.slice(0, 2000),
      maxTokens: 80,
    })
    note = out.trim().replace(/\s+/g, ' ').slice(0, 200) || 'OK'
  } catch (e) {
    note = e instanceof AIUnavailableError ? 'AI check unavailable, please read it fully' : 'AI check failed, please read it fully'
  }
  await db.from('corner_posts').update({ ai_note: note }).eq('id', postId)
}

/* ---------- Admin > Anonymous Questions ---------- */

export interface AdminQuestion {
  id: string; body: string; at: string; topicLabel: string; status: string; aiNote: string | null; reviewNote: string | null
  asker: { name: string; slug: string | null; kind: string }; reports: string[]; replies: number
}
export interface AdminAnswer { id: string; body: string; at: string; question: string; author: { name: string; slug: string | null }; reports: string[]; status: string }

export async function adminQueue(db: SupabaseClient): Promise<{ ready: boolean; pending: AdminQuestion[]; reported: AdminQuestion[]; answers: AdminAnswer[]; liveCount: number }> {
  const cols = 'id, body, created_at, dentist_id, status, topic, ai_note, review_note, reply_count'
  const [pend, reps, live] = await Promise.all([
    db.from('corner_posts').select(cols).eq('status', 'pending').order('created_at', { ascending: true }).limit(100),
    db.from('corner_reports').select('post_id, reply_id, reason').is('resolved_at', null).limit(500),
    db.from('corner_posts').select('id', { count: 'exact', head: true }).eq('status', 'live'),
  ])
  if (pend.error || reps.error) return { ready: false, pending: [], reported: [], answers: [], liveCount: 0 }
  const reasons = (key: 'post_id' | 'reply_id') => {
    const m = new Map<string, string[]>()
    for (const r of (reps.data || []) as any[]) if (r[key]) m.set(r[key], [...(m.get(r[key]) || []), r.reason || 'No reason'])
    return m
  }
  const postReasons = reasons('post_id'); const replyReasons = reasons('reply_id')
  const [repPosts, repReplies] = await Promise.all([
    postReasons.size ? db.from('corner_posts').select(cols).in('id', Array.from(postReasons.keys())) : Promise.resolve({ data: [] as any[] }),
    replyReasons.size ? db.from('corner_replies').select('id, post_id, body, created_at, dentist_id, status').in('id', Array.from(replyReasons.keys())) : Promise.resolve({ data: [] as any[] }),
  ])
  const answerRows = (repReplies.data || []) as any[]
  const qOfAnswer = answerRows.length ? await db.from('corner_posts').select('id, body').in('id', answerRows.map(r => r.post_id)) : { data: [] as any[] }
  const qBody = new Map(((qOfAnswer.data || []) as any[]).map(p => [p.id, p.body as string]))
  const allPosts = [...((pend.data || []) as any[]), ...((repPosts.data || []) as any[])]
  const persons = await people(db, Array.from(new Set([...allPosts.map(p => p.dentist_id), ...answerRows.map(r => r.dentist_id)])))
  const person = (id: string) => {
    const d = persons.get(id)
    return { name: d?.account_type === 'student' ? `${String(d?.name || '').trim() || 'Student'} (student)` : drName(d?.name), slug: d?.slug || null, kind: verifiedKind(d) ? 'verified' : 'not verified' }
  }
  const q = (p: any): AdminQuestion => ({
    id: p.id, body: p.body, at: p.created_at, topicLabel: topicLabel(p.topic), status: p.status, aiNote: p.ai_note || null,
    reviewNote: p.review_note || null, asker: person(p.dentist_id), reports: postReasons.get(p.id) || [], replies: Number(p.reply_count) || 0,
  })
  return {
    ready: true,
    pending: ((pend.data || []) as any[]).map(q),
    reported: ((repPosts.data || []) as any[]).map(q),
    answers: answerRows.map(r => ({
      id: r.id, body: r.body, at: r.created_at, question: qBody.get(r.post_id) || '', author: person(r.dentist_id),
      reports: replyReasons.get(r.id) || [], status: r.status,
    })),
    liveCount: live.count ?? 0,
  }
}
