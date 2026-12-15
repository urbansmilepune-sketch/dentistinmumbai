// Clinic team roles, in one place (15 Dec 2026, Phase 0 of the enquiry
// tracker / plan review / work log build).
//
// The clinic owner (the dentist whose email owns the dentists row) is not a
// clinic_staff row and can always open everything. clinic_staff.role
// 'owner' is a co-owner and also opens everything. Every other role opens
// only the dashboard sections listed for it below, from the menu AND by
// typing the address: DashboardShell shows a "can't open" card instead of
// the page.
//
// Database: supabase/migrations/20261215090000_staff_roles_phase0.sql
// (role list, has_clinic_role() for new tables, role history).

export const STAFF_ROLES = [
  'owner',
  'head_dentist',
  'associate_dentist',
  'dental_assistant',
  'reception',
  'sales_executive',
] as const

export type StaffRole = typeof STAFF_ROLES[number]

/** Roles the owner can give in Invite and Change Role, in display order. */
export const ASSIGNABLE_ROLES: StaffRole[] = [
  'head_dentist',
  'associate_dentist',
  'dental_assistant',
  'reception',
  'sales_executive',
  'owner',
]

export function isStaffRole(v: unknown): v is StaffRole {
  return typeof v === 'string' && (STAFF_ROLES as readonly string[]).includes(v)
}

export const ROLE_LABEL: Record<StaffRole, string> = {
  owner: 'Co-Owner',
  head_dentist: 'Head Dentist',
  associate_dentist: 'Associate Dentist',
  dental_assistant: 'Dental Assistant',
  reception: 'Reception',
  sales_executive: 'Patient Coordinator',
}

/** One line on what each role can open, for Invite, Change Role and the email. */
export const ROLE_SUMMARY: Record<StaffRole, string> = {
  owner: 'Everything, like you, except changing the team',
  head_dentist: 'All patients, plans, lab work and enquiries',
  associate_dentist: 'Patients, visits, treatment plans, lab work',
  dental_assistant: 'Schedule, patient files, lab work, consent forms',
  reception: 'Schedule, patients, billing, recalls, enquiries',
  sales_executive: 'Enquiries given to them, appointments and patient details',
}

type Rule = { prefix: string; roles: StaffRole[] }

const D = '/for-dentists/dashboard'
const CLINICAL: StaffRole[] = ['head_dentist', 'associate_dentist']
const EVERY_TEAM_ROLE: StaffRole[] = ['head_dentist', 'associate_dentist', 'dental_assistant', 'reception', 'sales_executive']

// Which team roles may open each dashboard section. Longest matching prefix
// wins, so a sub-page can be narrower than its parent. A path that matches
// nothing is owner only, so a new page is closed to the team until it is
// added here. Owner and co-owner skip this list.
const RULES: Rule[] = [
  { prefix: D,                         roles: EVERY_TEAM_ROLE },   // Home (exact match only, see below)
  { prefix: `${D}/appointments`,       roles: EVERY_TEAM_ROLE },
  { prefix: `${D}/calendar`,           roles: EVERY_TEAM_ROLE },
  { prefix: `${D}/notifications`,      roles: EVERY_TEAM_ROLE },
  { prefix: `${D}/patients`,           roles: EVERY_TEAM_ROLE },
  { prefix: `${D}/visit`,              roles: ['head_dentist', 'associate_dentist', 'dental_assistant', 'reception'] },
  { prefix: `${D}/billing`,            roles: ['reception'] },
  { prefix: `${D}/recalls`,            roles: ['reception'] },
  { prefix: `${D}/pending-plans`,      roles: CLINICAL },
  { prefix: `${D}/lab-work`,           roles: ['head_dentist', 'associate_dentist', 'dental_assistant'] },
  { prefix: `${D}/consent-forms`,      roles: ['head_dentist', 'associate_dentist', 'dental_assistant', 'reception'] },
  { prefix: `${D}/leaflets`,           roles: ['head_dentist', 'associate_dentist', 'dental_assistant', 'reception'] },
  { prefix: `${D}/emr-templates`,      roles: CLINICAL },
  { prefix: `${D}/photos`,             roles: CLINICAL },
  { prefix: `${D}/treatments`,         roles: CLINICAL },
  { prefix: `${D}/articles`,           roles: CLINICAL },
  { prefix: `${D}/leads`,              roles: ['head_dentist', 'reception', 'sales_executive'] },
  // The enquiry report shows the whole clinic's numbers: owner and Co-Owner only.
  { prefix: `${D}/leads/report`,       roles: [] },
  { prefix: `${D}/reviews`,            roles: ['head_dentist', 'associate_dentist', 'reception', 'sales_executive'] },
]

// Patient file pages a Patient Coordinator or Dental Assistant should not
// open (clinical writing). Reception keeps what it had before Phase 0.
const PATIENT_SUBPAGE_RULES: Array<{ match: RegExp; roles: StaffRole[] }> = [
  { match: /^\/for-dentists\/dashboard\/patients\/[^/]+\/emr(\/|$)/,            roles: ['head_dentist', 'associate_dentist', 'reception'] },
  { match: /^\/for-dentists\/dashboard\/patients\/[^/]+\/treatment-plan(\/|$)/, roles: ['head_dentist', 'associate_dentist', 'dental_assistant', 'reception'] },
  { match: /^\/for-dentists\/dashboard\/patients\/[^/]+\/(photos|timeline|consent)(\/|$)/, roles: ['head_dentist', 'associate_dentist', 'dental_assistant', 'reception'] },
]

/** Is this team role allowed on this dashboard section? Pass a menu href or the current path. */
export function roleCanOpen(role: StaffRole | null | undefined, pathname: string): boolean {
  if (!role || role === 'owner') return true
  const path = pathname.replace(/\/+$/, '') || '/'
  for (const r of PATIENT_SUBPAGE_RULES) {
    if (r.match.test(path)) return r.roles.includes(role)
  }
  let best: Rule | null = null
  for (const rule of RULES) {
    const hit = rule.prefix === D
      ? path === D
      : path === rule.prefix || path.startsWith(`${rule.prefix}/`)
    if (hit && (!best || rule.prefix.length > best.prefix.length)) best = rule
  }
  return !!best && best.roles.includes(role)
}
