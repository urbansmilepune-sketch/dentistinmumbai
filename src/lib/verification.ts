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
  regNumber: string
  councilState: string
  /** Why our team could not verify the last request, shown to the dentist. */
  note: string
}

export async function loadVerifyInfo(dentistId: string, db: SupabaseClient = adminDb()): Promise<VerifyInfo> {
  let row: Record<string, any> | null = null
  const full = await db.from('dentists').select('is_verified, mci_number, council_state, verify_note').eq('id', dentistId).maybeSingle()
  if (full.error && isMissingColumnError(full.error)) {
    const basic = await db.from('dentists').select('is_verified, mci_number').eq('id', dentistId).maybeSingle()
    row = basic.data as Record<string, any> | null
  } else {
    row = full.data as Record<string, any> | null
  }
  const regNumber = String(row?.mci_number || '').trim()
  const note = String(row?.verify_note || '').trim()
  const state: VerifyState = row?.is_verified ? 'verified' : regNumber && !note ? 'pending' : 'needs_details'
  return { state, regNumber, councilState: String(row?.council_state || ''), note }
}

/** Ask DentistIn / Ask colleagues: verified, or registration on file and waiting. */
export function canUseDentistTools(v: VerifyInfo): boolean {
  return v.state !== 'needs_details'
}

export function cleanRegNumber(raw: unknown): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)
}
