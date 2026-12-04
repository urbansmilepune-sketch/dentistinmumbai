/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows */
// Who sees a dentist's "Open to Work" (4 Dec 2026, approved with the jobs
// board, job-posts/mockup.html screen 11).
//
// Before this the tag was public: on the Google-indexed profile and in
// /dentists?work=1, so an associate's current clinic and their patients
// could see they were job hunting. Now:
//   - Only signed-in dentists WITH A CLINIC (account_type 'dentist') see it.
//     Never patients, Google, logged-out visitors, students or no-clinic
//     dentists. The dentist always sees their own.
//   - open_to_work_visibility 'hidden': nobody sees it; they still get job
//     alerts and can apply.
//   - open_to_work_hide_current (default on): the clinic that added them
//     under Team (clinic_staff, active) doesn't see it.

import type { SupabaseClient } from '@supabase/supabase-js'

export interface OtwViewer {
  id: string
  /** A dentist with a clinic: the only kind of viewer who can see Open to Work. */
  clinicOwner: boolean
  /** Lower-case emails of the viewer's own team (their current associates). */
  teamEmails: Set<string>
}

/** Loads what we need about the viewer once per request. */
export async function otwViewer(db: SupabaseClient, viewerId: string | null | undefined): Promise<OtwViewer | null> {
  if (!viewerId) return null
  const [{ data: me }, { data: team }] = await Promise.all([
    db.from('dentists').select('id, account_type, is_active').eq('id', viewerId).maybeSingle(),
    db.from('clinic_staff').select('email').eq('dentist_id', viewerId).eq('status', 'active').limit(200),
  ])
  if (!me) return null
  const type = (me as any).account_type || 'dentist'
  return {
    id: viewerId,
    clinicOwner: type === 'dentist' && (me as any).is_active !== false,
    teamEmails: new Set(((team || []) as any[]).map(t => String(t.email || '').toLowerCase()).filter(Boolean)),
  }
}

export interface OtwSubject {
  id: string
  open_to_work?: boolean | null
  account_type?: string | null
  email?: string | null
  open_to_work_visibility?: string | null
  open_to_work_hide_current?: boolean | null
}

/** Can this viewer see that `d` is Open to Work? */
export function canSeeOpenToWork(row: OtwSubject | Record<string, any>, viewer: OtwViewer | null): boolean {
  const d = row as OtwSubject
  if (!d.open_to_work || d.account_type === 'student') return false
  if (!viewer) return false
  if (viewer.id === d.id) return true
  if (!viewer.clinicOwner) return false
  if (d.open_to_work_visibility === 'hidden') return false
  if (d.open_to_work_hide_current !== false && d.email && viewer.teamEmails.has(String(d.email).toLowerCase())) return false
  return true
}

export const OTW_PRIVACY_COLS = 'open_to_work, account_type, email, open_to_work_visibility, open_to_work_hide_current'
