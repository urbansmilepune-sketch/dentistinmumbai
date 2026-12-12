// Activity alerts for the dentistinindia.in network (27 Nov 2026).
//
// "Dr X followed you", "Dr X liked your case", "Dr X replied on your case",
// "Dr X replied to your question", "Dr X marked your reply helpful".
// Each one is a row in network_alerts (SQL: supabase/migrations/
// 20261127150000_network_alerts.sql). They show in the bell and on /alerts,
// and are rolled up into phone alerts and the WhatsApp activity summary
// (src/app/api/cron/activity-summary).
//
// Rules (approved mockup, india-switch-alerts/mockup.html):
//   - never for your own actions
//   - like / follow / helpful count once per person (like, unlike, like = 1);
//     undoing within the hour removes the unseen alert
//   - replies push right away (max 1 per case or post per hour, 8 AM-9 PM
//     IST); everything else waits for the 7 PM summary
//   - alerts carry dentist names and case titles only, never patient details
//
// Everything here is best-effort: it never throws and quietly does nothing
// if the SQL has not been run yet. Call it inside next/server after().

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { casePath } from '@/lib/caseSlug'
import { notifyNetwork } from '@/lib/push'

export type AlertKind = 'follow' | 'case_like' | 'case_comment' | 'post_reply' | 'helpful' | 'opinion_request' | 'recommended' | 'thanks' | 'welcome'
  | 'mentor_request' | 'mentor_accepted' | 'corner_reply' | 'help_offer' | 'help_accepted' | 'teacher_tag'
  | 'milestone_congrats' | 'contest_ask'
  // Tag Colleagues (9 Dec 2026, src/lib/tags.ts): tagged on a case or post / @mentioned in a reply.
  | 'tag' | 'mention'
const ONCE_PER_PERSON: AlertKind[] = ['follow', 'case_like', 'helpful', 'thanks', 'welcome', 'teacher_tag']
// milestone_congrats is one per person per milestone already (milestone_congrats table).
export const REPLY_KINDS: AlertKind[] = ['case_comment', 'post_reply']
export const TAG_KINDS: AlertKind[] = ['tag', 'mention']

export interface AlertPrefs {
  push_replies: boolean
  push_summary: boolean
  whatsapp_summary: boolean
  whatsapp_digest: boolean
  /** Monday "Your week" recap on WhatsApp (src/app/api/cron/week-recap). */
  whatsapp_week: boolean
  /** Off: authors see "viewed privately" instead of this dentist's name. */
  show_my_views: boolean
  /** Phone alerts in the store app for clinic events (new booking, change,
   *  new review). Stored in the same network_alert_prefs column. */
  app_booking: boolean
  app_change: boolean
  app_review: boolean
  /** Private messages from other dentists (3 Dec 2026): phone alert per message. */
  push_messages: boolean
  /** One WhatsApp a day when messages sit unread for 2 hours. */
  whatsapp_messages: boolean
  /** Welcome Squad (6 Dec 2026): tell me when a new dentist posts for the first time. Off unless switched on. */
  welcome_squad: boolean
  /** Tag Colleagues (9 Dec 2026): phone alert when someone tags or mentions me. */
  push_tags: boolean
  /** Tagged cases show on my profile only after I approve them. Off unless switched on. */
  tag_review: boolean
}
export const PREF_KEYS: (keyof AlertPrefs)[] = ['push_replies', 'push_summary', 'whatsapp_summary', 'whatsapp_digest', 'whatsapp_week', 'show_my_views', 'app_booking', 'app_change', 'app_review', 'push_messages', 'whatsapp_messages', 'welcome_squad', 'push_tags', 'tag_review']

export function readPrefs(raw: unknown): AlertPrefs {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    push_replies: p.push_replies !== false,
    push_summary: p.push_summary !== false,
    whatsapp_summary: p.whatsapp_summary !== false,
    whatsapp_digest: p.whatsapp_digest !== false,
    whatsapp_week: p.whatsapp_week !== false,
    show_my_views: p.show_my_views !== false,
    app_booking: p.app_booking !== false,
    app_change: p.app_change !== false,
    app_review: p.app_review !== false,
    push_messages: p.push_messages !== false,
    whatsapp_messages: p.whatsapp_messages !== false,
    welcome_squad: p.welcome_squad === true,
    push_tags: p.push_tags !== false,
    tag_review: p.tag_review === true,
  }
}

