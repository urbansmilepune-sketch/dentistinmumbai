/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows with joined columns */
// Tag Colleagues (9 Dec 2026, approved mockup
// https://claude.ai/artifact/6QnYEom9LnaoKkDwWZXrA9).
//
// A dentist tags colleagues on a case or a Home post (Tag Colleagues chips),
// or @mentions them in a reply. Each tagged dentist gets an alert ('tag' or
// 'mention' in network_alerts) and the case shows on their profile under
// Tagged. The tagged dentist decides the rest:
//   - Remove Me / Hide From My Profile / Stop Dr X Tagging Me (tagger not told)
//   - Settings › Tags: Who Can Tag Me (all / people I follow / nobody),
//     Tag Alerts (phone alert), Review Tags First (pending until they approve)
// Anti-spam: 10 tags per case or post, 30 tags a day per dentist, one alert
// per item per person, blocked dentists (either way) can't tag.
//
// Tables: dentist_tags, dentist_tag_blocks (supabase/migrations/
// 20261209120000_dentist_tags.sql). Everything here is best-effort: before
// that SQL runs, tagging quietly does nothing and pages show no tags.

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, cityNameOf } from '@/lib/national'
import { casePath } from '@/lib/caseSlug'
import { addAlert } from '@/lib/networkAlerts'
import { loadBlockedIds } from '@/lib/blocks'
import { drName } from '@/lib/dentistName'
import { shownPhoto } from '@/lib/networkPrivacy'

export type TagTarget = 'case' | 'post' | 'case_comment' | 'post_reply'
export type TagRule = 'all' | 'follow' | 'none'

export const MAX_TAGS_PER_ITEM = 10
export const MAX_TAGS_PER_DAY = 30

/** A tagged dentist as pages show them. status is 'pending' only for the viewer's own tag. */
export interface TagPerson { tagId: string; id: string; name: string; slug: string; status: 'live' | 'pending'; hidden: boolean }

export interface TagSettings { who: TagRule; alerts: boolean; review: boolean }

/** Tag settings are kept in dentists.network_alert_prefs (tag_who, push_tags, tag_review). */
export function readTagSettings(raw: unknown): TagSettings {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const who = p.tag_who === 'follow' || p.tag_who === 'none' ? p.tag_who : 'all'
  return { who, alerts: p.push_tags !== false, review: p.tag_review === true }
}

/** Ids from a list that the client sent: uuids, no repeats, not me. */
export function cleanTagIds(raw: unknown, selfId: string): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  for (const v of raw) {
    if (typeof v !== 'string' || !/^[0-9a-f-]{36}$/i.test(v) || v === selfId || out.includes(v)) continue
    out.push(v)
  }
  return out.slice(0, MAX_TAGS_PER_ITEM)
}

/**
 * Of `ids`, the dentists `taggerId` may tag: active, not blocked either way,
 * not stopped by them, and allowed by their Who Can Tag Me rule.
 * Returns each one with their settings.
 */
export async function taggableAmong(db: SupabaseClient, taggerId: string, ids: string[]): Promise<Map<string, TagSettings>> {
  const ok = new Map<string, TagSettings>()
  if (!ids.length) return ok
  const [{ data: people }, blocked, stops, follows] = await Promise.all([
    db.from('dentists').select('id, is_active, network_alert_prefs').in('id', ids),
    loadBlockedIds(db, taggerId),
    db.from('dentist_tag_blocks').select('dentist_id').eq('tagger_id', taggerId).in('dentist_id', ids),
    // "People I follow": the tagged dentist follows the tagger.
    db.from('dentist_follows').select('follower_id').eq('following_id', taggerId).in('follower_id', ids),
  ])
  const stopped = new Set(((stops.data || []) as Array<{ dentist_id: string }>).map(r => r.dentist_id))
  const followsMe = new Set(((follows.data || []) as Array<{ follower_id: string }>).map(r => r.follower_id))
  for (const p of (people || []) as Array<{ id: string; is_active: boolean; network_alert_prefs: unknown }>) {
    if (!p.is_active || blocked.has(p.id) || stopped.has(p.id)) continue
    const s = readTagSettings(p.network_alert_prefs)
    if (s.who === 'none' || (s.who === 'follow' && !followsMe.has(p.id))) continue
    ok.set(p.id, s)
  }
  return ok
}

