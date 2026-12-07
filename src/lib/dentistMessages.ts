/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows */
// Dentist-to-dentist private messages (approved 3 Dec 2026,
// /mnt/project-files/dentist-messages/mockup.html).
//
// Rules from the approved mockup:
//   - Only signed-in dentists with a claimed dentistinindia.in profile can
//     send. Anyone can be messaged; the first message from someone new is a
//     "request" until the other dentist accepts or replies.
//   - Requests never show as read until accepted. Ignoring is silent.
//   - Blocks (dentist_blocks) stop messages both ways. Nobody is told.
//   - Limits: 10 new conversations a day, 3 WhatsApp invites a day to
//     dentists who haven't claimed their profile, 60 messages an hour. If 3
//     different dentists report or ignore the same sender in a week, new
//     conversations from them pause and admin is emailed once.
//   - No patient data: a fixed line in every chat and a soft warning when a
//     phone number is typed (client side). Photos only as a shared case.
//   - Alerts: phone alert per message (per chat mute + Alert settings
//     switch), one WhatsApp nudge a day for messages unread 2 hours (cron
//     message-nudge, never with message text).
//
// Off until MESSAGES_ENABLED=true. Needs dentist-messages/1-run-in-supabase.sql.

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, cityNameOf, isMissingColumnError } from '@/lib/national'
import { drName, cleanName } from '@/lib/dentistName'
import { loadBlockedIds } from '@/lib/blocks'
import { MESSAGE_RULE_NOTE, messageAllowed, readPrivacy } from '@/lib/networkPrivacy'
import { inQuietHours, readPrefs } from '@/lib/networkAlerts'
import { notifyNetwork } from '@/lib/push'
import { sendWhatsAppTemplate, whatsAppEnabled } from '@/lib/whatsapp'
import { waMessagesLink } from '@/lib/waLoginLink'
import { casePath } from '@/lib/caseSlug'

export const MAX_BODY = 2000
export const NEW_CHATS_PER_DAY = 10
export const INVITES_PER_DAY = 3
export const MESSAGES_PER_HOUR = 60
export const REQUEST_MESSAGES_BEFORE_REPLY = 5
const PAUSE_STRIKES = 3
const HOUR = 3600 * 1000
const DAY = 24 * HOUR

export function messagesEnabled(): boolean {
  return process.env.MESSAGES_ENABLED === 'true'
}

// ── Types ────────────────────────────────────────────────────────────
export interface DmPerson {
  id: string
  name: string
  slug: string
  photo: string | null
  line: string
  verified: boolean
  /** false: hasn't claimed their dentistinindia.in profile yet. */
  onNetwork: boolean
}

export interface DmChat {
  id: string
  other: DmPerson
  status: 'request' | 'accepted' | 'ignored'
  /** 'incoming' = a request waiting for me; 'outgoing' = I asked, no reply yet. */
  requestSide: 'incoming' | 'outgoing' | null
  preview: string
  lastAt: string | null
  lastFromMe: boolean
  unread: boolean
  muted: boolean
}

export interface DmMessage {
  id: string
  mine: boolean
  body: string
  at: string
  /** Shared case, shown as a card. */
  case: { title: string; href: string; photo: string | null } | null
  /** Edit and delete (7 Dec 2026): changed after sending, or deleted for both people. */
  edited?: boolean
  deleted?: boolean
}

interface ConvRow {
  id: string; dentist_a: string; dentist_b: string; started_by: string; status: 'request' | 'accepted' | 'ignored'
  last_message_at: string | null; last_sender_id: string | null; last_preview: string | null
  a_read_at: string | null; b_read_at: string | null; a_muted: boolean; b_muted: boolean
  invite_sent_at: string | null; created_at: string
}

const CONV_COLS = 'id, dentist_a, dentist_b, started_by, status, last_message_at, last_sender_id, last_preview, a_read_at, b_read_at, a_muted, b_muted, invite_sent_at, created_at'
const PERSON_COLS = 'id, name, slug, profile_photo, specialties, city, is_verified, network_claimed_at, is_active'

function pair(x: string, y: string): [string, string] { return x < y ? [x, y] : [y, x] }
function side(c: ConvRow, me: string) {
  const amA = c.dentist_a === me
  return {
    other: amA ? c.dentist_b : c.dentist_a,
    readAt: amA ? c.a_read_at : c.b_read_at,
    otherReadAt: amA ? c.b_read_at : c.a_read_at,
    muted: amA ? c.a_muted : c.b_muted,
    otherMuted: amA ? c.b_muted : c.a_muted,
    readCol: amA ? 'a_read_at' : 'b_read_at',
    muteCol: amA ? 'a_muted' : 'b_muted',
  }
}

