// Dentist blocks (1 Dec 2026, store requirement): a dentist can hide
// everything another dentist posts. Read with the service role. Until the
// store-safety SQL runs the table is missing and nobody is blocked.

import type { SupabaseClient } from '@supabase/supabase-js'

export async function loadBlockedIds(db: SupabaseClient, viewerId: string | null | undefined): Promise<Set<string>> {
  if (!viewerId) return new Set()
  const { data, error } = await db.from('dentist_blocks').select('blocked_id').eq('blocker_id', viewerId).limit(1000)
  if (error) return new Set()
  return new Set((data || []).map((r: { blocked_id: string }) => r.blocked_id))
}
