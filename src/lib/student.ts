// Dental students on DentistIn (3 Dec 2026).
//
// A student is a row in `dentists` with account_type = 'student'. They live
// on dentistinindia.in (and the app) only: follow, read, comment, ask, save
// and post cases (with the faculty member who guided them). They never
// appear on a city site or dentistin.in, can't be booked, and can't
// recommend a dentist (only council-registered dentists can).
//
// Keeping them off the patient sites: a database trigger
// (supabase/migrations/20261203220000_student_profiles.sql) pins every
// student row to city = 'student', a value no city site uses, so every
// city-scoped query leaves them out. The few national lists and the
// city profile/booking pages check isStudent() as well.
//
// "Switch to Practising" (/professional/me/switch, POST /api/student/switch)
// adds the council number and clinic and sets account_type = 'dentist'.

import { cleanName, drName } from '@/lib/dentistName'

export const STUDENT_CITY = 'student'

export const STUDENT_COURSES = ['BDS', 'BDS Intern', 'MDS'] as const
export type StudentCourse = (typeof STUDENT_COURSES)[number]

export const MDS_BRANCHES = [
  'Conservative Dentistry and Endodontics',
  'Orthodontics',
  'Periodontics',
  'Prosthodontics',
  'Oral and Maxillofacial Surgery',
  'Pedodontics',
  'Oral Medicine and Radiology',
  'Oral Pathology',
  'Public Health Dentistry',
] as const

/** Short MDS branch names for chips. */
export const MDS_BRANCH_SHORT: Record<string, string> = {
  'Conservative Dentistry and Endodontics': 'Endodontics',
  'Orthodontics': 'Ortho',
  'Periodontics': 'Perio',
  'Prosthodontics': 'Prostho',
  'Oral and Maxillofacial Surgery': 'Oral Surgery',
  'Pedodontics': 'Pedo',
  'Oral Medicine and Radiology': 'Oral Medicine',
  'Oral Pathology': 'Oral Pathology',
  'Public Health Dentistry': 'Public Health',
}

export interface StudentFields {
  account_type?: string | null
  student_course?: string | null
  student_branch?: string | null
  college?: string | null
  study_year?: number | null
  graduation_year?: number | null
}

export function isStudent(d: { account_type?: string | null; city?: string | null } | null | undefined): boolean {
  // city 'student' is pinned by the database trigger, so a row read with only
  // its city (feeds, case cards) is recognised too.
  return d?.account_type === 'student' || d?.city === STUDENT_CITY
}

/** "Dr. Name" for dentists, plain "Name" for students (they aren't doctors yet). */
export function personName(raw: string | null | undefined, d?: { account_type?: string | null; city?: string | null } | null, fallback = 'Unknown'): string {
  return isStudent(d) ? (cleanName(raw) || fallback) : drName(raw, fallback)
}

/** "BDS Intern · Govt. Dental College, Nagpur" / "MDS Endodontics, 2nd Year · ..." */
export function studentLine(d: StudentFields | null | undefined): string {
  if (!d) return ''
  const course = d.student_course || 'Dental Student'
  let first = course
  if (course === 'MDS' && d.student_branch) first = `MDS ${MDS_BRANCH_SHORT[d.student_branch] || d.student_branch}`
  if (d.study_year && course !== 'BDS Intern') first += `, ${ordinal(d.study_year)} Year`
  return [first, d.college].filter(Boolean).join(' · ')
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

/** True when the graduation year has passed: show the "Graduated?" nudge. */
export function shouldNudgeSwitch(d: StudentFields | null | undefined, now = new Date()): boolean {
  if (!isStudent(d) || !d?.graduation_year) return false
  return now.getFullYear() > d.graduation_year
}

/** Inline style for the blue "Student" tag (same look everywhere). */
export const STUDENT_TAG_STYLE = {
  display: 'inline-flex', alignItems: 'center', padding: '2px 8px', borderRadius: 6,
  background: '#DBEAFE', color: '#1D4ED8', fontSize: 11, fontWeight: 700,
  lineHeight: 1.5, verticalAlign: 'middle', whiteSpace: 'nowrap',
} as const

export const RECOMMEND_LOCKED_MESSAGE =
  'Recommending a dentist is for council-registered dentists. You can recommend after you switch to practising.'
