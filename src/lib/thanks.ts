// "Say Thanks" (6 Dec 2026, features dentists will love, batch 1).
//
// A dentist thanks a colleague for a reply that helped them, on a case or
// on a post, with an optional short note. Profiles show "Helped N
// colleagues": the number of different dentists who thanked them or marked
// one of their replies helpful. Table: dentist_thanks (SQL
// supabase/migrations/20261206170000_thanks.sql). Every read tolerates the
// table being missing, so nothing breaks before the SQL runs.

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, isMissingColumnError } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { shownPhoto } from '@/lib/networkPrivacy'

/* eslint-disable @typescript-eslint/no-explicit-any */

import { NOTE_MAX } from '@/lib/thanksShared'

export interface ThankNote {
  id: string
  note: string
  at: string
  from: { name: string; slug: string; photo: string | null }
}

/** Dentists who thanked this dentist (ids), and the latest visible notes. */
export async function loadThanksFor(dentistId: string, db: SupabaseClient = adminDb(), notes = 6): Promise<{ fromIds: Set<string>; notes: ThankNote[]; enabled: boolean }> {
  const { data, error } = await db.from('dentist_thanks')
    .select('id, from_id, note, created_at, hidden')
    .eq('to_id', dentistId).order('created_at', { ascending: false }).limit(2000)
  if (error) return { fromIds: new Set(), notes: [], enabled: !isMissingColumnError(error) }
  const rows = (data || []) as Array<{ id: string; from_id: string; note: string | null; created_at: string; hidden: boolean }>
  const visible = rows.filter(r => !r.hidden)
  const fromIds = new Set(visible.map(r => r.from_id))
  const withNotes = visible.filter(r => (r.note || '').trim()).slice(0, notes)
  let out: ThankNote[] = []
  if (withNotes.length) {
    const { data: people } = await db.from('dentists')
      .select('id, name, slug, profile_photo, network_privacy, is_active')
      .in('id', Array.from(new Set(withNotes.map(r => r.from_id))))
    const map = new Map<string, any>(((people || []) as any[]).map(p => [p.id, p]))
    out = withNotes.filter(r => map.get(r.from_id)?.is_active !== false && map.has(r.from_id)).map(r => {
      const p = map.get(r.from_id)
      return { id: r.id, note: String(r.note).trim(), at: r.created_at, from: { name: drName(p.name), slug: p.slug, photo: shownPhoto(p) } }
    })
  }
  return { fromIds, notes: out, enabled: true }
}

/** Which of these replies the viewer has already thanked. */
export async function viewerThanked(
  viewerId: string,
  ids: { caseCommentIds?: string[]; postReplyIds?: string[] },
  db: SupabaseClient = adminDb(),
): Promise<Set<string>> {
  const out = new Set<string>()
  const cc = (ids.caseCommentIds || []).filter(Boolean)
  const pr = (ids.postReplyIds || []).filter(Boolean)
  try {
    for (let i = 0; i < cc.length; i += 300) {
      const { data, error } = await db.from('dentist_thanks').select('case_comment_id')
        .eq('from_id', viewerId).in('case_comment_id', cc.slice(i, i + 300))
      if (error) return out
      for (const r of (data || []) as any[]) out.add(r.case_comment_id)
    }
    for (let i = 0; i < pr.length; i += 300) {
      const { data, error } = await db.from('dentist_thanks').select('post_reply_id')
        .eq('from_id', viewerId).in('post_reply_id', pr.slice(i, i + 300))
      if (error) return out
      for (const r of (data || []) as any[]) out.add(r.post_reply_id)
    }
  } catch { /* table missing */ }
  return out
}

export function cleanNote(raw: unknown): string | null {
  const t = String(raw ?? '').replace(/\s+/g, ' ').trim()
  if (!t) return null
  return t.slice(0, NOTE_MAX)
}
