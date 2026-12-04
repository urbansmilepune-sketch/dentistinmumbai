// Shared bits for the Clinic screens: dates, status colours, phone links.
import { C } from './theme'

export interface Appt {
  id: string; patientId: string | null; patientName: string; phone: string | null; date: string; time: string | null
  treatment: string | null; status: string; notes: string | null; ref: string | null
  /** Clinic tab v2: patient waiting in the clinic, plan sitting, money due, lab work. */
  arrived?: boolean
  plan?: { title: string; sitting: number; of: number } | null
  due?: number
  lab?: 'ready' | 'at_lab' | null
}
export interface ClinicDay {
  /** Finish Your Profile score (owner only; null for students, no clinic, or older website builds). */
  setupPct?: number | null
  /** Checked in on the tablet today, not seen yet (Phase 2, Dec 2026). */
  waiting?: Array<{ id: string; patientId: string; name: string; at: string }>
  date: string; today: string; closed: boolean; slots: Array<{ time: string; taken: boolean }>
  appointments: Appt[]; requests: Appt[]; counts: { total: number; done: number; waiting: number; arrived?: number }
}

export const STATUS: Record<string, { label: string; bg: string; fg: string }> = {
  pending: { label: 'Request', bg: C.amberSoft, fg: C.amberInk },
  confirmed: { label: 'Booked', bg: '#E0F2FE', fg: '#075985' },
  completed: { label: 'Done', bg: '#DCFCE7', fg: '#166534' },
  no_show: { label: 'No-show', bg: '#F1F5F9', fg: '#475569' },
  cancelled: { label: 'Cancelled', bg: C.redSoft, fg: '#991B1B' },
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export function dayLabel(iso: string, today: string): [string, string] {
  const d = new Date(`${iso}T00:00:00Z`)
  const top = iso === today ? 'Today' : iso === addDays(today, 1) ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })
  return [top, String(d.getUTCDate())]
}
export function longDate(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
}
export function shortDate(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}
export function whatsappUrl(phone: string): string {
  const d = phone.replace(/\D/g, '')
  return `https://wa.me/${d.length === 10 ? `91${d}` : d}`
}
/** Current India time as "HH:MM", rounded down to 15 minutes (for walk-ins). */
export function nowSlot(): string {
  const ist = new Date(Date.now() + 330 * 60 * 1000)
  const m = Math.floor(ist.getUTCMinutes() / 15) * 15
  return `${String(ist.getUTCHours()).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}
/** True if an "HH:MM" slot on `date` has already started (India time). */
export function isPast(date: string, time: string, today: string): boolean {
  if (date < today) return true
  if (date > today) return false
  const ist = new Date(Date.now() + 330 * 60 * 1000)
  return parseInt(time, 10) <= ist.getUTCHours()
}

/** Monday of the week that holds `iso`. */
export function weekStart(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  return addDays(iso, -((d.getUTCDay() + 6) % 7))
}