// ── IST time helpers ─────────────────────────────────────────────────
const IST_OFFSET_MS = 330 * 60 * 1000
export function istHour(now = Date.now()): number {
  return new Date(now + IST_OFFSET_MS).getUTCHours()
}
export function istWeekday(now = Date.now()): number {
  return new Date(now + IST_OFFSET_MS).getUTCDay() // 0 = Sunday, 1 = Monday
}
/** Phone alerts and WhatsApp only go out 8 AM - 9 PM IST. */
export function inQuietHours(now = Date.now()): boolean {
  const h = istHour(now)
  return h < 8 || h >= 21
}

// ── Writing alerts ───────────────────────────────────────────────────
interface NewAlert {
  recipientId: string | null | undefined
  actorId: string
  kind: AlertKind
  caseId?: string | null
  postId?: string | null
  commentId?: string | null
  snippet?: string | null
}

function clip(s: string | null | undefined, n: number): string {
  const t = String(s || '').replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t
}

/** Saves one alert. Returns true when a new row was written. */
export async function addAlert(a: NewAlert, db: SupabaseClient = adminDb()): Promise<boolean> {
  try {
    if (!a.recipientId || a.recipientId === a.actorId) return false
    if (ONCE_PER_PERSON.includes(a.kind)) {
      let q = db.from('network_alerts').select('id').eq('recipient_id', a.recipientId).eq('actor_id', a.actorId).eq('kind', a.kind)
      if (a.caseId) q = q.eq('case_id', a.caseId)
      if (a.commentId) q = q.eq('comment_id', a.commentId)
      const { data, error } = await q.limit(1)
      if (error) return false // table missing: SQL not run yet
      if (data && data.length) return false
    }
    const { error } = await db.from('network_alerts').insert({
      recipient_id: a.recipientId,
      actor_id: a.actorId,
      kind: a.kind,
      case_id: a.caseId || null,
      post_id: a.postId || null,
      comment_id: a.commentId || null,
      snippet: a.snippet ? clip(a.snippet, 160) : null,
    })
    if (error) return false
    if (REPLY_KINDS.includes(a.kind)) await pushReplyNow(db, a)
    if (TAG_KINDS.includes(a.kind)) await pushTagNow(db, a)
    return true
  } catch (err: any) {
    console.error('[alerts] addAlert failed', err?.message)
    return false
  }
}

/** Unlike / unfollow / un-helpful within the hour: drop the alert they have not seen yet. */
export async function removeAlert(a: Omit<NewAlert, 'snippet' | 'postId'>, db: SupabaseClient = adminDb()): Promise<void> {
  try {
    if (!a.recipientId) return
    let q = db.from('network_alerts').delete()
      .eq('recipient_id', a.recipientId).eq('actor_id', a.actorId).eq('kind', a.kind)
      .is('seen_at', null).gte('created_at', new Date(Date.now() - 3600 * 1000).toISOString())
    if (a.caseId) q = q.eq('case_id', a.caseId)
    if (a.commentId) q = q.eq('comment_id', a.commentId)
    await q
  } catch { /* best effort */ }
}

