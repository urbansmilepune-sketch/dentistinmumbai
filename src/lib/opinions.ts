// Ask colleagues for an opinion (1 Dec 2026, "DentistIn Unavoidable" build #2).
//
// A dentist picks up to 3 colleagues for one of their cases or Ask DentistIn
// answers: DentistIn dentists by name, or anyone by name + WhatsApp number.
// Each colleague gets a private link (/opinion/<token>) and replies in one
// tap, without signing in.
//
//   - A VERIFIED DentistIn dentist's reply goes into the public discussion
//     under their name (case reply, or reply on the question's feed post),
//     with the usual alerts: credit where colleagues can see it.
//   - Anyone else (non-member, or a member we haven't verified yet) replies
//     privately: only the asker sees it, plus an invite to join / verify.
//
// WhatsApp rules we keep:
//   - template colleague_opinion_request must be approved by Meta, and the
//     sends only go out with OPINION_WHATSAPP_ENABLED=true (+ WHATSAPP_ENABLED).
//     Until then the asker gets a "Send from my WhatsApp" button instead.
//   - at most OPINION_DAILY_CAP template sends a day across DentistIn
//     (default 200, under Meta's 250 new-chats-a-day starting limit, leaving
//     room for appointment messages); over it, the asker sends it himself.
//   - 3 colleagues per request, 10 a day per asker, a non-member gets at
//     most one request every 3 days from us, and STOP (whatsapp_opt_outs)
//     is always honoured.
//   - only 8 AM to 9 PM IST; outside that the asker sends it himself.
//
// Tables: supabase/migrations/20261201150000_verified_share_opinions.sql.

import { randomBytes } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { after } from 'next/server'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { adminDb, cityNameOf, isMissingColumnError } from '@/lib/national'
import { cleanName, drName } from '@/lib/dentistName'
import { casePath } from '@/lib/caseSlug'
import { addAlert, alertCaseComment, inQuietHours } from '@/lib/networkAlerts'
import { firstReplyWhatsApp } from '@/lib/firstCase'
import { notifyNetwork } from '@/lib/push'
import { sendOpinionRequestWhatsApp, toWhatsAppNumber, whatsAppEnabled } from '@/lib/whatsapp'
import type { AskAnswer } from '@/lib/askDentistIn'

export const MAX_PER_REQUEST = 3
export const MAX_PER_ASKER_DAY = 10
export const NON_MEMBER_GAP_DAYS = 3
export const LINK_DAYS = 14
const DAY_MS = 24 * 3600 * 1000

export function opinionDailyCap(): number {
  const n = Number(process.env.OPINION_DAILY_CAP)
  return Number.isFinite(n) && n >= 0 ? Math.min(n, 1000) : 200
}

export function opinionWhatsAppOn(): boolean {
  return whatsAppEnabled() && process.env.OPINION_WHATSAPP_ENABLED === 'true'
}

export function opinionLink(token: string): string {
  return `${NATIONAL_ORIGIN}/opinion/${token}`
}

function clip(s: string | null | undefined, n: number): string {
  const t = String(s || '').replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t
}

export function phone10(raw: string | null | undefined): string | null {
  const d = toWhatsAppNumber(raw)
  return d ? d.slice(2) : null
}

/** "Dr. Asha Rao" / "asha" → "Asha" for "Hi Dr. {{1}}". */
function firstNameOf(raw: string | null | undefined): string {
  const n = cleanName(String(raw || '').replace(/^\s*dr\.?\s+/i, ''))
  return n.split(' ')[0] || 'Doctor'
}

// ── Who is being asked ───────────────────────────────────────────────

export type Person = { dentistId: string } | { name: string; phone: string }

export interface Target { caseId?: string; askId?: string }

interface ResolvedTarget {
  caseId: string | null
  askId: string | null
  postId: string | null
  topic: string
}

