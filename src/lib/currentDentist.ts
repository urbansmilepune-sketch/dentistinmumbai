// Resolves the dentist row the current session is authorised to act on.
//
// Two paths:
//   - The clinic owner — they log in with their own email, which matches
//     a dentists.email row directly.
//   - Invited staff — they log in with their own email, which has NO
//     dentists row. They DO have a clinic_staff row pointing at their
//     owner's dentist_id; we follow the join and return that dentist.
//
// Both paths return the SAME dentists row shape, so dashboard pages can
// call this and treat the result identically — `dentist.id` is the
// scope they should use on every subsequent query. RLS (see
// 20260527130000_clinic_staff_data_access.sql) grants active staff
// read access to the owner's dentists row, so a single user-bound
// supabase client is sufficient — no service role on the client.

// Loosely typed: accepts both the browser client (@supabase/supabase-js)
// and the SSR client (@supabase/ssr) which share the relevant query
// surface but report distinct nominal types. Tightening this would
// require a generic-typed Database schema that the repo doesn't expose.
type AnySupabase = {
  auth: { getUser: () => Promise<{ data: { user: { email?: string | null } | null } }> }
  from: (table: string) => any
  rpc?: (fn: string, args?: Record<string, unknown>) => any
}

// dentists.signature_url is private (18 Dec 2026): signed-in users can't
// select it, so any other clinic's signature can't be scraped. The clinic's
// own signature comes from clinic_signature_url(), which only answers for the
// signed-in dentist's own row or their active staff's clinic.
const SIG = /(^|,)\s*signature_url\s*(?=,|$)/

export function stripSignature(fields: string): { fields: string; wantsSignature: boolean } {
  if (!SIG.test(fields)) return { fields, wantsSignature: false }
  return { fields: fields.replace(SIG, '').replace(/^\s*,/, '').trim(), wantsSignature: true }
}

export async function clinicSignatureUrl(supabase: AnySupabase, dentistId: string): Promise<string | null> {
  if (!supabase.rpc) return null
  const { data } = await supabase.rpc('clinic_signature_url', { p_dentist_id: dentistId })
  return typeof data === 'string' && data ? data : null
}

/** Select from dentists with signature_url filled in safely when asked for. */
export async function withSignature<R extends { id: string } | null>(supabase: AnySupabase, wants: boolean, row: R): Promise<R> {
  if (!wants || !row) return row
  return { ...row, signature_url: await clinicSignatureUrl(supabase, row.id) }
}

import type { StaffRole } from './staffRoles'
export type { StaffRole }

export type CurrentDentist<T = { id: string }> = T & {
  // `staffRole` is null when the signed-in user IS the dentist; it carries
  // the clinic_staff.role when the user is invited staff. Callers use it
  // to gate write actions in the UI alongside the sidebar visibility
  // filter in DashboardShell.
  __staffRole: StaffRole | null
}

export async function resolveCurrentDentist<T extends { id: string } = { id: string }>(
  supabase: AnySupabase,
  selectFields: string = 'id',
): Promise<CurrentDentist<T> | null> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return null
  const { fields, wantsSignature } = stripSignature(selectFields)
  selectFields = fields

  // Branch profiles can share one email: use the oldest (main) profile, the
  // same as the app, instead of failing when more than one row matches.
  const { data: ownRows } = await supabase
    .from('dentists')
    .select(selectFields)
    .eq('email', user.email)
    .order('created_at', { ascending: true })
    .limit(1)
  const ownDentist = ownRows?.[0]
  if (ownDentist) {
    const row = await withSignature(supabase, wantsSignature, ownDentist as { id: string })
    return { ...(row as unknown as T), __staffRole: null }
  }

  const { data: staffRow } = await supabase
    .from('clinic_staff')
    .select('role, dentist_id, status')
    .ilike('email', user.email)
    .eq('status', 'active')
    .maybeSingle()
  if (!staffRow) return null

  const { data: ownerDentist } = await supabase
    .from('dentists')
    .select(selectFields)
    .eq('id', staffRow.dentist_id)
    .maybeSingle()
  if (!ownerDentist) return null

  const row = await withSignature(supabase, wantsSignature, ownerDentist as { id: string })
  return { ...(row as unknown as T), __staffRole: staffRow.role as StaffRole }
}
