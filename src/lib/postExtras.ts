/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped */
// Poll counts, the viewer's votes and likes for posts (App Home v2, 3 Dec
// 2026). Every read returns empty until the Home v2 SQL has run.
import type { SupabaseClient } from '@supabase/supabase-js'

/** Votes per choice for each post id. */
export async function pollCounts(db: SupabaseClient, postIds: string[]): Promise<Map<string, number[]>> {
  const out = new Map<string, number[]>()
  if (!postIds.length) return out
  const { data, error } = await db.from('network_post_votes').select('post_id, option_index').in('post_id', postIds).limit(5000)
  if (error) return out
  for (const r of (data || []) as Array<{ post_id: string; option_index: number }>) {
    const list = out.get(r.post_id) || [0, 0, 0, 0]
    if (r.option_index >= 0 && r.option_index < 4) list[r.option_index]++
    out.set(r.post_id, list)
  }
  return out
}

/** The viewer's own vote and like on each post. */
export async function viewerPostState(db: SupabaseClient, viewerId: string, postIds: string[]) {
  const votes = new Map<string, number>()
  const liked = new Set<string>()
  if (!postIds.length) return { votes, liked }
  const [v, l] = await Promise.all([
    db.from('network_post_votes').select('post_id, option_index').eq('dentist_id', viewerId).in('post_id', postIds),
    db.from('network_post_likes').select('post_id').eq('dentist_id', viewerId).in('post_id', postIds),
  ])
  if (!v.error) for (const r of (v.data || []) as any[]) votes.set(r.post_id, r.option_index)
  if (!l.error) for (const r of (l.data || []) as any[]) liked.add(r.post_id)
  return { votes, liked }
}