async function resolveTarget(db: SupabaseClient, askerId: string, t: Target): Promise<ResolvedTarget | { error: string }> {
  if (t.caseId) {
    const { data: c } = await db.from('cases').select('id, title, dentist_id, status, discussion_enabled').eq('id', t.caseId).maybeSingle()
    if (!c || c.dentist_id !== askerId) return { error: 'Case not found.' }
    if (c.status !== 'approved' && c.status !== 'pending') return { error: 'This case is not live, so colleagues can’t reply yet.' }
    if (c.discussion_enabled === false) return { error: 'Replies are turned off on this case.' }
    return { caseId: c.id, askId: null, postId: null, topic: clip(c.title, 90) }
  }
  if (t.askId) {
    const { data: q } = await db.from('ask_questions').select('*').eq('id', t.askId).maybeSingle()
    if (!q || q.dentist_id !== askerId || (q.status !== 'answered' && q.status !== 'no_evidence')) return { error: 'Question not found.' }
    // The question also goes on the feed (as "Ask colleagues" did in v1),
    // so verified colleagues' replies have a public home.
    let postId: string | null = (q as any).post_id || null
    if (!postId) {
      const a = (q.answer || {}) as AskAnswer
      const body = q.status === 'answered'
        ? `${q.question}\n\nAsk DentistIn's research summary: ${a.short}\n\nWhat do you do in your practice? ${NATIONAL_ORIGIN}/ask/${q.id}`
        : `${q.question}\n\nI couldn't find strong research on this. What do you do in your practice?`
      const { data: post, error } = await db.from('network_posts').insert({ dentist_id: askerId, kind: 'question', body: body.slice(0, 2000) }).select('id').single()
      if (error || !post) return { error: isMissingColumnError(error) ? 'Asking colleagues opens soon.' : 'Could not save. Please try again.' }
      postId = post.id as string
      await db.from('ask_questions').update({ post_id: postId }).eq('id', q.id).then(() => {}, () => {})
    }
    return { caseId: null, askId: q.id, postId, topic: clip(q.question, 90) }
  }
  return { error: 'Nothing to ask about.' }
}

/** Members whose stored phone or WhatsApp ends in these 10 digits. */
async function memberByPhone(db: SupabaseClient, ten: string): Promise<{ id: string; name: string } | null> {
  const loose = `%${ten.split('').join('%')}%`
  const { data } = await db.from('dentists').select('id, name, phone, whatsapp, is_active').or(`phone.ilike.${loose},whatsapp.ilike.${loose}`).limit(10)
  const d10 = (v: unknown) => String(v || '').replace(/\D/g, '').slice(-10)
  const hit = ((data || []) as Array<Record<string, any>>).find(d => d.is_active !== false && (d10(d.phone) === ten || d10(d.whatsapp) === ten))
  return hit ? { id: hit.id, name: hit.name } : null
}

export interface CreatedRequest {
  id: string
  name: string
  member: boolean
  status: 'sent' | 'not_sent' | 'failed' | 'opted_out' | 'already'
  /** "Send from my WhatsApp" link when we did not send it ourselves. */
  selfSend: string | null
  why?: string
}