interface SaveTags {
  taggerId: string
  target: TagTarget
  targetId: string
  caseId?: string | null
  postId?: string | null
  ids: string[]
  /** Text for the alert line (a reply's words, or a post's first words). Never patient details. */
  snippet?: string | null
}

/**
 * Saves tags on a new case, post or reply and sends the alerts. Never throws.
 * Returns the ids that were tagged.
 */
export async function saveTags(a: SaveTags, db: SupabaseClient = adminDb()): Promise<string[]> {
  try {
    let ids = a.ids.filter(id => id !== a.taggerId).slice(0, MAX_TAGS_PER_ITEM)
    if (!ids.length) return []
    // 30 a day per dentist.
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString()
    const { count, error: cErr } = await db.from('dentist_tags').select('id', { count: 'exact', head: true })
      .eq('tagger_id', a.taggerId).gte('created_at', since)
    if (cErr) return [] // SQL not run yet
    const room = Math.max(0, MAX_TAGS_PER_DAY - (count ?? 0))
    ids = ids.slice(0, room)
    if (!ids.length) return []

    const allowed = await taggableAmong(db, a.taggerId, ids)
    const rows = ids.filter(id => allowed.has(id)).map(id => ({
      tagger_id: a.taggerId, tagged_id: id, target: a.target, target_id: a.targetId,
      case_id: a.caseId || null, post_id: a.postId || null,
      status: allowed.get(id)!.review ? 'pending' : 'live',
    }))
    if (!rows.length) return []
    const { data, error } = await db.from('dentist_tags')
      .upsert(rows, { onConflict: 'target,target_id,tagged_id', ignoreDuplicates: true })
      .select('tagged_id')
    if (error) return []
    const done = ((data || []) as Array<{ tagged_id: string }>).map(r => r.tagged_id)
    const kind = a.target === 'case' || a.target === 'post' ? 'tag' : 'mention'
    for (const id of done) {
      await addAlert({
        recipientId: id, actorId: a.taggerId, kind,
        caseId: a.caseId || null, postId: a.postId || null,
        commentId: kind === 'mention' ? a.targetId : null,
        snippet: a.snippet || null,
      }, db)
    }
    return done
  } catch (err: any) {
    console.error('[tags] saveTags failed', err?.message)
    return []
  }
}

/**
 * Tagged dentists on each of `targetIds`. Live tags for everyone; a pending
 * tag only when it is the viewer's own (so they can approve it).
 */
export async function loadTags(db: SupabaseClient, target: TagTarget, targetIds: string[], viewerId?: string | null): Promise<Map<string, TagPerson[]>> {
  const out = new Map<string, TagPerson[]>()
  if (!targetIds.length) return out
  try {
    const { data, error } = await db.from('dentist_tags')
      .select('id, target_id, tagged_id, status, hidden_on_profile, created_at, dentists!dentist_tags_tagged_id_fkey(id, name, slug)')
      .eq('target', target).in('target_id', targetIds).neq('status', 'removed')
      .order('created_at', { ascending: true }).limit(1000)
    if (error) return out
    for (const r of (data || []) as any[]) {
      if (r.status === 'pending' && r.tagged_id !== viewerId) continue
      if (!r.dentists) continue
      const list = out.get(r.target_id) || []
      list.push({ tagId: r.id, id: r.tagged_id, name: drName(r.dentists.name, 'A dentist'), slug: r.dentists.slug, status: r.status, hidden: !!r.hidden_on_profile })
      out.set(r.target_id, list)
    }
  } catch { /* table missing */ }
  return out
}

/** Cases and posts a dentist is tagged in, for the Tagged section of their profile. */
export interface TaggedItem {
  tagId: string
  kind: 'case' | 'post'
  id: string
  title: string
  href: string
  by: { name: string; slug: string }
  at: string
  hidden: boolean
  pending: boolean
}

