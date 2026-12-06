// Small helpers for admin forms that take a pasted link or slug (6 Dec 2026).
import type { SupabaseClient } from '@supabase/supabase-js'
import { isCaseUuid, shortIdFromSlug, uuidRangeForShortId } from '@/lib/caseSlug'

/** "https://dentistinindia.in/professional/dr-a-b" or "dr-a-b" → the dentist row. */
export async function dentistFromRef(db: SupabaseClient, ref: string): Promise<{ id: string; name: string; slug: string } | null> {
  const s = String(ref || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '')
  if (!s) return null
  const slug = s.includes('/') ? s.split('/').pop()! : s
  if (!slug) return null
  const { data } = await db.from('dentists').select('id, name, slug').eq('slug', slug).limit(1)
  return (data?.[0] as { id: string; name: string; slug: string }) || null
}

/** A case link, slug or UUID → the case row. */
export async function caseFromRef(db: SupabaseClient, ref: string): Promise<{ id: string; title: string; dentist_id: string } | null> {
  const s = String(ref || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '')
  if (!s) return null
  const last = s.includes('/') ? s.split('/').pop()! : s
  if (isCaseUuid(last)) {
    const { data } = await db.from('cases').select('id, title, dentist_id').eq('id', last).maybeSingle()
    return (data as { id: string; title: string; dentist_id: string }) || null
  }
  const short = shortIdFromSlug(last)
  if (!short) return null
  const r = uuidRangeForShortId(short)
  const { data } = await db.from('cases').select('id, title, dentist_id').gte('id', r.from).lte('id', r.to).limit(1)
  return (data?.[0] as { id: string; title: string; dentist_id: string }) || null
}