export async function createOpinionRequests(opts: {
  asker: { id: string; name: string; city: string | null }
  target: Target
  people: Person[]
  note?: string
}): Promise<{ ok: true; requests: CreatedRequest[] } | { ok: false; error: string; status: number }> {
  const db = adminDb()
  const people = opts.people.slice(0, MAX_PER_REQUEST)
  if (!people.length) return { ok: false, error: 'Pick at least one colleague.', status: 400 }

  // Per-asker daily limit (also tells us whether the table exists).
  const since = new Date(Date.now() - DAY_MS).toISOString()
  const { count: mineToday, error: cErr } = await db.from('opinion_requests').select('id', { count: 'exact', head: true })
    .eq('asker_id', opts.asker.id).gte('created_at', since)
  if (cErr) return isMissingColumnError(cErr)
    ? { ok: false, error: 'Asking colleagues opens soon.', status: 503 }
    : { ok: false, error: 'Could not save. Please try again.', status: 500 }
  if ((mineToday ?? 0) + people.length > MAX_PER_ASKER_DAY) {
    return { ok: false, error: `You can ask up to ${MAX_PER_ASKER_DAY} colleagues a day. Please try again tomorrow.`, status: 429 }
  }

  const askerLabel = `${drName(opts.asker.name, 'A dentist')}${cityNameOf(opts.asker.city) ? ` from ${cityNameOf(opts.asker.city)}` : ''}`
  const target = await resolveTarget(db, opts.asker.id, opts.target)
  if ('error' in target) return { ok: false, error: target.error, status: 400 }

  const note = clip(opts.note, 200) || null
  const waOn = opinionWhatsAppOn() && !inQuietHours()
  let sentToday: number | null = null
  const out: CreatedRequest[] = []
  const seen = new Set<string>()

  for (const p of people) {
    // Who is it?
    let memberId: string | null = null
    let name = ''
    let ten: string | null = null
    if ('dentistId' in p) {
      const { data: d } = await db.from('dentists').select('id, name, phone, whatsapp, is_active').eq('id', p.dentistId).maybeSingle()
      if (!d || d.is_active === false || d.id === opts.asker.id) continue
      memberId = d.id; name = d.name
      ten = phone10((d as any).whatsapp) || phone10((d as any).phone)
    } else {
      ten = phone10(p.phone)
      name = clip(p.name, 60)
      if (!ten || !name) continue
      const m = await memberByPhone(db, ten)
      if (m) {
        if (m.id === opts.asker.id) continue
        memberId = m.id; name = m.name
      }
    }
    const key = memberId || ten || name
    if (seen.has(key)) continue
    seen.add(key)

    // Already asked about this same case / question?
    let dupe = db.from('opinion_requests').select('id, token, status').eq('asker_id', opts.asker.id)
    dupe = target.caseId ? dupe.eq('case_id', target.caseId) : dupe.eq('ask_id', target.askId!)
    dupe = memberId ? dupe.eq('recipient_dentist_id', memberId) : dupe.eq('recipient_phone', ten!)
    const { data: prev } = await dupe.limit(1)
    if (prev && prev.length) {
      out.push({ id: prev[0].id, name: drName(name, name), member: !!memberId, status: 'already', selfSend: selfSendLink(memberId ? null : ten, name, askerLabel, target.topic, prev[0].token) })
      continue
    }

    const token = randomBytes(18).toString('base64url')
    const { data: row, error } = await db.from('opinion_requests').insert({
      token, asker_id: opts.asker.id, case_id: target.caseId, ask_id: target.askId, post_id: target.postId,
      recipient_dentist_id: memberId, recipient_name: name, recipient_phone: ten, note, status: 'created',
    }).select('id').single()
    if (error || !row) { console.error('[opinions] insert failed', error?.message); continue }

    // In-app alert for members ("Dr X asked for your opinion").
    if (memberId) {
      after(() => addAlert({ recipientId: memberId, actorId: opts.asker.id, kind: 'opinion_request', caseId: target.caseId, postId: target.postId, snippet: target.topic }).then(() => {}))
    }

    // Decide whether we send the WhatsApp template ourselves.
    let status: CreatedRequest['status'] = 'not_sent'
    let why = ''
    if (!ten) why = 'no WhatsApp number'
    else if (await optedOut(db, ten)) { status = 'opted_out'; why = 'replied STOP to DentistIn messages' }
    else if (!waOn) why = opinionWhatsAppOn() ? 'quiet hours' : 'auto-send off'
    else {
      if (sentToday === null) {
        const { count } = await db.from('opinion_requests').select('id', { count: 'exact', head: true }).gte('sent_at', since)
        sentToday = count ?? 0
      }
      const recent = memberId ? null : await db.from('opinion_requests').select('id').eq('recipient_phone', ten)
        .gte('sent_at', new Date(Date.now() - NON_MEMBER_GAP_DAYS * DAY_MS).toISOString()).limit(1)
      if (sentToday >= opinionDailyCap()) why = 'daily limit reached'
      else if (recent?.data?.length) why = 'asked recently by DentistIn'
      else {
        const res = await sendOpinionRequestWhatsApp({ phone: ten, firstName: firstNameOf(name), asker: askerLabel, topic: target.topic, link: opinionLink(token) })
        if (res.success) { status = 'sent'; sentToday++ }
        else { status = 'failed'; why = clip((res as any).error, 300) }
      }
    }
    await db.from('opinion_requests').update({
      status, send_error: why || null, sent_at: status === 'sent' ? new Date().toISOString() : null,
    }).eq('id', row.id)

    out.push({
      id: row.id, name: memberId ? drName(name) : name, member: !!memberId, status,
      selfSend: status === 'sent' || status === 'opted_out' ? null : selfSendLink(memberId ? null : ten, name, askerLabel, target.topic, token),
      why: why || undefined,
    })
  }
  if (!out.length) return { ok: false, error: 'Check the names and WhatsApp numbers (10-digit Indian mobile).', status: 400 }
  return { ok: true, requests: out }
}

