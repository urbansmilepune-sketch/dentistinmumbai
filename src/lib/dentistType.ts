// Dentist types for admin (9 Dec 2026): one place that says which kind of
// dentist a row is, so every admin list, filter and count agrees.
//   practising = clinic owner / practising dentist (account_type 'dentist' or empty)
//   no_clinic  = registered dentist with no clinic yet (incl. Open to Work)
//   student    = BDS / intern / MDS student
import { isNoClinic, isStudent } from '@/lib/student'

export type DentistType = 'practising' | 'no_clinic' | 'student'

export const DENTIST_TYPES: readonly DentistType[] = ['practising', 'no_clinic', 'student'] as const

export const DENTIST_TYPE_LABEL: Record<DentistType, string> = {
  practising: 'Practising',
  no_clinic: 'No Clinic Yet',
  student: 'Student',
}

export const DENTIST_TYPE_STYLE: Record<DentistType, { bg: string; color: string; border: string }> = {
  practising: { bg: '#E7F0FE', color: '#0B4FB3', border: '#BFD6FB' },
  no_clinic: { bg: '#FDEFE4', color: '#B4561A', border: '#F6CDAE' },
  student: { bg: '#F1F5F9', color: '#0F172A', border: '#CBD5E1' },
}

export function dentistTypeOf(d: { account_type?: string | null; city?: string | null } | null | undefined): DentistType {
  if (isStudent(d)) return 'student'
  if (isNoClinic(d)) return 'no_clinic'
  return 'practising'
}