/** New comment on a case: tell the author and everyone already in the discussion. */
export async function alertCaseComment(caseId: string, actorId: string, commentId: string, content: string, parentId: string | null = null, skip: Set<string> = new Set()): Promise<void> {
  try {
    const db = adminDb()
    const { data: c } = await db.from('cases').select('dentist_id').eq('id', caseId).maybeSingle()
    const { data: earlier } = await db.from('case_comments').select('dentist_id').eq('case_id', caseId).neq('id', commentId).limit(500)
    const recipients = new Set<string>()
    if (c?.dentist_id) recipients.add(c.dentist_id as string)
    // The dentist being answered always hears about it (the bell line then
    // reads "answered your reply"), even past the 500 above.
    if (parentId) {
      const { data: p } = await db.from('case_comments').select('dentist_id').eq('id', parentId).maybeSingle()
      if (p?.dentist_id) recipients.add(p.dentist_id as string)
    }
    for (const r of (earlier || []) as Array<{ dentist_id: string }>) if (r.dentist_id) recipients.add(r.dentist_id)
    recipients.delete(actorId)
    for (const id of skip) recipients.delete(id) // already told: "mentioned you"
    for (const rid of recipients) {
      await addAlert({ recipientId: rid, actorId, kind: 'case_comment', caseId, commentId, snippet: content }, db)
    }
  } catch (err: any) {
    console.error('[alerts] alertCaseComment failed', err?.message)
  }
}

// ── Phone alerts ─────────────────────────────────────────────────────
// Taps open the city dashboard's India sign-in link (the phone alert comes
// from the dentist app on their city site), which lands on /alerts here.
export const PUSH_ALERTS_URL = '/api/auth/india-handoff?next=alerts'

async function pushReplyNow(db: SupabaseClient, a: NewAlert): Promise<void> {
  if (inQuietHours()) return // waits for the next 7 PM summary
  const { data: d } = await db.from('dentists').select('network_alert_prefs').eq('id', a.recipientId!).maybeSingle()
  if (!readPrefs((d as any)?.network_alert_prefs).push_replies) return
  // Max one reply alert per case (or post) per hour.
  let recent = db.from('network_alerts').select('id').eq('recipient_id', a.recipientId!)
    .in('kind', REPLY_KINDS).not('pushed_at', 'is', null).gte('pushed_at', new Date(Date.now() - 3600 * 1000).toISOString())
  recent = a.caseId ? recent.eq('case_id', a.caseId) : recent.eq('post_id', a.postId || '')
  const { data: r } = await recent.limit(1)
  const markPushed = () => {
    let q = db.from('network_alerts').update({ pushed_at: new Date().toISOString() })
      .eq('recipient_id', a.recipientId!).in('kind', REPLY_KINDS).is('pushed_at', null)
    q = a.caseId ? q.eq('case_id', a.caseId) : q.eq('post_id', a.postId || '')
    return q
  }
  if (r && r.length) { await markPushed(); return } // covered by the alert sent in the last hour

  const { data: actor } = await db.from('dentists').select('name').eq('id', a.actorId).maybeSingle()
  let where = 'on your question'
  if (a.caseId) {
    const { data: c } = await db.from('cases').select('title, dentist_id').eq('id', a.caseId).maybeSingle()
    const title = clip((c as any)?.title, 60)
    where = (c as any)?.dentist_id === a.recipientId ? `on your case "${title}"` : `on the case "${title}"`
  } else if (a.postId) {
    const { data: p } = await db.from('network_posts').select('kind').eq('id', a.postId).maybeSingle()
    where = (p as any)?.kind === 'update' ? 'to your update' : 'to your question'
  }
  const sent = await notifyNetwork(a.recipientId!, {
    title: `${drName((actor as any)?.name, 'A dentist')} replied`,
    body: where,
    url: PUSH_ALERTS_URL,
    tag: `din-reply-${a.caseId || a.postId}`,
  })
  if (sent) await markPushed()
}

