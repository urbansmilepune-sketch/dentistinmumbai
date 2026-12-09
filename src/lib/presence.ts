// Live users + minutes + page use (CEO admin, 9 Dec 2026).
//
// One write, web_activity_ping() in
// supabase/migrations/20261209170000_ceo_usage_tracking.sql, called with the
// service role. Before that SQL runs the call fails quietly and nothing breaks.

import type { SupabaseClient } from '@supabase/supabase-js'

export type Surface = 'clinic' | 'india' | 'app'

let warned = false

/** Low-cardinality page key: the first useful path segment, letters/digits/dashes only. */
export function pageKey(surface: Surface, path: unknown): string {
  if (typeof path !== 'string') return 'home'
  let p = path.split('?')[0].toLowerCase()
  if (surface === 'clinic') p = p.replace(/^\/for-dentists\/dashboard/, '')
  if (surface === 'app') p = p.replace(/\/\([a-z-]+\)/g, '') // expo-router groups like /(tabs)
  const seg = p.split('/').filter(Boolean)[0] || 'home'
  return seg.replace(/[^a-z0-9-]/g, '').slice(0, 40) || 'home'
}

export async function recordPresence(
  db: SupabaseClient,
  dentistId: string,
  opts: { surface: Surface; page: string; seconds?: number; newPage?: boolean },
): Promise<void> {
  const seconds = Math.max(0, Math.min(120, Math.round(Number(opts.seconds) || 0)))
  const { error } = await db.rpc('web_activity_ping', {
    p_dentist: dentistId, p_surface: opts.surface, p_page: opts.page, p_seconds: seconds, p_new_page: !!opts.newPage,
  })
  if (error && !warned) {
    warned = true
    console.error('[presence] not recorded (run ceo-admin/1-run-in-supabase.sql?)', error.message)
  }
}
