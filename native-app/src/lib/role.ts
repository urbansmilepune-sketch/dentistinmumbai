// Clinic team in the app (phase 5, Dec 2026). A receptionist or associate
// dentist the owner invited from Team signs in with their own email and
// sees only the Clinic tab and Me, with the tools their role has on the
// website dashboard. The dentist themself (no `staff` in Home data) sees all.
import type { HomeData } from './types'

export type StaffRole = 'owner' | 'associate_dentist' | 'reception'
export type Staff = NonNullable<HomeData['staff']>

export const ROLE_LABEL: Record<StaffRole, string> = {
  owner: 'Co-owner',
  associate_dentist: 'Associate dentist',
  reception: 'Reception',
}

/**
 * Can this person open a tool meant for these team roles? The dentist always
 * can. A co-owner gets every tool either team role has; tools for the
 * dentist alone (empty list) stay with the dentist.
 */
export function can(staff: Staff | null | undefined, roles: Array<'associate_dentist' | 'reception'>): boolean {
  if (!staff) return true
  if (staff.role === 'owner') return roles.length > 0
  return roles.includes(staff.role)
}