async function optedOut(db: SupabaseClient, ten: string): Promise<boolean> {
  const { data, error } = await db.from('whatsapp_opt_outs').select('phone10').eq('phone10', ten).maybeSingle()
  return !error && !!data
}

/**
 * wa.me link the asker opens to send the request from their own WhatsApp.
 * For a non-member we use the number the asker typed; for a member we
 * leave the number out (the asker picks the chat), so no dentist's number
 * is ever shown to another dentist.
 */
function selfSendLink(ten: string | null, name: string, _asker: string, topic: string, token: string): string {
  const text = `Hi Dr. ${firstNameOf(name)}, I would value your opinion on this: "${topic}". You can read it and reply in one tap here (no sign-up needed): ${opinionLink(token)}`
  return `https://wa.me/${ten ? `91${ten}` : ''}?text=${encodeURIComponent(text)}`
}

// ── The colleague's side: /opinion/<token> ──────────────────────────

export interface OpinionView {
  id: string
  token: string
  expired: boolean
  repliedAt: string | null
  note: string | null
  recipient: { member: boolean; dentistId: string | null; verified: boolean; name: string }
  asker: { id: string; name: string; slug: string; city: string | null; photo: string | null; verified: boolean; inviteCode: string | null }
  caseTopic: null | {
    id: string; title: string; href: string; specialty: string | null; question: string | null; description: string
    photos: Array<{ url: string; kind: string }>
  }
  askTopic: null | { id: string; question: string; answered: boolean; answer: AskAnswer }
  postId: string | null
}

export async function loadOpinion(token: string): Promise<OpinionView | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null
  const db = adminDb()
  const { data: r, error } = await db.from('opinion_requests').select('*').eq('token', token).maybeSingle()
  if (error || !r) return null
  const [{ data: asker }, recip] = await Promise.all([
    db.from('dentists').select('*').eq('id', r.asker_id).maybeSingle(),
    r.recipient_dentist_id ? db.from('dentists').select('id, name, is_verified, is_active').eq('id', r.recipient_dentist_id).maybeSingle() : Promise.resolve({ data: null as any }),
  ])
  if (!asker) return null

  let caseTopic: OpinionView['caseTopic'] = null
  let askTopic: OpinionView['askTopic'] = null
  if (r.case_id) {
    const { data: c } = await db.from('cases').select('*, dentists!dentist_id(city)').eq('id', r.case_id).maybeSingle()
    if (!c || (c.status !== 'approved' && c.status !== 'pending')) return null
    const { data: photos } = await db.from('case_photos').select('url, kind, months_after, display_order').eq('case_id', c.id).order('display_order').limit(12)
    caseTopic = {
      id: c.id, title: c.title, href: casePath({ id: c.id, title: c.title, city: (c as any).dentists?.city }),
      specialty: c.specialty || null, question: (c as any).question || null,
      description: clip((c as any).description || (c as any).chief_complaint || '', 700),
      photos: ((photos || []) as any[]).filter(p => !p.months_after && p.url).slice(0, 4).map(p => ({ url: p.url, kind: p.kind || '' })),
    }
  } else if (r.ask_id) {
    const { data: q } = await db.from('ask_questions').select('id, question, status, answer').eq('id', r.ask_id).maybeSingle()
    if (!q || (q.status !== 'answered' && q.status !== 'no_evidence')) return null
    askTopic = { id: q.id, question: q.question, answered: q.status === 'answered', answer: (q.answer || { short: '', points: [], caveat: '', sources: [], cases: [] }) as AskAnswer }
  } else return null

  const rd = (recip as any)?.data as Record<string, any> | null
  return {
    id: r.id, token: r.token, note: r.note || null,
    expired: Date.now() - new Date(r.created_at).getTime() > LINK_DAYS * DAY_MS,
    repliedAt: r.replied_at || null,
    recipient: {
      member: !!rd && rd.is_active !== false, dentistId: rd?.id || null,
      verified: !!rd?.is_verified && rd?.is_active !== false,
      name: rd ? drName(rd.name) : String(r.recipient_name || ''),
    },
    asker: {
      id: asker.id, name: drName(asker.name), slug: asker.slug, city: cityNameOf(asker.city), photo: asker.profile_photo || null,
      verified: !!asker.is_verified, inviteCode: (asker as any).invite_code || null,
    },
    caseTopic, askTopic, postId: r.post_id || null,
  }
}