function clip(s: string | null | undefined, n: number): string {
  const t = String(s || '').replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t
}

export function toPerson(d: any): DmPerson {
  const spec = Array.isArray(d?.specialties) && d.specialties.length ? String(d.specialties[0]) : 'Dentist'
  const city = cityNameOf(d?.city)
  return {
    id: d.id,
    name: drName(d.name, 'Dentist'),
    slug: d.slug || '',
    photo: d.profile_photo || null,
    line: [spec, city].filter(Boolean).join(' · '),
    verified: !!d.is_verified,
    onNetwork: !!d.network_claimed_at,
  }
}

/** Is the signed-in dentist allowed to send? (claimed profile) */
export async function senderState(meId: string, db: SupabaseClient = adminDb()): Promise<{ claimed: boolean }> {
  const { data } = await db.from('dentists').select('network_claimed_at').eq('id', meId).maybeSingle()
  return { claimed: !!(data as any)?.network_claimed_at }
}

async function blockedEitherWay(db: SupabaseClient, a: string, b: string): Promise<{ iBlocked: boolean; theyBlocked: boolean }> {
  const { data, error } = await db.from('dentist_blocks').select('blocker_id, blocked_id')
    .or(`and(blocker_id.eq.${a},blocked_id.eq.${b}),and(blocker_id.eq.${b},blocked_id.eq.${a})`).limit(2)
  if (error) return { iBlocked: false, theyBlocked: false }
  const rows = (data || []) as Array<{ blocker_id: string }>
  return { iBlocked: rows.some(r => r.blocker_id === a), theyBlocked: rows.some(r => r.blocker_id === b) }
}

// ── Inbox ────────────────────────────────────────────────────────────
export async function loadInbox(meId: string, db: SupabaseClient = adminDb()): Promise<{ chats: DmChat[]; requests: DmChat[]; ok: boolean }> {
  const { data, error } = await db.from('dm_conversations').select(CONV_COLS)
    .or(`dentist_a.eq.${meId},dentist_b.eq.${meId}`)
    .not('last_message_at', 'is', null)
    .order('last_message_at', { ascending: false }).limit(200)
  if (error) return { chats: [], requests: [], ok: false }
  const rows = (data || []) as ConvRow[]
  const blocked = await loadBlockedIds(db, meId)
  const otherIds = Array.from(new Set(rows.map(r => side(r, meId).other)))
  const people = new Map<string, DmPerson>()
  if (otherIds.length) {
    const { data: ds } = await db.from('dentists').select(PERSON_COLS).in('id', otherIds)
    for (const d of (ds || []) as any[]) people.set(d.id, toPerson(d))
  }
  const chats: DmChat[] = [], requests: DmChat[] = []
  for (const r of rows) {
    const s = side(r, meId)
    const other = people.get(s.other)
    if (!other || blocked.has(s.other)) continue
    const incoming = r.status !== 'accepted' && r.started_by !== meId
    // Ignored requests disappear for the dentist who ignored them; the
    // sender still sees the chat as sent (they are never told).
    if (incoming && r.status === 'ignored') continue
    const lastFromMe = r.last_sender_id === meId
    const unread = !lastFromMe && !!r.last_message_at && (!s.readAt || s.readAt < r.last_message_at)
    const chat: DmChat = {
      id: r.id, other, status: r.status,
      requestSide: r.status === 'accepted' ? null : incoming ? 'incoming' : 'outgoing',
      preview: (lastFromMe ? 'You: ' : '') + clip(r.last_preview, 90),
      lastAt: r.last_message_at, lastFromMe, unread, muted: s.muted,
    }
    if (incoming) requests.push(chat); else chats.push(chat)
  }
  return { chats, requests, ok: true }
}

/** Red count: unread chats + waiting requests. 0 if the SQL hasn't run. */
export async function unreadCount(meId: string, db: SupabaseClient = adminDb()): Promise<number> {
  const { chats, requests } = await loadInbox(meId, db)
  return chats.filter(c => c.unread).length + requests.length
}

// ── One chat ─────────────────────────────────────────────────────────
async function convFor(db: SupabaseClient, id: string, meId: string): Promise<ConvRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { data } = await db.from('dm_conversations').select(CONV_COLS).eq('id', id).maybeSingle()
  const c = data as ConvRow | null
  if (!c || (c.dentist_a !== meId && c.dentist_b !== meId)) return null
  return c
}

