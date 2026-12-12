// Ask Anonymously topics and report reasons (12 Dec 2026). Kept apart from
// src/lib/corner.ts so client components can import them without server code.

export const TOPICS = [
  { key: 'clinic_income', label: 'Clinic Income' },
  { key: 'new_clinic', label: 'New Clinic' },
  { key: 'fees', label: 'Fees' },
  { key: 'staff', label: 'Staff' },
  { key: 'career', label: 'Career' },
  { key: 'jobs', label: 'Jobs' },
  { key: 'mistakes', label: 'Mistakes' },
  { key: 'difficult_patients', label: 'Difficult Patients' },
  { key: 'mds_or_clinic', label: 'MDS Or Clinic', student: true },
  { key: 'abroad', label: 'Going Abroad', student: true },
  { key: 'stipend', label: 'Stipend', student: true },
  { key: 'ragging', label: 'Ragging', student: true },
  { key: 'first_job', label: 'First Job', student: true },
] as const
export type TopicKey = (typeof TOPICS)[number]['key']
/** Feed filter that shows every student topic at once. */
export const STUDENT_FILTER = 'students'
const TOPIC_KEYS = TOPICS.map(t => t.key) as string[]

export function isTopic(v: unknown): v is TopicKey { return typeof v === 'string' && TOPIC_KEYS.includes(v) }
export function topicLabel(k: string | null | undefined): string { return TOPICS.find(t => t.key === k)?.label || 'Difficult Patients' }
export function isUuid(v: unknown): v is string { return typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) }

export const REPORT_REASONS = ['Names a person, clinic or college', 'Patient details', 'Rude or abusive', 'Fake or spam', 'Something else'] as const
