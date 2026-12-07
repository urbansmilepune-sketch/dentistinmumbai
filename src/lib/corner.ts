// Difficult Patient Corner (6 Dec 2026, features dentists will love, batch 3).
//
// A private, dentists-only space to ask "how would you handle this?" about
// difficult patients, payments, complaints and stress. Posts are anonymous
// by default ("A dentist in Pune"); replies can be too. Never shown to
// patients, Google or the public case library. No patient names, phone
// numbers or emails: the server refuses text that looks like one.
// Tables: corner_posts, corner_replies, corner_reports (SQL dentists-love/3).

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, cityNameOf } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { shownPhoto } from '@/lib/networkPrivacy'
import { loadBlockedIds } from '@/lib/blocks'

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface CornerAuthor { anonymous: boolean; name: string; slug: string | null; photo: string | null; mine: boolean }
export interface CornerReply { id: string; body: string; at: string; author: CornerAuthor }
export interface CornerPost { id: string; body: string; at: string; author: CornerAuthor; replies: CornerReply[] }

/** Reason the text can't be posted, or null. Keeps patient details out. */
export function privacyProblem(text: string): string | null {
  if (/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/.test(text)) return 'Please remove the phone number. Never share patient details here.'
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(text)) return 'Please remove the email address. Never share patient details here.'
  if (/\b(?:[Mm]r|[Mm]rs|[Mm]s|[Mm]iss|[Ss]mt|[Ss]hri)\.?\s+[A-Z][a-z]+/.test(text)) return 'Please remove the patient’s name. Say "a patient" or "a 40-year-old man" instead.'
  return null
}

function who(d: any, anonymous: boolean, viewerId: string): CornerAuthor {
  const mine = d?.id === viewerId
  if (anonymous) {
    const city = cityNameOf(d?.city)
    return { anonymous: true, name: mine ? 'You (anonymous)' : city ? `A dentist in ${city}` : 'A dentist', slug: null, photo: null, mine }
  }
  return { anonymous: false, name: mine ? 'You' : drName(d?.name), slug: d?.slug || null, photo: shownPhoto(d), mine }
}

export async function loadCorner(viewerId: string, db: SupabaseClient = adminDb()): Promise<{ posts: CornerPost[]; enabled: boolean }> {
  const { data, error } = await db.from('corner_posts')
    .select('id, body, anonymous, created_at, dentist_id, dentists(id, name, slug, city, profile_photo, network_privacy)')
    .eq('status', 'live').gte('created_at', new Date(Date.now() - 90 * 86400000).toISOString())
    .order('created_at', { ascending: false }).limit(40)
  if (error) return { posts: [], enabled: false }
  const blocked = await loadBlockedIds(db, viewerId)
  const posts = ((data || []) as any[]).filter(p => !blocked.has(p.dentist_id))
  const replies = new Map<string, CornerReply[]>()
  if (posts.length) {
    const { data: rs } = await db.from('corner_replies')
      .select('id, post_id, body, anonymous, created_at, dentist_id, dentists(id, name, slug, city, profile_photo, network_privacy)')
      .in('post_id', posts.map(p => p.id)).order('created_at', { ascending: true }).limit(1000)
    for (const r of (rs || []) as any[]) {
      if (blocked.has(r.dentist_id)) continue
      const list = replies.get(r.post_id) || []
      list.push({ id: r.id, body: r.body, at: r.created_at, author: who(r.dentists, !!r.anonymous, viewerId) })
      replies.set(r.post_id, list)
    }
  }
  return {
    enabled: true,
    posts: posts.map(p => ({ id: p.id, body: p.body, at: p.created_at, author: who(p.dentists, !!p.anonymous, viewerId), replies: replies.get(p.id) || [] })),
  }
}