// Tagged or mentioned: a phone alert right away (Tag Alerts switch, 8 AM-9 PM IST).
async function pushTagNow(db: SupabaseClient, a: NewAlert): Promise<void> {
  try {
    if (inQuietHours()) return // waits for the next 7 PM summary
    const { data: d } = await db.from('dentists').select('network_alert_prefs').eq('id', a.recipientId!).maybeSingle()
    if (!readPrefs((d as any)?.network_alert_prefs).push_tags) return
    const { data: actor } = await db.from('dentists').select('name').eq('id', a.actorId).maybeSingle()
    const who = drName((actor as any)?.name, 'A dentist')
    let body = ''
    if (a.caseId) {
      const { data: c } = await db.from('cases').select('title').eq('id', a.caseId).maybeSingle()
      body = `"${clip((c as any)?.title, 70)}"`
    } else if (a.snippet) {
      body = `"${clip(a.snippet, 70)}"`
    }
    const sent = await notifyNetwork(a.recipientId!, {
      title: a.kind === 'mention' ? `${who} mentioned you` : `${who} tagged you in a ${a.caseId ? 'case' : 'post'}`,
      body: body || 'Open dentistIN to see it',
      url: PUSH_ALERTS_URL,
      tag: `din-tag-${a.caseId || a.postId}`,
    })
    if (sent) {
      let q = db.from('network_alerts').update({ pushed_at: new Date().toISOString() })
        .eq('recipient_id', a.recipientId!).eq('actor_id', a.actorId).eq('kind', a.kind).is('pushed_at', null)
      q = a.caseId ? q.eq('case_id', a.caseId) : q.eq('post_id', a.postId || '')
      await q
    }
  } catch { /* best effort */ }
}

// ── Reading alerts ───────────────────────────────────────────────────
export interface AlertActor { id: string; name: string; slug: string; photo: string | null }
export interface AlertItem {
  key: string
  /** Newer kinds go out as an older one (see APP_KIND), so app builds that don't know them still show them. */
  kind: Exclude<AlertKind, 'thanks' | 'welcome' | 'mentor_request' | 'mentor_accepted' | 'corner_reply' | 'help_offer' | 'help_accepted' | 'teacher_tag' | 'milestone_congrats' | 'tag' | 'mention'>
  actors: AlertActor[]
  /** Total people in a grouped line, e.g. 5 for "Dr A and 4 others liked". */
  count: number
  text: string
  snippet: string | null
  href: string
  at: string
  unseen: boolean
}

interface Row {
  id: string; kind: AlertKind; actor_id: string; case_id: string | null; post_id: string | null
  comment_id: string | null; snippet: string | null; created_at: string; seen_at: string | null
}

// Kinds the current app build knows, for kinds added later (6 Dec 2026).
const APP_KIND: Partial<Record<AlertKind, AlertItem['kind']>> = {
  thanks: 'helpful', welcome: 'case_comment', mentor_request: 'opinion_request', mentor_accepted: 'follow',
  corner_reply: 'post_reply', help_offer: 'opinion_request', help_accepted: 'follow', teacher_tag: 'follow',
  milestone_congrats: 'case_like', tag: 'case_comment', mention: 'case_comment',
}

export async function unseenCount(dentistId: string, db: SupabaseClient = adminDb()): Promise<number> {
  const { count, error } = await db.from('network_alerts').select('id', { count: 'exact', head: true })
    .eq('recipient_id', dentistId).is('seen_at', null)
  return error ? 0 : count ?? 0
}

export async function markAllSeen(dentistId: string, db: SupabaseClient = adminDb()): Promise<void> {
  const now = new Date().toISOString()
  await db.from('network_alerts').update({ seen_at: now }).eq('recipient_id', dentistId).is('seen_at', null)
  await touchNetworkSeen(dentistId, db)
}

/** "Opened dentistinindia.in": the WhatsApp summary skips anything older. */
export async function touchNetworkSeen(dentistId: string, db: SupabaseClient = adminDb()): Promise<void> {
  try { await db.from('dentists').update({ network_seen_at: new Date().toISOString() }).eq('id', dentistId) } catch { /* column missing */ }
}

function andOthers(names: string[], total: number): string {
  if (total <= 1) return names[0]
  if (total === 2 && names.length >= 2) return `${names[0]} and ${names[1]}`
  return `${names[0]} and ${total - 1} others`
}

