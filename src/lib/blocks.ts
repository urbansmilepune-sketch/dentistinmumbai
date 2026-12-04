// Dentist blocks (1 Dec 2026, store requirement): a dentist can hide
// everything another dentist posts. Read with the service role. Until the
// store-safety SQL runs the table is missing and nobody is blocked.
//
// Both ways (4 Dec 2026): the set holds dentists you blocked AND dentists
// who blocked you, so neither sees the other's cases, posts or replies.

import type { SupabaseClient } from '@supabase/supabase-js'

export async function loadBlockedIds(db: SupabaseClient, viewerId: string | null | undefined): Promise<Set<string>> {
  if (!viewerId) return new Set()
  const [mine, theirs] = await Promise.all([
    db.from('dentist_blocks').select('blocked_id').eq('blocker_id', viewerId).limit(1000),
    db.from('dentist_blocks').select('blocker_id').eq('blocked_id', viewerId).limit(1000),
  ])
  if (mine.error) return new Set()
  return new Set([
    ...(mine.data || []).map((r: { blocked_id: string }) => r.blocked_id),
    ...(theirs.error ? [] : (theirs.data || []).map((r: { blocker_id: string }) => r.blocker_id)),
  ])
}