export async function convBetween(db: SupabaseClient, meId: string, otherId: string): Promise<ConvRow | null> {
  const [a, b] = pair(meId, otherId)
  const { data } = await db.from('dm_conversations').select(CONV_COLS).eq('dentist_a', a).eq('dentist_b', b).maybeSingle()
  return (data as ConvRow | null) || null
}

async function loadMessages(db: SupabaseClient, convId: string, meId: string, limit = 200): Promise<DmMessage[]> {
  // edited_at / deleted_at come from edit-delete/1-run-in-supabase.sql; read without them until it runs.
  const q = (cols: string) => db.from('dm_messages').select(cols)
    .eq('conversation_id', convId).order('created_at', { ascending: false }).limit(limit)
  const withEdit = await q('id, sender_id, body, case_id, created_at, edited_at, deleted_at')
  const data = withEdit.error ? (await q('id, sender_id, body, case_id, created_at')).data : withEdit.data
  const rows = ((data || []) as any[]).reverse()
  const caseIds = Array.from(new Set(rows.map(r => r.case_id).filter(Boolean)))
  const cases = new Map<string, DmMessage['case']>()
  if (caseIds.length) {
    const [{ data: cs }, { data: ph }] = await Promise.all([
      db.from('cases').select('id, title, status, dentists!dentist_id(city)').in('id', caseIds),
      db.from('case_photos').select('case_id, url, display_order').in('case_id', caseIds).order('display_order'),
    ])
    const firstPhoto = new Map<string, string>()
    for (const p of (ph || []) as any[]) if (!firstPhoto.has(p.case_id)) firstPhoto.set(p.case_id, p.url)
    for (const c of (cs || []) as any[]) {
      if (c.status !== 'approved' && c.status !== 'pending') continue
      cases.set(c.id, { title: clip(c.title, 80), href: casePath({ id: c.id, title: c.title, city: c.dentists?.city }), photo: firstPhoto.get(c.id) || null })
    }
  }
  return rows.map(r => r.deleted_at
    ? { id: r.id, mine: r.sender_id === meId, body: '', at: r.created_at, case: null, deleted: true }
    : { id: r.id, mine: r.sender_id === meId, body: r.body, at: r.created_at, case: r.case_id ? cases.get(r.case_id) || null : null, edited: !!r.edited_at })
}

// ── Edit / delete your own message (7 Dec 2026) ──────────────────────
// WhatsApp style: no time limit, an edited message shows "Edited", and a
// deleted one shows "This message was deleted" to both people. The text
// itself is wiped from the database.
export const DELETED_TEXT = 'This message was deleted'

async function ownMessage(db: SupabaseClient, meId: string, messageId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(messageId)) return null
  const { data } = await db.from('dm_messages').select('id, conversation_id, sender_id').eq('id', messageId).maybeSingle()
  const m = data as { id: string; conversation_id: string; sender_id: string } | null
  if (!m || m.sender_id !== meId) return null
  return m
}

/** Keeps the inbox line in step when the newest message changes. */
async function refreshPreview(db: SupabaseClient, convId: string, messageId: string, preview: string) {
  const { data } = await db.from('dm_messages').select('id').eq('conversation_id', convId).order('created_at', { ascending: false }).limit(1)
  if ((data as Array<{ id: string }> | null)?.[0]?.id === messageId) {
    await db.from('dm_conversations').update({ last_preview: preview }).eq('id', convId)
  }
}

export async function editMessage(meId: string, messageId: string, rawBody: unknown, db: SupabaseClient = adminDb()): Promise<{ ok: true; message: { id: string; body: string; edited: boolean } } | { ok: false; error: string; status: number }> {
  const body = String(rawBody ?? '').replace(/\r\n/g, '\n').trim()
  if (!body) return { ok: false, error: 'Type a message first.', status: 400 }
  if (body.length > MAX_BODY) return { ok: false, error: `Messages can be up to ${MAX_BODY} characters.`, status: 400 }
  const m = await ownMessage(db, meId, messageId)
  if (!m) return { ok: false, error: 'You can only edit your own messages.', status: 403 }
  const { data: row, error: readErr } = await db.from('dm_messages').select('deleted_at, case_id').eq('id', m.id).maybeSingle()
  if (!readErr && (row as any)?.deleted_at) return { ok: false, error: 'This message was deleted.', status: 400 }
  if ((row as any)?.case_id) return { ok: false, error: 'A shared case can’t be edited. Delete it instead.', status: 400 }
  let { error } = await db.from('dm_messages').update({ body, edited_at: new Date().toISOString() }).eq('id', m.id)
  let edited = true
  if (error && isMissingColumnError(error)) { ({ error } = await db.from('dm_messages').update({ body }).eq('id', m.id)); edited = false }
  if (error) return { ok: false, error: 'Could not save. Please try again.', status: 500 }
  await refreshPreview(db, m.conversation_id, m.id, clip(body, 140))
  return { ok: true, message: { id: m.id, body, edited } }
}