/** Builds grouped lines for the bell and /alerts. Newest first. */
export async function loadAlerts(dentistId: string, limit = 80, db: SupabaseClient = adminDb()): Promise<AlertItem[]> {
  const { data, error } = await db.from('network_alerts')
    .select('id, kind, actor_id, case_id, post_id, comment_id, snippet, created_at, seen_at')
    .eq('recipient_id', dentistId).order('created_at', { ascending: false }).limit(limit)
  if (error || !data?.length) return []
  const rows = data as Row[]

  const actorIds = Array.from(new Set(rows.map(r => r.actor_id)))
  const caseIds = Array.from(new Set(rows.map(r => r.case_id).filter(Boolean))) as string[]
  const postIds = Array.from(new Set(rows.map(r => r.post_id).filter(Boolean))) as string[]
  const [{ data: people }, { data: cases }, { data: posts }] = await Promise.all([
    db.from('dentists').select('id, name, slug, profile_photo').in('id', actorIds),
    caseIds.length ? db.from('cases').select('id, title, dentist_id, dentists!dentist_id(city)').in('id', caseIds) : Promise.resolve({ data: [] as any[] }),
    postIds.length ? db.from('network_posts').select('id, kind, body').in('id', postIds) : Promise.resolve({ data: [] as any[] }),
  ])
  const actorMap = new Map<string, AlertActor>()
  for (const p of (people || []) as any[]) actorMap.set(p.id, { id: p.id, name: drName(p.name, 'A dentist'), slug: p.slug, photo: p.profile_photo || null })
  // cases has no city column; the URL uses the author's city (same as the case page).
  const caseMap = new Map<string, any>((cases || []).map((c: any) => [c.id, { ...c, city: c.dentists?.city ?? null }]))
  const postMap = new Map<string, any>((posts || []).map((p: any) => [p.id, p]))

  // Replies that answer one of this dentist's own replies (case discussion
  // threads, 30 Nov 2026). Empty until the threads SQL runs.
  const answeredMe = new Set<string>()
  const replyIds = Array.from(new Set(rows.filter(r => r.kind === 'case_comment' && r.comment_id).map(r => r.comment_id as string)))
  if (replyIds.length) {
    const { data: kids, error: kidsErr } = await db.from('case_comments').select('id, parent_id').in('id', replyIds)
    const parentOf = new Map<string, string>()
    if (!kidsErr) for (const k of (kids || []) as any[]) if (k.parent_id) parentOf.set(k.id, k.parent_id)
    const parentIds = Array.from(new Set(parentOf.values()))
    if (parentIds.length) {
      const { data: parents } = await db.from('case_comments').select('id, dentist_id').in('id', parentIds)
      const mineIds = new Set(((parents || []) as any[]).filter(p => p.dentist_id === dentistId).map(p => p.id as string))
      for (const [kid, parent] of parentOf) if (mineIds.has(parent)) answeredMe.add(kid)
    }
  }

  // Group likes per case, helpful marks per case, follows per seen/unseen batch.
  const groups = new Map<string, Row[]>()
  const order: string[] = []
  for (const r of rows) {
    if (!actorMap.has(r.actor_id)) continue
    const fresh = r.seen_at ? 'seen' : 'new'
    const key = r.kind === 'follow' ? `follow:${fresh}`
      : r.kind === 'case_like' ? `like:${r.case_id}:${fresh}`
      : r.kind === 'helpful' ? `helpful:${r.case_id || r.comment_id}:${fresh}`
      : r.kind === 'milestone_congrats' ? `congrats:${r.comment_id}:${fresh}`
      : r.id
    if (!groups.has(key)) { groups.set(key, []); order.push(key) }
    groups.get(key)!.push(r)
  }

  const items: AlertItem[] = []
  for (const key of order) {
    const g = groups.get(key)!
    const first = g[0]
    const actors: AlertActor[] = []
    for (const r of g) { const a = actorMap.get(r.actor_id); if (a && !actors.some(x => x.id === a.id)) actors.push(a) }
    const names = actors.map(a => a.name)
    const who = andOthers(names, actors.length)
    const c = first.case_id ? caseMap.get(first.case_id) : null
    const title = c ? `"${clip(c.title, 70)}"` : 'a case'
    const caseHref = c ? casePath(c) : '/cases'
    const mine = c ? c.dentist_id === dentistId : true
    let text = '', href = '/'
    switch (first.kind) {
      case 'follow':
        text = `${who} started following you`
        // Several people: your own profile shows the follower count (7 Dec 2026).
        href = actors.length === 1 ? `/professional/${actors[0].slug}` : '/professional/me'
        break
      case 'case_like':
        text = `${who} liked your case ${title}`
        href = caseHref
        break
      case 'case_comment':
        text = first.comment_id && answeredMe.has(first.comment_id)
          ? `${who} answered your reply on ${title}`
          : mine ? `${who} replied on your case ${title}` : `${who} also replied on ${title}`
        // Jump straight to the reply (Comments.tsx gives each one this id).
        href = c && first.comment_id ? `${caseHref}#reply-${first.comment_id}` : caseHref
        break
      case 'helpful':
        text = `${who} marked your reply helpful on ${title}`
        href = caseHref
        break
      case 'opinion_request': {
        // "Ask colleagues" (1 Dec 2026). /opinions lists the private reply links.
        const p = first.post_id ? postMap.get(first.post_id) : null
        text = c ? `${who} asked for your opinion on ${title}` : `${who} asked for your opinion${p ? ` on "${clip(p.body, 60)}"` : ''}`
        href = '/opinions'
        break
      }
      case 'contest_ask':
        // DentistIn Contests (5 Dec 2026): snippet holds the entry id.
        text = `${who} asked you to like their contest entry${c ? ` ${title}` : ''}`
        href = first.snippet ? `/contests/e/${first.snippet}` : '/contests'
        break
      case 'recommended':
        // Dentist recommendations (3 Dec 2026): a consultant, or the dentist
        // who listed a course or event. Their own profile lists them.
        text = `${who} recommended you`
        href = '/professional/me#recommended'
        break
      case 'mentor_request':
        text = `${who} asked you to be their mentor`
        href = '/mentors#requests'
        break
      case 'mentor_accepted':
        text = `${who} accepted you as their mentee. Say hello`
        href = '/mentors'
        break
      case 'corner_reply':
        // Ask Anonymously (was the Difficult Patient Corner): answers can be anonymous, so no name.
        text = 'A colleague answered your question in Ask Anonymously'
        href = '/corner'
        break
      case 'help_offer':
        text = `${who} offered to help with your request`
        href = '/help'
        break
      case 'teacher_tag':
        // Batchmates and teachers (6 Dec 2026, round 2).
        text = `${who} says you trained them. Thank you, teacher`
        href = '/professional/me#taught'
        break
      case 'help_accepted':
        text = `${who} accepted your offer to help. You can now call each other`
        href = '/help'
        break
      case 'welcome': {
        // Welcome Squad (6 Dec 2026): a new dentist's first case or post.
        const p = first.post_id ? postMap.get(first.post_id) : null
        text = c ? `${who} just posted their first case ${title}. Be the first to welcome them`
          : `${who} just posted for the first time${p ? `: "${clip(p.body, 60)}"` : ''}. Be the first to welcome them`
        href = c ? caseHref : p ? `/posts/${p.id}` : '/'
        break
      }
      case 'thanks': {
        // Say Thanks (6 Dec 2026): one line per thanks, with their note.
        const p = first.post_id ? postMap.get(first.post_id) : null
        text = c ? `${who} thanked you for your reply on ${title}`
          : p ? `${who} thanked you for your answer on "${clip(p.body, 60)}"` : `${who} thanked you`
        href = c && first.comment_id ? `${caseHref}#reply-${first.comment_id}` : p ? `/posts/${p.id}` : '/professional/me#thanks'
        break
      }
      case 'milestone_congrats': {
        // Milestones (6 Dec 2026): snippet holds the milestone title.
        const t = first.snippet || ''
        text = t === 'Birthday' ? `${who} wished you a happy birthday` : `${who} congratulated you${t ? ` on "${clip(t, 60)}"` : ''}`
        href = '/milestones'
        break
      }
      case 'tag':
      case 'mention': {
        // Tag Colleagues (9 Dec 2026).
        const p = first.post_id ? postMap.get(first.post_id) : null
        const what = c ? `a case ${title}` : p ? `a post "${clip(p.body, 60)}"` : 'a post'
        text = first.kind === 'tag' ? `${who} tagged you in ${what}`
          : `${who} mentioned you in a reply on ${c ? title : p ? `"${clip(p.body, 60)}"` : 'a post'}`
        href = c ? (first.kind === 'mention' && first.comment_id ? `${caseHref}#reply-${first.comment_id}` : caseHref)
          : p ? `/posts/${p.id}` : '/'
        break
      }
      case 'post_reply': {
        const p = first.post_id ? postMap.get(first.post_id) : null
        text = `${who} replied to your ${p?.kind === 'update' ? 'update' : 'question'}${p ? ` "${clip(p.body, 60)}"` : ''}`
        // A page for one post since 7 Dec 2026 (website /posts/<id>, app post-view).
        href = p ? `/posts/${p.id}` : '/'
        break
      }
    }
    // Corner replies can be anonymous: never show who replied.
    if (first.kind === 'corner_reply') actors.splice(0, actors.length, { id: 'colleague', name: 'A colleague', slug: '', photo: null })
    items.push({
      key, kind: APP_KIND[first.kind] ?? (first.kind as AlertItem['kind']), actors: actors.slice(0, 3), count: actors.length, text,
      snippet: REPLY_KINDS.includes(first.kind) || ['recommended', 'thanks', 'corner_reply', 'help_offer', 'mentor_request', 'teacher_tag', 'mention'].includes(first.kind) ? first.snippet : null,
      href, at: first.created_at, unseen: g.some(r => !r.seen_at),
    })
  }
  return items
}

