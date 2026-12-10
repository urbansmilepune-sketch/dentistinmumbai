// One profile score, three checklists (9 Dec 2026, approved mockup
// GJ73Uyk8M89v2nmkBnwBtC). The admin edit page, the admin dentist list and the
// dentist's own Finish Your Profile card (website + app) all use this, so
// everyone sees the same number for the same dentist.
//
// - Clinic owner: the 5 setup steps the dentist already sees in the setup
//   wizard (src/lib/setupSteps.ts). Admin used a different list before
//   (cover photo, WhatsApp), so the two numbers never matched.
// - No Clinic Yet: no clinic, address, map or fee asked.
// - Student: no registration number or clinic asked.
//
// Every checklist has 5 items worth 20% each.
//
// This is NOT the Google index gate: that stays in profileCompletion.ts.

import { setupSteps, BIO_MIN } from '@/lib/setupSteps'

export type ProfileKind = 'clinic' | 'no_clinic' | 'student'

export interface ProfileScoreFields {
  account_type?: string | null
  city?: string | null
  profile_photo?: string | null
  mci_number?: string | null
  maps_embed?: string | null
  consultation_fee?: number | string | null
  bio?: string | null
  professional_bio?: string | null
  qualifications?: string | null
  specialties?: string[] | null
  college?: string | null
  graduation_year?: number | string | null
  student_course?: string | null
  study_year?: number | string | null
}

export interface ProfileScoreItem {
  key: string
  label: string
  done: boolean
}

export interface ProfileScore {
  kind: ProfileKind
  kindLabel: string
  pct: number
  items: ProfileScoreItem[]
}

export const PROFILE_KIND_LABEL: Record<ProfileKind, string> = {
  clinic: 'Clinic Owner',
  no_clinic: 'No Clinic Yet',
  student: 'Student',
}

const has = (v: unknown) => typeof v === 'string' ? v.trim().length > 0 : v !== null && v !== undefined && v !== ''
// The app edits `bio`, dentistinindia.in edits `professional_bio`: either counts.
const bioDone = (d: ProfileScoreFields) => [d.bio, d.professional_bio].some(b => !!(b && b.trim().length >= BIO_MIN))

export function profileKind(d: { account_type?: string | null; city?: string | null }): ProfileKind {
  if (d.account_type === 'student' || d.city === 'student') return 'student'
  if (d.account_type === 'no_clinic' || d.city === 'no-clinic') return 'no_clinic'
  return 'clinic'
}

/**
 * @param hasPost students only: has the student posted a case or a question?
 * Leave undefined where it isn't loaded; it then counts as not done.
 */
export function profileScore(d: ProfileScoreFields, opts: { hasPost?: boolean } = {}): ProfileScore {
  const kind = profileKind(d)
  let items: ProfileScoreItem[]
  if (kind === 'no_clinic') {
    items = [
      { key: 'photo', label: 'Photo', done: !!d.profile_photo },
      { key: 'registration', label: 'Registration Number', done: has(d.mci_number) },
      { key: 'degree', label: 'Degree and Specialty', done: has(d.qualifications) && Array.isArray(d.specialties) && d.specialties.some(has) },
      { key: 'college', label: 'College and Year Passed', done: has(d.college) && has(d.graduation_year) },
      { key: 'about', label: 'About You', done: bioDone(d) },
    ]
  } else if (kind === 'student') {
    items = [
      { key: 'photo', label: 'Photo', done: !!d.profile_photo },
      { key: 'course', label: 'Course and Year', done: has(d.student_course) && (has(d.study_year) || has(d.graduation_year)) },
      { key: 'college', label: 'College', done: has(d.college) },
      { key: 'post', label: 'First Case or Question', done: !!opts.hasPost },
      { key: 'about', label: 'About You', done: bioDone(d) },
    ]
  } else {
    items = setupSteps(d).map(s => ({ key: s.key, label: s.label, done: s.done }))
  }
  const pct = items.filter(i => i.done).length * 20
  return { kind, kindLabel: PROFILE_KIND_LABEL[kind], pct, items }
}

/** Columns profileScore reads, for select() lists. */
export const PROFILE_SCORE_COLUMNS =
  'account_type, city, profile_photo, mci_number, maps_embed, consultation_fee, bio, professional_bio, qualifications, specialties, college, graduation_year, student_course, study_year'