export async function deleteMessage(meId: string, messageId: string, db: SupabaseClient = adminDb()): Promise<{ ok: boolean; error?: string; status?: number }> {
  const m = await ownMessage(db, meId, messageId)
  if (!m) return { ok: false, error: 'You can only delete your own messages.', status: 403 }
  const { error } = await db.from('dm_messages')
    .update({ body: DELETED_TEXT, case_id: null, deleted_at: new Date().toISOString() }).eq('id', m.id)
  if (error) {
    return isMissingColumnError(error)
      ? { ok: false, error: 'Deleting messages opens soon.', status: 503 }
      : { ok: false, error: 'Could not delete. Please try again.', status: 500 }
  }
  await refreshPreview(db, m.conversation_id, m.id, DELETED_TEXT)
  return { ok: true }
}

export interface DmThread {
  id: string | null
  other: DmPerson
  status: 'request' | 'accepted' | 'ignored' | 'new'
  requestSide: 'incoming' | 'outgoing' | null
  messages: DmMessage[]
  /** Time the other dentist last read the chat (only once accepted). */
  otherReadAt: string | null
  muted: boolean
  /** Why the viewer can't send right now, or null. */
  blockedReason: string | null
  /** Recipient hasn't claimed; first message goes out as a WhatsApp invite. */
  invite: { needed: boolean; left: number } | null
  /** The job this chat started from (an application, src/lib/jobs.ts), pinned on top. */
  job?: { title: string; clinic: string; pay: string; href: string; open: boolean } | null
}

/** Open a chat by id. Marks it read unless it's a request waiting for me. */
export async function loadThread(meId: string, convId: string, db: SupabaseClient = adminDb()): Promise<DmThread | null> {
  const c = await convFor(db, convId, meId)
  if (!c) return null
  const s = side(c, meId)
  const { data: od } = await db.from('dentists').select(PERSON_COLS).eq('id', s.other).maybeSingle()
  if (!od) return null
  // An ignored request stays out of the inbox, but opening it on purpose
  // (from their profile) shows it as a request again.
  const incoming = c.status !== 'accepted' && c.started_by !== meId
  const { iBlocked, theyBlocked } = await blockedEitherWay(db, meId, s.other)
  if (iBlocked) return null
  const [messages, job] = await Promise.all([
    loadMessages(db, c.id, meId),
    // Jobs board (4 Dec 2026): the job pinned at the top of an application chat.
    import('@/lib/jobs').then(m => m.jobForChat(c.id, db)).catch(() => null),
  ])
  if (!incoming) await db.from('dm_conversations').update({ [s.readCol]: new Date().toISOString() }).eq('id', c.id)
  return {
    id: c.id, other: toPerson(od), status: incoming ? 'request' : c.status,
    requestSide: c.status === 'accepted' ? null : incoming ? 'incoming' : 'outgoing',
    messages,
    otherReadAt: c.status === 'accepted' ? s.otherReadAt : null,
    muted: s.muted,
    blockedReason: theyBlocked ? 'This dentist isn’t taking messages right now.' : null,
    invite: null,
    job,
  }
}