/**
 * One line for the WhatsApp / 7 PM phone summary, e.g.
 * '2 new followers, 3 likes and 1 reply on "Immediate implant, lower 6"'.
 */
export function summaryLine(rows: Array<{ kind: AlertKind; case_id: string | null }>, caseTitles: Map<string, string>): string {
  const n = (k: AlertKind[]) => rows.filter(r => k.includes(r.kind)).length
  const follows = n(['follow']), likes = n(['case_like']), replies = n(['case_comment', 'post_reply']), helpful = n(['helpful'])
  const asks = n(['opinion_request']), recs = n(['recommended']), thanks = n(['thanks'])
  const parts: string[] = []
  const welcomes = n(['welcome']), congrats = n(['milestone_congrats']), tags = n(['tag', 'mention'])
  if (tags) parts.push(`${tags} tag${tags === 1 ? '' : 's'} from colleagues`)
  if (congrats) parts.push(`${congrats} congratulation${congrats === 1 ? '' : 's'} from colleagues`)
  if (welcomes) parts.push(`${welcomes} new colleague${welcomes === 1 ? '' : 's'} to welcome`)
  if (thanks) parts.push(`${thanks} thank-you${thanks === 1 ? '' : 's'} from colleagues`)
  if (recs) parts.push(`${recs} new recommendation${recs === 1 ? '' : 's'}`)
  if (asks) parts.push(`${asks} request${asks === 1 ? '' : 's'} for your opinion`)
  if (follows) parts.push(`${follows} new follower${follows === 1 ? '' : 's'}`)
  if (likes) parts.push(`${likes} like${likes === 1 ? '' : 's'}`)
  if (replies) parts.push(`${replies} repl${replies === 1 ? 'y' : 'ies'}`)
  if (helpful) parts.push(`${helpful} helpful mark${helpful === 1 ? '' : 's'}`)
  if (!parts.length) return ''
  let line = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
  const caseIds = Array.from(new Set(rows.filter(r => r.kind !== 'follow' && r.kind !== 'post_reply' && r.kind !== 'opinion_request' && r.kind !== 'recommended' && r.kind !== 'thanks' && r.kind !== 'welcome' && !(['mentor_request', 'mentor_accepted', 'corner_reply', 'help_offer', 'help_accepted', 'teacher_tag'] as AlertKind[]).includes(r.kind)).map(r => r.case_id).filter(Boolean))) as string[]
  const onlyCase = caseIds.length === 1 && !rows.some(r => r.kind === 'post_reply') ? caseTitles.get(caseIds[0]) : null
  if (onlyCase) line += ` on "${clip(onlyCase, 60)}"`
  return line
}