/** First real (non-robot) open of the link. */
export async function markOpened(id: string): Promise<void> {
  await adminDb().from('opinion_requests').update({ opened_at: new Date().toISOString() }).eq('id', id).is('opened_at', null).then(() => {}, () => {})
}

export async function replyToOpinion(token: string, text: string, replyName: string): Promise<{ ok: true; public: boolean } | { ok: false; error: string; status: number }> {
  const v = await loadOpinion(token)
  if (!v) return { ok: false, error: 'This link is not valid any more.', status: 404 }
  if (v.expired) return { ok: false, error: 'This link has expired. Ask your colleague to send a new one.', status: 410 }
  if (v.repliedAt) return { ok: false, error: 'You have already replied. Thank you!', status: 409 }
  const body = text.replace(/\r\n/g, '\n').trim()
  if (body.length < 2) return { ok: false, error: 'Write your opinion first.', status: 400 }
  if (body.length > 1000) return { ok: false, error: 'Keep it under 1,000 characters.', status: 400 }

  const db = adminDb()
  // Claim the reply first so a double tap can't post twice.
  const now = new Date().toISOString()
  const { data: claimed } = await db.from('opinion_requests').update({ replied_at: now, status: 'replied' })
    .eq('id', v.id).is('replied_at', null).select('id')
  if (!claimed || !claimed.length) return { ok: false, error: 'You have already replied. Thank you!', status: 409 }

  const memberId = v.recipient.dentistId
  if (memberId && v.recipient.verified) {
    // Public reply under the verified colleague's name.
    let commentId: string | null = null
    if (v.caseTopic) {
      const caseId = v.caseTopic.id
      const attempts: Record<string, unknown>[] = [{ kind: 'suggestion' }, {}]
      for (const cols of attempts) {
        const { data, error } = await db.from('case_comments').insert({ case_id: caseId, dentist_id: memberId, content: body, ...cols }).select('id').single()
        if (!error && data) { commentId = data.id; break }
        if (!isMissingColumnError(error)) break
      }
      if (commentId) {
        const { count } = await db.from('case_comments').select('id', { count: 'exact', head: true }).eq('case_id', caseId)
        await db.from('cases').update({ comment_count: count ?? 0 }).eq('id', caseId)
        const cid = commentId
        after(async () => {
          await alertCaseComment(caseId, memberId, cid, body, null)
          await firstReplyWhatsApp(caseId, memberId, cid)
        })
      }
    } else if (v.postId) {
      const postId = v.postId
      const { data, error } = await db.from('network_post_replies').insert({ post_id: postId, dentist_id: memberId, body }).select('id').single()
      if (!error && data) {
        commentId = data.id
        const { count } = await db.from('network_post_replies').select('id', { count: 'exact', head: true }).eq('post_id', postId)
        await db.from('network_posts').update({ reply_count: count ?? 1 }).eq('id', postId)
        const cid = data.id as string
        after(() => addAlert({ recipientId: v.asker.id, actorId: memberId, kind: 'post_reply', postId, commentId: cid, snippet: body }).then(() => {}))
      }
    }
    if (commentId) {
      await db.from('opinion_requests').update({ reply_comment_id: commentId }).eq('id', v.id)
      return { ok: true, public: true }
    }
    // Could not post publicly (e.g. replies turned off): keep it private instead.
  }

  const name = clip(replyName, 60) || v.recipient.name || 'A colleague'
  await db.from('opinion_requests').update({ reply_text: body, reply_name: memberId ? v.recipient.name : name }).eq('id', v.id)
  after(async () => {
    if (memberId) {
      await addAlert({ recipientId: v.asker.id, actorId: memberId, kind: v.caseTopic ? 'case_comment' : 'post_reply', caseId: v.caseTopic?.id || null, postId: v.caseTopic ? null : v.postId, snippet: body })
    } else {
      await notifyNetwork(v.asker.id, {
        title: `${drName(name, name)} sent you an opinion`,
        body: clip(body, 90),
        url: v.caseTopic ? `${NATIONAL_ORIGIN}${v.caseTopic.href}#opinions` : `${NATIONAL_ORIGIN}/ask/${v.askTopic?.id}#opinions`,
        tag: `din-opinion-${v.id}`,
      })
    }
  })
  return { ok: true, public: false }
}