/** The compose screen for /messages/to/<slug>: an existing chat or a new one. */
export async function threadWith(meId: string, slug: string, db: SupabaseClient = adminDb()): Promise<{ thread: DmThread | null; error?: string }> {
  const { data: od } = await db.from('dentists').select(PERSON_COLS).eq('slug', slug).maybeSingle()
  if (!od || (od as any).is_active === false) return { thread: null, error: 'Dentist not found.' }
  if ((od as any).id === meId) return { thread: null, error: 'You can’t message yourself.' }
  const existing = await convBetween(db, meId, (od as any).id)
  if (existing) {
    const t = await loadThread(meId, existing.id, db)
    if (t) return { thread: t }
  }
  const { iBlocked, theyBlocked } = await blockedEitherWay(db, meId, (od as any).id)
  if (iBlocked) return { thread: null, error: 'You blocked this dentist. Unblock them under Account to message.' }
  const other = toPerson(od)
  const rule = theyBlocked ? { allowed: true, note: '' } : await messageRuleFor(db, (od as any).id, meId)
  let invite: DmThread['invite'] = null
  if (!other.onNetwork) {
    const used = await invitesToday(db, meId)
    invite = { needed: true, left: Math.max(0, INVITES_PER_DAY - used) }
  }
  return {
    thread: {
      id: existing?.id || null, other, status: 'new', requestSide: null, messages: [], otherReadAt: null, muted: false,
      blockedReason: theyBlocked ? 'This dentist isn’t taking messages right now.' : rule.allowed ? null : rule.note, invite,
    },
  }
}

async function invitesToday(db: SupabaseClient, meId: string): Promise<number> {
  const { count } = await db.from('dm_conversations').select('id', { count: 'exact', head: true })
    .eq('started_by', meId).gte('invite_sent_at', new Date(Date.now() - DAY).toISOString())
  return count ?? 0
}

/** 3 different dentists reported or ignored this sender in the last 7 days. */
async function senderPaused(db: SupabaseClient, meId: string): Promise<boolean> {
  const since = new Date(Date.now() - 7 * DAY).toISOString()
  const [rep, ign] = await Promise.all([
    db.from('dm_reports').select('reporter_id').eq('reported_id', meId).gte('created_at', since).limit(50),
    db.from('dm_conversations').select('dentist_a, dentist_b').eq('started_by', meId).eq('status', 'ignored').gte('created_at', since).limit(50),
  ])
  const who = new Set<string>()
  for (const r of (rep.data || []) as any[]) if (r.reporter_id) who.add(r.reporter_id)
  for (const r of (ign.data || []) as any[]) who.add(r.dentist_a === meId ? r.dentist_b : r.dentist_a)
  return who.size >= PAUSE_STRIKES
}

// Who Can Message Me (What Others See, src/lib/networkPrivacy.ts): can
// `senderId` start a new chat with `recipientId`?
export async function messageRuleFor(db: SupabaseClient, recipientId: string, senderId: string): Promise<{ allowed: boolean; note: string }> {
  const { data } = await db.from('dentists').select('network_privacy').eq('id', recipientId).maybeSingle()
  const rule = readPrivacy((data as any)?.network_privacy).message
  if (rule === 'all') return { allowed: true, note: '' }
  let follows = false
  if (rule === 'follow') {
    const { data: f } = await db.from('dentist_follows').select('id').eq('follower_id', recipientId).eq('following_id', senderId).limit(1)
    follows = !!(f || []).length
  }
  return { allowed: messageAllowed(rule, follows), note: MESSAGE_RULE_NOTE[rule] }
}

// ── Sending ──────────────────────────────────────────────────────────
export type SendResult =
  | { ok: true; conversationId: string; message: DmMessage; invited: boolean }
  | { ok: false; error: string; status: number }