export async function loadTaggedIn(db: SupabaseClient, dentistId: string, opts: { own: boolean; limit?: number }): Promise<TaggedItem[]> {
  try {
    let q = db.from('dentist_tags')
      .select('id, target, target_id, status, hidden_on_profile, created_at, tagger:dentists!dentist_tags_tagger_id_fkey(name, slug)')
      .eq('tagged_id', dentistId).in('target', ['case', 'post']).neq('status', 'removed')
      .order('created_at', { ascending: false }).limit(opts.limit ?? 30)
    if (!opts.own) q = q.eq('status', 'live').eq('hidden_on_profile', false)
    const { data, error } = await q
    if (error || !data?.length) return []
    const rows = data as any[]
    const caseIds = rows.filter(r => r.target === 'case').map(r => r.target_id)
    const postIds = rows.filter(r => r.target === 'post').map(r => r.target_id)
    const [{ data: cases }, { data: posts }] = await Promise.all([
      caseIds.length ? db.from('cases').select('id, title, status, dentists!dentist_id(city)').in('id', caseIds) : Promise.resolve({ data: [] as any[] }),
      postIds.length ? db.from('network_posts').select('id, body, status').in('id', postIds) : Promise.resolve({ data: [] as any[] }),
    ])
    const caseMap = new Map<string, any>((cases || []).map((c: any) => [c.id, c]))
    const postMap = new Map<string, any>((posts || []).map((p: any) => [p.id, p]))
    const items: TaggedItem[] = []
    for (const r of rows) {
      const by = { name: drName(r.tagger?.name, 'A dentist'), slug: r.tagger?.slug || '' }
      const base = { tagId: r.id, by, at: r.created_at, hidden: !!r.hidden_on_profile, pending: r.status === 'pending' }
      if (r.target === 'case') {
        const c = caseMap.get(r.target_id)
        if (!c || c.status !== 'approved') continue
        items.push({ ...base, kind: 'case', id: c.id, title: c.title, href: casePath({ id: c.id, title: c.title, city: c.dentists?.city }) })
      } else {
        const p = postMap.get(r.target_id)
        if (!p || p.status !== 'live') continue
        const t = String(p.body || '').replace(/\s+/g, ' ').trim()
        items.push({ ...base, kind: 'post', id: p.id, title: t.length > 90 ? t.slice(0, 89) + '…' : t, href: `/posts/${p.id}` })
      }
    }
    return items
  } catch {
    return []
  }
}

/** Dentists the viewer can tag whose name matches `q` (people they follow first). */
export interface TagCandidate { id: string; name: string; slug: string; photo: string | null; line: string; follow: boolean }

export async function searchTaggable(db: SupabaseClient, viewerId: string, q: string, limit = 8): Promise<TagCandidate[]> {
  const term = q.replace(/^@/, '').replace(/^\s*(dr|doctor)(\.\s*|\s+)/i, '').replace(/[%_,()]/g, ' ').trim()
  const { data: fol } = await db.from('dentist_follows').select('following_id').eq('follower_id', viewerId).limit(1000)
  const following = new Set(((fol || []) as Array<{ following_id: string }>).map(r => r.following_id))
  let query = db.from('dentists')
    .select('id, name, slug, city, specialization, profile_photo, network_privacy, network_claimed_at')
    .eq('is_active', true).neq('id', viewerId)
  if (term.length >= 1) query = query.ilike('name', `%${term}%`)
  else if (following.size) query = query.in('id', Array.from(following).slice(0, 200))
  else return []
  const { data, error } = await query.order('network_claimed_at', { ascending: false, nullsFirst: false }).limit(40)
  if (error) return []
  const rows = (data || []) as any[]
  const allowed = await taggableAmong(db, viewerId, rows.map(r => r.id))
  const out: TagCandidate[] = rows.filter(r => allowed.has(r.id)).map(r => ({
    id: r.id, name: drName(r.name, 'A dentist'), slug: r.slug, photo: shownPhoto(r),
    line: [r.specialization, cityNameOf(r.city)].filter(Boolean).join(' · '),
    follow: following.has(r.id),
  }))
  out.sort((a, b) => Number(b.follow) - Number(a.follow))
  return out.slice(0, limit)
}

/** Live tag ids that still appear as "@Name" in the text (a tag deleted from the text is dropped). */
export function tagsInText(text: string, people: Array<{ id: string; name: string }>): string[] {
  return people.filter(p => text.includes(`@${p.name}`)).map(p => p.id)
}