// ── The asker's side: who was asked, who replied ─────────────────────

export interface AskedRow {
  id: string
  name: string
  member: boolean
  status: string
  sentAt: string | null
  openedAt: string | null
  repliedAt: string | null
  privateReply: string | null
  publicReply: boolean
  createdAt: string
}

export async function loadAskedFor(askerId: string, t: Target): Promise<AskedRow[] | null> {
  let q = adminDb().from('opinion_requests').select('*').eq('asker_id', askerId)
  q = t.caseId ? q.eq('case_id', t.caseId) : q.eq('ask_id', t.askId || '')
  const { data, error } = await q.order('created_at', { ascending: true }).limit(30)
  if (error) return null // SQL not run yet: hide the panel
  return ((data || []) as any[]).map(r => ({
    id: r.id, name: r.recipient_dentist_id ? drName(r.recipient_name) : String(r.reply_name || r.recipient_name || 'Colleague'),
    member: !!r.recipient_dentist_id, status: r.status, sentAt: r.sent_at, openedAt: r.opened_at, repliedAt: r.replied_at,
    privateReply: r.reply_text || null, publicReply: !!r.reply_comment_id, createdAt: r.created_at,
  }))
}

/** Requests sent to this dentist (for /opinions). */
export async function loadAskedOfMe(dentistId: string): Promise<Array<{ token: string; asker: string; topic: string; repliedAt: string | null; createdAt: string; caseId: string | null; askId: string | null }>> {
  const db = adminDb()
  const { data, error } = await db.from('opinion_requests').select('token, asker_id, case_id, ask_id, replied_at, created_at')
    .eq('recipient_dentist_id', dentistId).gte('created_at', new Date(Date.now() - LINK_DAYS * DAY_MS).toISOString())
    .order('created_at', { ascending: false }).limit(30)
  if (error || !data?.length) return []
  const rows = data as any[]
  const askerIds = Array.from(new Set(rows.map(r => r.asker_id)))
  const caseIds = rows.map(r => r.case_id).filter(Boolean)
  const askIds = rows.map(r => r.ask_id).filter(Boolean)
  const [{ data: people }, { data: cases }, { data: asks }] = await Promise.all([
    db.from('dentists').select('id, name').in('id', askerIds),
    caseIds.length ? db.from('cases').select('id, title').in('id', caseIds) : Promise.resolve({ data: [] as any[] }),
    askIds.length ? db.from('ask_questions').select('id, question').in('id', askIds) : Promise.resolve({ data: [] as any[] }),
  ])
  const pn = new Map(((people || []) as any[]).map(p => [p.id, drName(p.name)]))
  const ct = new Map(((cases || []) as any[]).map(c => [c.id, c.title]))
  const qt = new Map(((asks || []) as any[]).map(q => [q.id, q.question]))
  return rows.map(r => ({
    token: r.token, asker: pn.get(r.asker_id) || 'A dentist',
    topic: clip(r.case_id ? ct.get(r.case_id) : qt.get(r.ask_id), 90) || 'A case',
    repliedAt: r.replied_at, createdAt: r.created_at,
    caseId: r.case_id || null, askId: r.ask_id || null,
  }))
}