export async function sendMessage(
  me: { id: string; name: string },
  target: { conversationId?: string | null; toSlug?: string | null },
  rawBody: string,
  caseId: string | null,
  db: SupabaseClient = adminDb(),
): Promise<SendResult> {
  let body = String(rawBody || '').replace(/\r\n/g, '\n').trim()
  if (body.length > MAX_BODY) return { ok: false, error: `Messages can be up to ${MAX_BODY} characters.`, status: 400 }

  const { claimed } = await senderState(me.id, db)
  if (!claimed) return { ok: false, error: 'Claim your free dentistinindia.in profile to send messages.', status: 403 }

  // Shared case: only your own approved / in-review cases.
  let sharedTitle = ''
  if (caseId) {
    if (!/^[0-9a-f-]{36}$/i.test(caseId)) return { ok: false, error: 'Case not found.', status: 400 }
    const { data: cs } = await db.from('cases').select('id, title, status, dentist_id').eq('id', caseId).maybeSingle()
    if (!cs || (cs as any).dentist_id !== me.id || !['approved', 'pending'].includes((cs as any).status)) {
      return { ok: false, error: 'You can share your own live or in-review cases.', status: 400 }
    }
    sharedTitle = clip((cs as any).title, 80)
    if (!body) body = `Shared a case: ${sharedTitle}`
  }
  if (!body) return { ok: false, error: 'Type a message first.', status: 400 }

  // Who is it to?
  let conv: ConvRow | null = null
  let otherId = ''
  if (target.conversationId) {
    conv = await convFor(db, target.conversationId, me.id)
    if (!conv) return { ok: false, error: 'This chat is no longer available.', status: 404 }
    otherId = side(conv, me.id).other
  } else if (target.toSlug) {
    const { data: od } = await db.from('dentists').select('id, is_active').eq('slug', target.toSlug).maybeSingle()
    if (!od || (od as any).is_active === false) return { ok: false, error: 'Dentist not found.', status: 404 }
    otherId = (od as any).id
    if (otherId === me.id) return { ok: false, error: 'You can’t message yourself.', status: 400 }
    conv = await convBetween(db, me.id, otherId)
  } else {
    return { ok: false, error: 'Who is this to?', status: 400 }
  }

  const { iBlocked, theyBlocked } = await blockedEitherWay(db, me.id, otherId)
  if (iBlocked) return { ok: false, error: 'You blocked this dentist. Unblock them under Account to message.', status: 403 }
  if (theyBlocked) return { ok: false, error: 'This dentist isn’t taking messages right now.', status: 403 }

  // What Others See › Who Can Message Me (4 Dec 2026): applies to new chats
  // only, so a chat that already started keeps working (blocking still ends it).
  if (!conv) {
    const rule = await messageRuleFor(db, otherId, me.id)
    if (!rule.allowed) return { ok: false, error: rule.note, status: 403 }
  }

  // Rate limit across all chats.
  const { count: lastHour } = await db.from('dm_messages').select('id', { count: 'exact', head: true })
    .eq('sender_id', me.id).gte('created_at', new Date(Date.now() - HOUR).toISOString())
  if ((lastHour ?? 0) >= MESSAGES_PER_HOUR) return { ok: false, error: 'You’ve sent a lot of messages this hour. Please wait a little.', status: 429 }

  const now = new Date().toISOString()
  let isNew = false
  let invited = false
  const { data: otherRow } = await db.from('dentists').select('id, name, phone, whatsapp, network_claimed_at, network_alert_prefs').eq('id', otherId).maybeSingle()
  const otherClaimed = !!(otherRow as any)?.network_claimed_at

  if (!conv) {
    // New conversation: daily limit, pause check, invite limit.
    const { count: today } = await db.from('dm_conversations').select('id', { count: 'exact', head: true })
      .eq('started_by', me.id).gte('created_at', new Date(Date.now() - DAY).toISOString())
    if ((today ?? 0) >= NEW_CHATS_PER_DAY) return { ok: false, error: `You can start ${NEW_CHATS_PER_DAY} new chats a day. Try again tomorrow.`, status: 429 }
    if (await senderPaused(db, me.id)) {
      await emailAdminPaused(db, me)
      return { ok: false, error: 'New chats are paused on your account for now. Our team will look at it within a day.', status: 403 }
    }
    if (!otherClaimed && (await invitesToday(db, me.id)) >= INVITES_PER_DAY) {
      return { ok: false, error: `You can invite ${INVITES_PER_DAY} dentists a day who aren’t on DentistIn yet. Try again tomorrow.`, status: 429 }
    }
    const [a, b] = pair(me.id, otherId)
    const { data: created, error } = await db.from('dm_conversations')
      .insert({ dentist_a: a, dentist_b: b, started_by: me.id, status: 'request' })
      .select(CONV_COLS).single()
    if (error) {
      // Lost a race with the other dentist: use their conversation.
      conv = await convBetween(db, me.id, otherId)
      if (!conv) return { ok: false, error: 'Messages open soon.', status: 503 }
    } else {
      conv = created as ConvRow
      isNew = true
    }
  }

  // Request rules: the requester can send a few messages before a reply;
  // a reply from the other side accepts the request.
  let status = conv.status
  if (status !== 'accepted') {
    if (conv.started_by === me.id) {
      const { count: mine } = await db.from('dm_messages').select('id', { count: 'exact', head: true }).eq('conversation_id', conv.id).eq('sender_id', me.id)
      if ((mine ?? 0) >= REQUEST_MESSAGES_BEFORE_REPLY) return { ok: false, error: 'Wait for a reply before sending more.', status: 429 }
    } else {
      status = 'accepted'
    }
  }

  const { data: msg, error: mErr } = await db.from('dm_messages')
    .insert({ conversation_id: conv.id, sender_id: me.id, body, case_id: caseId || null })
    .select('id, created_at').single()
  if (mErr || !msg) return { ok: false, error: 'Could not send. Please try again.', status: 500 }

  const s = side(conv, me.id)
  await db.from('dm_conversations').update({
    status, last_message_at: (msg as any).created_at, last_sender_id: me.id,
    last_preview: caseId ? `Shared a case: ${sharedTitle}` : clip(body, 140),
    [s.readCol]: now,
  }).eq('id', conv.id)

  // Alerts (best effort).
  try {
    if (!otherClaimed && isNew && otherRow) invited = await sendInvite(db, me, otherRow as any, conv.id)
    if (!invited && !s.otherMuted && otherRow && readPrefs((otherRow as any).network_alert_prefs).push_messages) {
      // One phone alert per burst: skip if I sent one in this chat in the last 2 minutes.
      const { count: recent } = await db.from('dm_messages').select('id', { count: 'exact', head: true })
        .eq('conversation_id', conv.id).eq('sender_id', me.id).neq('id', (msg as any).id)
        .gte('created_at', new Date(Date.now() - 2 * 60 * 1000).toISOString())
      if (!recent) {
        const request = status !== 'accepted'
        await notifyNetwork(otherId, request
          ? { title: 'New message request', body: `${drName(me.name, 'A dentist')} wants to message you`, url: `/messages/${conv.id}`, tag: `dm-${conv.id}` }
          : { title: drName(me.name, 'A dentist'), body: caseId ? `Shared a case: ${sharedTitle}` : clip(body, 120), url: `/messages/${conv.id}`, tag: `dm-${conv.id}` })
      }
    }
  } catch (err: any) {
    console.error('[messages] alert failed', err?.message)
  }

  const out: DmMessage = { id: (msg as any).id, mine: true, body, at: (msg as any).created_at, case: null }
  if (caseId) {
    const list = await loadMessages(db, conv.id, me.id, 1)
    out.case = list[0]?.case || null
  }
  return { ok: true, conversationId: conv.id, message: out, invited }
}

