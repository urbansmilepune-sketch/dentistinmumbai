// Verified dentist badge (1 Dec 2026, "DentistIn Unavoidable" build #1).
//
// A dentist is "verified" when our team has checked their State Dental
// Council registration number by hand (dentists.is_verified, set from
// Admin > Verify). There is no public council API yet; the national Health
// Professional Registry (HPR) may allow automatic checks later.
//
// Ask DentistIn and Ask colleagues are for dentists only. To use them a
// dentist must be verified OR have a registration number on file waiting
// for our check ("pending"), so a new dentist is never blocked while we
// check. The badge itself only shows once we have verified them.
//
// Columns council_state / verify_requested_at / verified_at / verify_note
// come from supabase/migrations/20261201150000_verified_share_opinions.sql.
// Before it runs, reads fall back to is_verified + mci_number only.

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, isMissingColumnError } from '@/lib/national'

export const STATE_COUNCILS = [
  'Andhra Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha',
  'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
] as const

export type VerifyState = 'verified' | 'pending' | 'needs_details'

export interface VerifyInfo {
  state: VerifyState
  /** Approved to be listed (old meaning of is_verified). Keeps tool access. */
  listed: boolean
  regNumber: string
  councilState: string
  /** Why our team could not verify the last request, shown to the dentist. */
  note: string
  /** Dental student (3 Dec 2026): can use Ask DentistIn, can't recommend. */
  student: boolean
}

export async function loadVerifyInfo(dentistId: string, db: SupabaseClient = adminDb()): Promise<VerifyInfo> {
  let row: Record<string, any> | null = null
  let sqlRun = true
  const full = await db.from('dentists').select('is_verified, mci_number, council_state, verify_note, verified_at').eq('id', dentistId).maybeSingle()
  if (full.error && isMissingColumnError(full.error)) {
    sqlRun = false
    const basic = await db.from('dentists').select('is_verified, mci_number').eq('id', dentistId).maybeSingle()
    row = basic.data as Record<string, any> | null
  } else {
    row = full.data as Record<string, any> | null
  }
  const regNumber = String(row?.mci_number || '').trim()
  const note = String(row?.verify_note || '').trim()
  // Checked = verified_at (3 Dec 2026). is_verified alone only means listed.
  const checked = sqlRun ? !!row?.verified_at : !!row?.is_verified
  const state: VerifyState = checked ? 'verified' : regNumber && !note ? 'pending' : 'needs_details'
  // Student flag: a separate read so a missing column (SQL not run) never
  // changes the verification answer above.
  const acct = await db.from('dentists').select('account_type').eq('id', dentistId).maybeSingle()
  const student = !acct.error && (acct.data as { account_type?: string } | null)?.account_type === 'student'
  return { state, listed: !!row?.is_verified, regNumber, councilState: String(row?.council_state || ''), note, student }
}

/** Ask DentistIn / Ask colleagues: checked, listed, or registration on file and waiting. */
export function canUseDentistTools(v: VerifyInfo): boolean {
  return v.state !== 'needs_details' || v.listed || v.student
}

export function cleanRegNumber(raw: unknown): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)
}

/**
 * Patient-facing "Registration checked" (3 Dec 2026, quiet credibility).
 *
 * dentists.is_verified has two meanings in old data: on city sites it has
 * long meant "approved to be listed", so most live profiles have it without
 * a council check. Only verified_at (set by Admin > Verify after a hand
 * check of the registration number) proves a check happened. Patients see
 * the tick only when verified_at is set. Before the verification SQL runs
 * the column doesn't exist, so nobody shows the tick: honest by default.
 */
export function isCouncilChecked(d: { verified_at?: string | null } | null | undefined): boolean {
  return !!d?.verified_at
}

/** "Maharashtra State Dental Council", or the generic name if no state saved. */
export function councilLabel(d: { council_state?: string | null } | null | undefined): string {
  const s = String(d?.council_state || '').trim()
  return s ? `${s} State Dental Council` : 'State Dental Council'
}
