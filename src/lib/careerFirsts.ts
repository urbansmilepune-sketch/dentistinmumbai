// Milestones part 2: career firsts (6 Dec 2026). Big steps a dentist tells
// colleagues about: finished internship, first job, opened my own clinic,
// first implant… Self-declared (proof 'self'), safe for patients to see.
// Safe to import from client components (no server code here).

export interface CareerFirstType {
  key: string
  label: string
  /** Title shown on the post. {d} is replaced by the detail they typed. */
  title: string
  /** Placeholder for the optional detail box; null = no detail box. */
  detail: string | null
  students?: boolean
}

export const CAREER_FIRSTS: CareerFirstType[] = [
  { key: 'internship', label: 'Finished Internship', title: 'Finished internship{at}. Now a dentist', detail: 'College (optional)', students: true },
  { key: 'first_job', label: 'Started My First Job', title: 'Started my first job{at}', detail: 'Clinic or hospital (optional)', students: true },
  { key: 'own_clinic', label: 'Opened My Own Clinic', title: 'Opened my own clinic{at}', detail: 'Clinic name (optional)' },
  { key: 'new_branch', label: 'Opened A New Branch', title: 'Opened a new branch{at}', detail: 'Branch or area (optional)' },
  { key: 'first_implant', label: 'First Implant', title: 'Placed my first implant', detail: null },
  { key: 'first_aligner', label: 'First Aligner Case', title: 'Started my first aligner case', detail: null },
  { key: 'mds', label: 'Completed MDS', title: 'Completed MDS{in}', detail: 'Specialty (optional)', students: true },
  { key: 'course', label: 'Completed A Course Or Fellowship', title: 'Completed {d}', detail: 'Course name (needed)' },
  { key: 'other', label: 'Something Else', title: '{d}', detail: 'What happened? (needed)' },
]

export const FIRST_DETAIL_MAX = 60
export const FIRST_NOTE_MAX = 200

/** Builds the post title; null when a needed detail is missing. */
export function careerFirstTitle(key: string, detail: string): string | null {
  const t = CAREER_FIRSTS.find(x => x.key === key)
  if (!t) return null
  const d = detail.replace(/\s+/g, ' ').trim().slice(0, FIRST_DETAIL_MAX)
  if (t.title.includes('{d}') && !d) return null
  return t.title
    .replace('{d}', d)
    .replace('{at}', d ? ` at ${d}` : '')
    .replace('{in}', d ? ` in ${d}` : '')
}