function invitesOn(): boolean {
  return process.env.MESSAGES_WHATSAPP_ENABLED === 'true' && whatsAppEnabled()
}

/**
 * dentist_message_invite: {{1}} first name, {{2}} who sent it
 * ("Dr Ananya Joshi (General dentist, Pune)"), {{3}} one-tap sign-in link
 * that opens the chat. Never includes the message itself.
 */
/** Replied STOP to a DentistIn WhatsApp (whatsapp_opt_outs, verified-opinions SQL). */
export async function optedOutOfWhatsApp(db: SupabaseClient, phone: string): Promise<boolean> {
  const ten = String(phone || '').replace(/\D/g, '').slice(-10)
  if (ten.length !== 10) return false
  const { data, error } = await db.from('whatsapp_opt_outs').select('phone10').eq('phone10', ten).maybeSingle()
  return !error && !!data
}

async function sendInvite(db: SupabaseClient, me: { id: string; name: string }, other: any, convId: string): Promise<boolean> {
  const phone = other.whatsapp || other.phone
  // 9 PM - 8 AM: no WhatsApp. The hourly nudge (cron message-nudge) tells
  // them in the morning instead, with the same one-tap link.
  if (!phone || !invitesOn() || inQuietHours()) return false
  if (await optedOutOfWhatsApp(db, phone)) return false
  const { data: mine } = await db.from('dentists').select(PERSON_COLS).eq('id', me.id).maybeSingle()
  const p = mine ? toPerson(mine) : null
  const who = p ? `${p.name}${p.line ? ` (${p.line.replace(' · ', ', ')})` : ''}` : drName(me.name, 'A dentist')
  const res = await sendWhatsAppTemplate(phone, 'dentist_message_invite', [
    cleanName(other.name).split(' ')[0] || 'Doctor', who, waMessagesLink(other.id, convId),
  ])
  if (!res.success) return false
  await db.from('dm_conversations').update({ invite_sent_at: new Date().toISOString() }).eq('id', convId)
  return true
}

/**
 * dentist_message_nudge: {{1}} first name, {{2}} summary
 * ("2 unread messages from Dr Priya Kulkarni and 1 other"), {{3}} link.
 */
export function sendMessageNudge(phone: string, firstName: string, summary: string, link: string) {
  return sendWhatsAppTemplate(phone, 'dentist_message_nudge', [firstName, summary, link])
}

