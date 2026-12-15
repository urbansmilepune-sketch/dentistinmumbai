// Enquiry tracker (15 Dec 2026, Phase 1a): shared types, labels and rules.
// Tables and access rules: supabase/migrations/20261215130000_enquiry_tracker.sql

import { formatIndianWhatsAppDigits } from './phone'

export const LEAD_STATUSES = ['new', 'contacted', 'follow_up', 'consult_booked', 'visited', 'converted', 'lost'] as const
export type LeadStatus = typeof LEAD_STATUSES[number]

export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  follow_up: 'Follow-Up',
  consult_booked: 'Consult Booked',
  visited: 'Visited',
  converted: 'Started Treatment',
  lost: 'Lost',
}

/** Open = still being worked on (not started treatment, not lost). */
export function isOpen(status: LeadStatus): boolean {
  return status !== 'converted' && status !== 'lost'
}

export const LEAD_SOURCES = [
  'phone_call', 'whatsapp', 'walk_in', 'website_booking', 'google', 'instagram', 'facebook',
  'youtube', 'patient_referral', 'dentist_referral', 'ads', 'camp', 'other',
] as const
export type LeadSource = typeof LEAD_SOURCES[number]

export const LEAD_SOURCE_LABEL: Record<LeadSource, string> = {
  phone_call: 'Phone Call',
  whatsapp: 'WhatsApp',
  walk_in: 'Walk-In',
  website_booking: 'Website',
  google: 'Google',
  instagram: 'Instagram',
  facebook: 'Facebook',
  youtube: 'YouTube',
  patient_referral: 'Patient Referral',
  dentist_referral: 'Dentist Referral',
  ads: 'Ads',
  camp: 'Dental Camp',
  other: 'Other',
}

/** The sources shown as big buttons in Quick Add; the rest sit under More. */
export const QUICK_SOURCES: LeadSource[] = ['phone_call', 'whatsapp', 'walk_in', 'google', 'instagram', 'patient_referral', 'website_booking']

export const LOST_REASONS = ['price', 'distance', 'chose_other_clinic', 'not_reachable', 'not_ready', 'other'] as const
export type LostReason = typeof LOST_REASONS[number]

export const LOST_REASON_LABEL: Record<LostReason, string> = {
  price: 'Price',
  distance: 'Distance',
  chose_other_clinic: 'Chose Another Clinic',
  not_reachable: 'Not Reachable',
  not_ready: 'Not Ready Yet',
  other: 'Other',
}

export const CALL_OUTCOMES = ['answered', 'no_answer', 'busy', 'wrong_number', 'call_back_later'] as const
export type CallOutcome = typeof CALL_OUTCOMES[number]

export const CALL_OUTCOME_LABEL: Record<CallOutcome, string> = {
  answered: 'Answered',
  no_answer: 'No Answer',
  busy: 'Busy',
  wrong_number: 'Wrong Number',
  call_back_later: 'Call Back Later',
}

export type LeadEventKind =
  | 'created' | 'call' | 'whatsapp' | 'note' | 'status_change' | 'assigned' | 'follow_up_set'
  | 'appointment_linked' | 'visit_linked' | 'converted' | 'lost' | 'reopened' | 'erased'

export interface Lead {
  id: string
  dentist_id: string
  location_id: string | null
  name: string | null
  phone: string
  phone_raw: string | null
  email: string | null
  source: LeadSource
  source_detail: string | null
  interest_treatment_id: string | null
  interest_text: string | null
  status: LeadStatus
  lost_reason: LostReason | null
  assigned_to: string | null
  next_follow_up_at: string | null
  expected_value: number | null
  patient_id: string | null
  appointment_id: string | null
  converted_at: string | null
  lost_at: string | null
  created_by_name: string | null
  created_at: string
  updated_at: string
  erased_at: string | null
}

export interface LeadEvent {
  id: string
  lead_id: string
  kind: LeadEventKind
  from_status: LeadStatus | null
  to_status: LeadStatus | null
  note: string | null
  call_outcome: CallOutcome | null
  actor_name: string | null
  source: 'manual' | 'auto'
  created_at: string
}

/** 10-digit Indian mobile number (no +91), or null when it isn't one. */
export function leadPhone(raw: string | null | undefined): string | null {
  const d = formatIndianWhatsAppDigits(raw)
  return d ? d.slice(2) : null
}

/** "98220 41573" for display. */
export function prettyPhone(phone10: string | null | undefined): string {
  if (!phone10) return ''
  return phone10.length === 10 ? `${phone10.slice(0, 5)} ${phone10.slice(5)}` : phone10
}

// ── Dates, in India time ──────────────────────────────────────────────
const IST_OFFSET_MS = 330 * 60 * 1000

/** YYYY-MM-DD of an instant in India time. */
export function istDay(iso: string | Date): string {
  const t = (typeof iso === 'string' ? new Date(iso) : iso).getTime() + IST_OFFSET_MS
  return new Date(t).toISOString().slice(0, 10)
}

/** 10:00 India time on the day `days` from today, as an ISO instant. */
export function followUpInDays(days: number): string {
  const today = istDay(new Date())
  const [y, m, d] = today.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days, 10, 0) - IST_OFFSET_MS).toISOString()
}

/** 10:00 India time on a picked YYYY-MM-DD day. */
export function followUpOn(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 10, 0) - IST_OFFSET_MS).toISOString()
}

export type DueState = 'overdue' | 'today' | 'later' | 'none'

export function dueState(lead: Pick<Lead, 'next_follow_up_at' | 'status'>, now = new Date()): DueState {
  if (!lead.next_follow_up_at || !isOpen(lead.status)) return 'none'
  const due = istDay(lead.next_follow_up_at)
  const today = istDay(now)
  if (due < today) return 'overdue'
  if (due === today) return 'today'
  return 'later'
}

export function fmtDay(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
}

export function fmtDayTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
}

/** "Today", "Yesterday", "5 days ago" since the enquiry came in. */
export function ageText(iso: string, now = new Date()): string {
  const days = Math.round((Date.parse(istDay(now)) - Date.parse(istDay(iso))) / 86400000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return `${days} days ago`
}

/** Rupees with Indian grouping: ₹35,000. */
export function rupees(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return ''
  return `₹${Math.round(n).toLocaleString('en-IN')}`
}
