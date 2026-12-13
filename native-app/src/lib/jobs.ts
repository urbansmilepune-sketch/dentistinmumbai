// Dentist jobs board in the app (4 Dec 2026). Shapes match src/lib/jobs.ts
// on the website (JobView, Applicant); the app calls the same /api/jobs routes.
export type Opt = { slug: string; label: string }
export interface JobOptions { roles: Opt[]; specialties: Opt[]; experience: Opt[]; jobTypes: Opt[]; payUnits: Opt[]; obsOpenTo?: Opt[] }

export interface Job {
  id: string; slug: string; href: string
  title: string; role: string; roleLabel: string
  specialty: string; specialtyLabel: string
  experience: string; experienceLabel: string
  jobType: string; jobTypeLabel: string
  workDays: number[]; startTime: string; endTime: string
  daysLine: string; hoursLine: string; timeLine: string
  payUnit: string; payMin: number; payMax: number; negotiable: boolean; payLine: string
  about: string | null
  city: string; cityName: string; areaName: string | null; place: string
  clinicName: string
  poster: { id: string; name: string; slug: string; photo: string | null; verified: boolean }
  status: 'open' | 'paused' | 'filled' | 'closed' | 'removed'; open: boolean; closeReason: string | null
  postedAt: string; postedAgo: string; expiresAt: string
  applicants: number; whatsappAlerts: boolean; isNew: boolean
  /** Observership (12 Dec 2026); null for other roles. */
  observership?: { openTo: 'dentists' | 'students' | 'both'; openToLabel: string; days: number; seats: number | null; fee: number; free: boolean } | null
}

export interface Applicant {
  id: string; status: string; note: string | null; at: string; ago: string; conversationId: string | null
  startDate?: string | null
  dentist: { id: string; name: string; slug: string; photo: string | null; line: string; verified: boolean; phone: string | null; student?: boolean }
}

/** 'YYYY-MM-DD' → '12 Jan 2027'. */
export const niceDate = (d: string | null | undefined) => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
/** The next N days as 'YYYY-MM-DD' (local), starting tomorrow. */
export function nextDays(n: number): string[] {
  const out: string[] = []
  const t = new Date()
  for (let i = 1; i <= n; i++) {
    const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + i)
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
  }
  return out
}

export const WEEK = [{ d: 1, l: 'Mon' }, { d: 2, l: 'Tue' }, { d: 3, l: 'Wed' }, { d: 4, l: 'Thu' }, { d: 5, l: 'Fri' }, { d: 6, l: 'Sat' }, { d: 0, l: 'Sun' }]
/** Half-hour times from 6 AM to 11 PM. */
export const JOB_TIMES = Array.from({ length: 35 }, (_, i) => { const m = 360 + i * 30; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` })