async function emailAdminPaused(db: SupabaseClient, me: { id: string; name: string }): Promise<void> {
  try {
    const { data } = await db.from('dm_nudges').select('id').eq('dentist_id', me.id).eq('kind', 'paused')
      .gte('sent_at', new Date(Date.now() - 7 * DAY).toISOString()).limit(1)
    if (data && data.length) return
    await db.from('dm_nudges').insert({ dentist_id: me.id, kind: 'paused' })
    const { sendAdminMessagesAlert } = await import('@/lib/email')
    await sendAdminMessagesAlert({
      heading: 'Messages paused for a dentist',
      intro: `${drName(me.name, 'A dentist')} was reported or ignored by 3 different dentists this week. New chats from them are paused automatically until a week passes.`,
      rows: [['Dentist', drName(me.name, 'A dentist')], ['Dentist id', me.id]],
    })
  } catch { /* best effort */ }
}

// ── Actions ──────────────────────────────────────────────────────────
export async function chatAction(meId: string, convId: string, action: string, db: SupabaseClient = adminDb()): Promise<{ ok: boolean; error?: string }> {
  const c = await convFor(db, convId, meId)
  if (!c) return { ok: false, error: 'This chat is no longer available.' }
  const s = side(c, meId)
  const incoming = c.status !== 'accepted' && c.started_by !== meId
  switch (action) {
    case 'accept':
      if (!incoming) return { ok: true }
      await db.from('dm_conversations').update({ status: 'accepted', [s.readCol]: new Date().toISOString() }).eq('id', c.id)
      return { ok: true }
    case 'ignore':
      if (!incoming) return { ok: false, error: 'Only requests can be ignored.' }
      await db.from('dm_conversations').update({ status: 'ignored' }).eq('id', c.id)
      return { ok: true }
    case 'mute':
    case 'unmute':
      await db.from('dm_conversations').update({ [s.muteCol]: action === 'mute' }).eq('id', c.id)
      return { ok: true }
    default:
      return { ok: false, error: 'Unknown action.' }
  }
}

export async function reportChat(
  me: { id: string; name: string }, convId: string, reason: string, alsoBlock: boolean, db: SupabaseClient = adminDb(),
): Promise<{ ok: boolean; error?: string }> {
  const c = await convFor(db, convId, me.id)
  if (!c) return { ok: false, error: 'This chat is no longer available.' }
  const otherId = side(c, me.id).other
  const { error } = await db.from('dm_reports').insert({ conversation_id: c.id, reporter_id: me.id, reported_id: otherId, reason: reason.slice(0, 1000) })
  if (error) return { ok: false, error: 'Could not send the report. Please try again.' }
  if (alsoBlock) {
    await db.from('dentist_blocks').upsert({ blocker_id: me.id, blocked_id: otherId }, { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true })
    await db.from('dentist_follows').delete().eq('follower_id', me.id).eq('following_id', otherId)
    await db.from('dentist_follows').delete().eq('follower_id', otherId).eq('following_id', me.id)
  }
  try {
    const [{ data: other }, { data: last }] = await Promise.all([
      db.from('dentists').select('name, slug').eq('id', otherId).maybeSingle(),
      db.from('dm_messages').select('body, created_at').eq('conversation_id', c.id).eq('sender_id', otherId).order('created_at', { ascending: false }).limit(5),
    ])
    const { sendAdminMessagesAlert } = await import('@/lib/email')
    await sendAdminMessagesAlert({
      heading: 'A private chat was reported',
      intro: `${drName(me.name, 'A dentist')} reported ${drName((other as any)?.name, 'a dentist')}${alsoBlock ? ' and blocked them' : ''}.`,
      rows: [
        ['Reason', reason],
        ['Reported dentist', `${drName((other as any)?.name, 'Dentist')} (/professional/${(other as any)?.slug || ''})`],
        ...((last || []) as any[]).reverse().map((m, i): [string, string] => [`Their message ${i + 1}`, clip(m.body, 300)]),
      ],
    })
  } catch { /* best effort */ }
  return { ok: true }
}

/** The viewer's own cases they can share into a chat. */
export async function shareableCases(meId: string, db: SupabaseClient = adminDb()): Promise<Array<{ id: string; title: string; status: string }>> {
  const { data } = await db.from('cases').select('id, title, status').eq('dentist_id', meId).in('status', ['approved', 'pending'])
    .order('created_at', { ascending: false }).limit(30)
  return ((data || []) as any[]).map(c => ({ id: c.id, title: clip(c.title, 80), status: c.status }))
}
