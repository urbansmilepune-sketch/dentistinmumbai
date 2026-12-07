// Edit your own comment, reply or message (7 Dec 2026). Only the author can
// edit, there is no time limit, and an edited one shows a small "Edited"
// mark (edited_at, from edit-delete/1-run-in-supabase.sql). Until that SQL
// runs the text still updates, just without the mark.
import type { SupabaseClient } from '@supabase/supabase-js'
import { isMissingColumnError } from '@/lib/national'

export type EditResult = { ok: true; body: string; editedAt: string | null } | { ok: false; error: string; status: number }

/** Trims the new text and checks its length (same limits as posting). */
export function cleanEdit(raw: unknown, max: number, min = 1): { ok: true; body: string } | { ok: false; error: string } {
  const body = String(raw ?? '').replace(/\r\n/g, '\n').trim()
  if (body.length < min) return { ok: false, error: 'Write something first.' }
  if (body.length > max) return { ok: false, error: `Keep it under ${max.toLocaleString('en-IN')} characters.` }
  return { ok: true, body }
}

/** Saves new text on a row the viewer wrote. */
export async function editOwnRow(
  db: SupabaseClient,
  opts: { table: string; id: string; authorCol: string; authorId: string; textCol: string; body: string },
): Promise<EditResult> {
  if (!/^[0-9a-f-]{36}$/i.test(opts.id)) return { ok: false, error: 'Not found.', status: 404 }
  const { data: row } = await db.from(opts.table).select(`id, ${opts.authorCol}`).eq('id', opts.id).maybeSingle()
  if (!row) return { ok: false, error: 'Not found. It may have been deleted.', status: 404 }
  if ((row as unknown as Record<string, unknown>)[opts.authorCol] !== opts.authorId) return { ok: false, error: 'You can only edit what you wrote.', status: 403 }
  const editedAt = new Date().toISOString()
  const set = { [opts.textCol]: opts.body }
  let { error } = await db.from(opts.table).update({ ...set, edited_at: editedAt }).eq('id', opts.id)
  if (error && isMissingColumnError(error)) {
    ({ error } = await db.from(opts.table).update(set).eq('id', opts.id))
    if (!error) return { ok: true, body: opts.body, editedAt: null }
  }
  if (error) return { ok: false, error: 'Could not save. Please try again.', status: 500 }
  return { ok: true, body: opts.body, editedAt }
}
