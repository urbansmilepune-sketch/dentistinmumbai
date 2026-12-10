/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows */
// Dentist jobs board (approved by Ashish 4 Dec 2026,
// /mnt/project-files/job-posts/mockup.html).
//
//   - Only a signed-in dentist with a clinic (account_type 'dentist') posts.
//     The post shows the clinic name, area and city; never a phone number.
//   - Working days, hours and a salary range are required (per month, per
//     day, per visit or % share), with an optional "Negotiable" tick.
//   - Up to 3 open jobs per clinic. Jobs close themselves after 30 days; on
//     day 25 the clinic is asked "still hiring?".
//   - Apply = the dentist's profile + a short note as a private DentistIn
//     chat with the clinic (dm_conversations, accepted straight away because
//     the clinic asked for it). Their phone goes only if they tick it.
//   - Job alerts (Ashish, 4 Dec 2026: "if a dentist posts a job, notify those
//     who are open to work"): every Open to Work dentist whose city (or the
//     place they typed) and roles match gets an alert, at most ONE a day.
//     The first job of the day goes at once; later ones wait for the 7 PM
//     round-up ("3 new jobs in Pune today"). App push first; WhatsApp only
//     when the push didn't reach a phone or browser.
//   - Closing (filled / filled elsewhere / no longer hiring / expired) and
//     "Not Suitable" send a polite note into each chat automatically.
//
// Off until JOBS_ENABLED=true. WhatsApp parts also need
// JOBS_WHATSAPP_ENABLED=true (templates job_alert_new, job_new_applicant).
// Needs job-posts/1-run-in-supabase.sql.

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, cityNameOf } from '@/lib/national'
import { NATIONAL_ORIGIN, CITY_CONFIGS } from '@/config/cities'
import { cleanName, drName } from '@/lib/dentistName'
import { notifyNetwork } from '@/lib/push'
import { sendWhatsAppTemplate, whatsAppEnabled } from '@/lib/whatsapp'
import { waJobsLink } from '@/lib/waLoginLink'
import { inQuietHours } from '@/lib/networkAlerts'
import { messagesEnabled, optedOutOfWhatsApp } from '@/lib/dentistMessages'

export const MAX_OPEN_JOBS = 3
export const JOB_DAYS = 30
export const NOTE_MAX = 1000
export const ABOUT_MAX = 1500
const HOUR = 3600 * 1000
const DAY = 24 * HOUR

export function jobsEnabled(): boolean {
  return process.env.JOBS_ENABLED === 'true'
}
function jobsWhatsAppOn(): boolean {
  return process.env.JOBS_WHATSAPP_ENABLED === 'true' && whatsAppEnabled()
}

// ── Choices ──────────────────────────────────────────────────────────
export const JOB_ROLES = [
  { slug: 'associate', label: 'Associate Dentist', otw: 'Associate Dentist' },
  { slug: 'consultant', label: 'Visiting Consultant', otw: 'Visiting Consultant' },
  { slug: 'locum', label: 'Locum', otw: 'Locum' },
  { slug: 'teaching', label: 'Teaching', otw: 'Teaching' },
  { slug: 'internship', label: 'Internship', otw: null },
] as const
export type JobRole = (typeof JOB_ROLES)[number]['slug']

export const JOB_SPECIALTIES = [
  { slug: 'general', label: 'General' },
  { slug: 'endodontics', label: 'Endo' },
  { slug: 'orthodontics', label: 'Ortho' },
  { slug: 'oral-surgery', label: 'Oral Surgery' },
  { slug: 'implants', label: 'Implants' },
  { slug: 'pedodontics', label: 'Pedo' },
  { slug: 'periodontics', label: 'Perio' },
  { slug: 'prosthodontics', label: 'Prostho' },
] as const

export const JOB_EXPERIENCE = [
  { slug: 'fresher', label: 'Fresher OK' },
  { slug: '1-3', label: '1–3 Years' },
  { slug: '3-5', label: '3–5 Years' },
  { slug: '5+', label: '5+ Years' },
  { slug: 'any', label: 'Any' },
] as const

export const JOB_TYPES = [
  { slug: 'full_time', label: 'Full Time' },
  { slug: 'part_time', label: 'Part Time' },
] as const

export const PAY_UNITS = [
  { slug: 'month', label: 'Per Month', short: '/ month' },
  { slug: 'day', label: 'Per Day', short: '/ day' },
  { slug: 'visit', label: 'Per Visit', short: 'per visit' },
  { slug: 'share', label: '% Share', short: 'of treatment fee' },
] as const

/** The choices, for the app's form and filters. */
export const JOB_OPTIONS = {
  roles: JOB_ROLES.map(r => ({ slug: r.slug, label: r.label })),
  specialties: JOB_SPECIALTIES.map(s => ({ slug: s.slug, label: s.label })),
  experience: JOB_EXPERIENCE.map(s => ({ slug: s.slug, label: s.label })),
  jobTypes: JOB_TYPES.map(s => ({ slug: s.slug, label: s.label })),
  payUnits: PAY_UNITS.map(s => ({ slug: s.slug, label: s.label })),
}

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export const CLOSE_REASONS = [
  { slug: 'filled_here', label: 'Filled through DentistIn' },
  { slug: 'filled_elsewhere', label: 'Filled elsewhere' },
  { slug: 'not_hiring', label: 'No longer hiring' },
] as const

export const REPORT_REASONS = ['Asks dentists for money', 'Fake or misleading', 'Not a dental job', 'Something else'] as const

const label = <T extends readonly { slug: string; label: string }[]>(list: T, slug: string | null | undefined) =>
  list.find(x => x.slug === slug)?.label || ''
export const roleLabel = (s: string) => label(JOB_ROLES, s) || 'Dentist'
export const specialtyLabel = (s: string) => label(JOB_SPECIALTIES, s) || 'General'
export const experienceLabel = (s: string) => label(JOB_EXPERIENCE, s)

// ── Types ────────────────────────────────────────────────────────────
export interface JobRow {
  id: string; slug: string; dentist_id: string
  role: JobRole; specialty: string; experience: string; job_type: string
  work_days: number[]; start_time: string; end_time: string
  pay_unit: string; pay_min: number; pay_max: number; negotiable: boolean
  about: string | null; city: string; area_name: string | null; clinic_name: string | null
  whatsapp_alerts: boolean; status: 'open' | 'paused' | 'filled' | 'closed' | 'removed'
  close_reason: string | null; hired_dentist_id: string | null
  expires_at: string; renew_nudged_at: string | null; applicant_wa_at: string | null
  created_at: string; updated_at: string; closed_at: string | null
}
const JOB_COLS = 'id, slug, dentist_id, role, specialty, experience, job_type, work_days, start_time, end_time, pay_unit, pay_min, pay_max, negotiable, about, city, area_name, clinic_name, whatsapp_alerts, status, close_reason, hired_dentist_id, expires_at, renew_nudged_at, applicant_wa_at, created_at, updated_at, closed_at'

/** What the website and the app show for a job. Never a phone number. */
export interface JobView {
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
  status: JobRow['status']; open: boolean; closeReason: string | null
  postedAt: string; postedAgo: string; expiresAt: string
  applicants: number
  whatsappAlerts: boolean
  /** Posted in the last 2 days. */
  isNew: boolean
}

// ── Formatting ───────────────────────────────────────────────────────
const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')

export function payLine(j: Pick<JobRow, 'pay_unit' | 'pay_min' | 'pay_max' | 'negotiable'>): string {
  const unit = PAY_UNITS.find(u => u.slug === j.pay_unit) || PAY_UNITS[0]
  let range: string
  if (j.pay_unit === 'share') range = j.pay_min === j.pay_max ? `${j.pay_min}%` : `${j.pay_min}–${j.pay_max}%`
  else range = j.pay_min === j.pay_max ? inr(j.pay_min) : `${inr(j.pay_min)} – ${inr(j.pay_max)}`
  return `${range} ${unit.short}${j.negotiable ? ' · Negotiable' : ''}`
}

/** '10:00:00' → '10 AM'; '16:30' → '4:30 PM'. */
export function fmtTime(t: string | null | undefined): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ''))
  if (!m) return ''
  const h = Number(m[1]), min = Number(m[2])
  const ap = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}${min ? ':' + String(min).padStart(2, '0') : ''} ${ap}`
}

/** [1,2,3,4,5,6] → 'Mon–Sat'; [2,5] → 'Tue, Fri'; all 7 → 'All Days'. */
export function daysLine(days: number[]): string {
  const set = Array.from(new Set((days || []).filter(d => d >= 0 && d <= 6)))
  if (!set.length) return ''
  if (set.length === 7) return 'All Days'
  // Monday-first order, so Mon–Sat reads as one run.
  const order = [1, 2, 3, 4, 5, 6, 0]
  const sorted = order.filter(d => set.includes(d))
  const idx = sorted.map(d => order.indexOf(d))
  const contiguous = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1)
  if (contiguous && sorted.length >= 3) return `${WEEKDAY_SHORT[sorted[0]]}–${WEEKDAY_SHORT[sorted[sorted.length - 1]]}`
  return sorted.map(d => WEEKDAY_SHORT[d]).join(', ')
}

export function agoLine(iso: string, now = Date.now()): string {
  const days = Math.floor((now - new Date(iso).getTime()) / DAY)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return `${days} days ago`
}

function clip(s: string | null | undefined, n: number): string {
  const t = String(s || '').replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t
}

function kebab(s: string): string {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)
}

export function jobTitle(j: Pick<JobRow, 'role' | 'specialty'>): string {
  if (j.role === 'consultant') {
    const spec: Record<string, string> = { endodontics: 'Endodontist', orthodontics: 'Orthodontist', 'oral-surgery': 'Oral Surgeon', implants: 'Implantologist', pedodontics: 'Pedodontist', periodontics: 'Periodontist', prosthodontics: 'Prosthodontist' }
    return spec[j.specialty] ? `Visiting ${spec[j.specialty]}` : 'Visiting Consultant'
  }
  if (j.role === 'associate' && j.specialty !== 'general') {
    const spec: Record<string, string> = { endodontics: 'Endodontist', orthodontics: 'Orthodontist', 'oral-surgery': 'Oral Surgeon', implants: 'Implantologist', pedodontics: 'Pedodontist', periodontics: 'Periodontist', prosthodontics: 'Prosthodontist' }
    return spec[j.specialty] ? `Associate ${spec[j.specialty]}` : 'Associate Dentist'
  }
  return roleLabel(j.role)
}

function toView(j: JobRow, poster: any, applicants: number, now = Date.now()): JobView {
  const cityName = cityNameOf(j.city) || j.city
  const daysTxt = daysLine(j.work_days)
  const hours = `${fmtTime(j.start_time)} – ${fmtTime(j.end_time)}`
  return {
    id: j.id, slug: j.slug, href: `/jobs/${j.slug}`,
    title: jobTitle(j), role: j.role, roleLabel: roleLabel(j.role),
    specialty: j.specialty, specialtyLabel: specialtyLabel(j.specialty),
    experience: j.experience, experienceLabel: experienceLabel(j.experience),
    jobType: j.job_type, jobTypeLabel: j.job_type === 'part_time' ? 'Part Time' : 'Full Time',
    workDays: j.work_days || [], startTime: String(j.start_time).slice(0, 5), endTime: String(j.end_time).slice(0, 5),
    daysLine: daysTxt, hoursLine: hours, timeLine: [daysTxt, hours].filter(Boolean).join(', '),
    payUnit: j.pay_unit, payMin: j.pay_min, payMax: j.pay_max, negotiable: j.negotiable, payLine: payLine(j),
    about: j.about,
    city: j.city, cityName, areaName: j.area_name, place: [j.area_name, cityName].filter(Boolean).join(', '),
    clinicName: j.clinic_name || (poster ? `${drName(poster.name)}'s Clinic` : 'Dental Clinic'),
    poster: {
      id: j.dentist_id, name: drName(poster?.name, 'Dentist'), slug: poster?.slug || '',
      photo: poster?.profile_photo || null, verified: !!poster?.is_verified,
    },
    status: j.status, open: j.status === 'open' && new Date(j.expires_at).getTime() > now,
    closeReason: j.close_reason,
    postedAt: j.created_at, postedAgo: agoLine(j.created_at, now), expiresAt: j.expires_at,
    applicants,
    whatsappAlerts: j.whatsapp_alerts !== false,
    isNew: now - new Date(j.created_at).getTime() < 2 * DAY,
  }
}

async function posters(db: SupabaseClient, ids: string[]): Promise<Map<string, any>> {
  const uniq = Array.from(new Set(ids))
  if (!uniq.length) return new Map()
  const { data } = await db.from('dentists').select('id, name, slug, profile_photo, is_verified').in('id', uniq)
  return new Map((data || []).map((d: any) => [d.id, d]))
}

async function applicantCounts(db: SupabaseClient, jobIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  if (!jobIds.length) return out
  const { data } = await db.from('job_applications').select('job_id').in('job_id', jobIds).limit(5000)
  for (const r of (data || []) as Array<{ job_id: string }>) out.set(r.job_id, (out.get(r.job_id) || 0) + 1)
  return out
}

async function views(db: SupabaseClient, rows: JobRow[]): Promise<JobView[]> {
  const [p, counts] = await Promise.all([posters(db, rows.map(r => r.dentist_id)), applicantCounts(db, rows.map(r => r.id))])
  const now = Date.now()
  return rows.map(r => toView(r, p.get(r.dentist_id), counts.get(r.id) || 0, now))
}

// ── Who can post ─────────────────────────────────────────────────────
export interface Poster {
  id: string; name: string; city: string; clinicName: string | null; areaName: string | null
}

/** A dentist with a clinic on DentistIn, or the reason they can't post. */
export async function posterFor(dentistId: string, db: SupabaseClient = adminDb()): Promise<{ poster: Poster | null; reason: string | null }> {
  const { data } = await db.from('dentists').select('id, name, city, clinic_name, account_type, is_active, areas(name)').eq('id', dentistId).maybeSingle()
  const d = data as any
  if (!d || d.is_active === false) return { poster: null, reason: 'Your profile isn’t active.' }
  if (d.account_type === 'student') return { poster: null, reason: 'Only dentists with a clinic on DentistIn can post jobs.' }
  if (d.account_type === 'no_clinic') return { poster: null, reason: 'Add your clinic first. Only dentists with a clinic on DentistIn can post jobs.' }
  if (!d.city || !(d.city in CITY_CONFIGS)) return { poster: null, reason: 'Add your clinic’s city first.' }
  const area = Array.isArray(d.areas) ? d.areas[0] : d.areas
  return { poster: { id: d.id, name: d.name, city: d.city, clinicName: d.clinic_name || null, areaName: area?.name || null }, reason: null }
}

// ── Input ────────────────────────────────────────────────────────────
export interface JobInput {
  role: JobRole; specialty: string; experience: string; jobType: string
  workDays: number[]; startTime: string; endTime: string
  payUnit: string; payMin: number; payMax: number; negotiable: boolean
  about: string; whatsappAlerts: boolean
}

const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/

export function readJobInput(body: any): { ok: true; value: JobInput } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Invalid request.' }
  const role = JOB_ROLES.find(r => r.slug === body.role)?.slug
  if (!role) return { ok: false, error: 'Pick a role.' }
  const specialty = JOB_SPECIALTIES.find(s => s.slug === body.specialty)?.slug || 'general'
  const experience = JOB_EXPERIENCE.find(s => s.slug === body.experience)?.slug || 'any'
  const jobType = JOB_TYPES.find(s => s.slug === body.jobType)?.slug || 'full_time'
  const workDays = Array.isArray(body.workDays)
    ? Array.from(new Set(body.workDays.map((d: unknown) => Number(d)).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6))) as number[]
    : []
  if (!workDays.length) return { ok: false, error: 'Pick the working days.' }
  const startTime = String(body.startTime || '').trim()
  const endTime = String(body.endTime || '').trim()
  if (!TIME_RE.test(startTime) || !TIME_RE.test(endTime)) return { ok: false, error: 'Add the working hours.' }
  if (startTime === endTime) return { ok: false, error: 'The working hours need a start and an end.' }
  const payUnit = PAY_UNITS.find(u => u.slug === body.payUnit)?.slug
  if (!payUnit) return { ok: false, error: 'Pick how the salary is paid.' }
  const payMin = Math.round(Number(body.payMin))
  const payMax = Math.round(Number(body.payMax))
  if (!Number.isFinite(payMin) || !Number.isFinite(payMax) || payMin <= 0 || payMax <= 0) return { ok: false, error: 'Add the salary range.' }
  if (payMax < payMin) return { ok: false, error: 'The salary range should go from low to high.' }
  if (payUnit === 'share' && payMax > 100) return { ok: false, error: 'A % share can be up to 100%.' }
  if (payUnit !== 'share' && payMax > 10_000_000) return { ok: false, error: 'Please check the salary amount.' }
  const about = String(body.about || '').replace(/\r\n/g, '\n').trim()
  if (about.length > ABOUT_MAX) return { ok: false, error: `About the job can be up to ${ABOUT_MAX} characters.` }
  // A phone number in the post would make it public. Replies come by message.
  if (/(\+?91[\s-]?)?[6-9]\d{2}[\s-]?\d{3}[\s-]?\d{4}/.test(about.replace(/[^\d+\s-]/g, ' '))) {
    return { ok: false, error: 'Please remove the phone number. Dentists reply by private message, and you can share your number in the chat.' }
  }
  return {
    ok: true,
    value: {
      role, specialty, experience, jobType, workDays, startTime, endTime,
      payUnit, payMin, payMax, negotiable: body.negotiable === true, about,
      whatsappAlerts: body.whatsappAlerts !== false,
    },
  }
}

function rowFromInput(v: JobInput) {
  return {
    role: v.role, specialty: v.specialty, experience: v.experience, job_type: v.jobType,
    work_days: v.workDays, start_time: v.startTime, end_time: v.endTime,
    pay_unit: v.payUnit, pay_min: v.payMin, pay_max: v.payMax, negotiable: v.negotiable,
    about: v.about || null, whatsapp_alerts: v.whatsappAlerts,
  }
}

// ── Create / edit ────────────────────────────────────────────────────
export async function createJob(dentistId: string, v: JobInput, db: SupabaseClient = adminDb()): Promise<{ ok: true; job: JobView; matched: number } | { ok: false; error: string; status: number }> {
  const { poster, reason } = await posterFor(dentistId, db)
  if (!poster) return { ok: false, error: reason || 'You can’t post jobs.', status: 403 }
  const { count } = await db.from('jobs').select('id', { count: 'exact', head: true })
    .eq('dentist_id', dentistId).in('status', ['open', 'paused'])
  if ((count ?? 0) >= MAX_OPEN_JOBS) return { ok: false, error: `You can have ${MAX_OPEN_JOBS} open jobs at a time. Close one to post another.`, status: 429 }
  // Up to 10 posts a day, so a mistake can't flood job seekers.
  const { count: today } = await db.from('jobs').select('id', { count: 'exact', head: true })
    .eq('dentist_id', dentistId).gte('created_at', new Date(Date.now() - DAY).toISOString())
  if ((today ?? 0) >= 10) return { ok: false, error: 'You’ve posted a lot of jobs today. Please try again tomorrow.', status: 429 }

  const id = crypto.randomUUID()
  const cityName = cityNameOf(poster.city) || poster.city
  const slug = [kebab(jobTitle(v)), kebab(poster.areaName || ''), kebab(cityName), id.slice(0, 8)].filter(Boolean).join('-')
  const { data, error } = await db.from('jobs').insert({
    id, slug, dentist_id: dentistId, ...rowFromInput(v),
    city: poster.city, area_name: poster.areaName, clinic_name: poster.clinicName,
    expires_at: new Date(Date.now() + JOB_DAYS * DAY).toISOString(),
  }).select(JOB_COLS).single()
  if (error || !data) {
    console.error('[jobs] insert failed', error?.message)
    return { ok: false, error: 'Could not post the job. Please try again.', status: 500 }
  }
  const [job] = await views(db, [data as JobRow])
  const matched = (await matchingSeekers(db, data as JobRow)).length
  return { ok: true, job, matched }
}

export async function updateJob(dentistId: string, jobId: string, v: JobInput, db: SupabaseClient = adminDb()): Promise<{ ok: true; job: JobView } | { ok: false; error: string; status: number }> {
  const row = await ownJob(db, dentistId, jobId)
  if (!row) return { ok: false, error: 'Job not found.', status: 404 }
  if (row.status === 'removed') return { ok: false, error: 'This job was removed by DentistIn.', status: 403 }
  const { data, error } = await db.from('jobs').update({ ...rowFromInput(v), updated_at: new Date().toISOString() })
    .eq('id', jobId).select(JOB_COLS).single()
  if (error || !data) return { ok: false, error: 'Could not save. Please try again.', status: 500 }
  const [job] = await views(db, [data as JobRow])
  return { ok: true, job }
}

async function ownJob(db: SupabaseClient, dentistId: string, jobId: string): Promise<JobRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) return null
  const { data } = await db.from('jobs').select(JOB_COLS).eq('id', jobId).eq('dentist_id', dentistId).maybeSingle()
  return (data as JobRow) || null
}

// ── Reading ──────────────────────────────────────────────────────────
export interface JobFilters { city?: string | null; role?: string | null; specialty?: string | null; experience?: string | null }

/** Open jobs, newest first. `viewerId` hides jobs from dentists they blocked (and who blocked them). */
export async function listOpenJobs(f: JobFilters = {}, viewerId: string | null = null, db: SupabaseClient = adminDb()): Promise<{ ready: boolean; jobs: JobView[] }> {
  let q = db.from('jobs').select(JOB_COLS).eq('status', 'open').gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false }).limit(200)
  if (f.city) q = q.eq('city', f.city)
  if (f.role && JOB_ROLES.some(r => r.slug === f.role)) q = q.eq('role', f.role)
  if (f.specialty && JOB_SPECIALTIES.some(s => s.slug === f.specialty)) q = q.eq('specialty', f.specialty)
  if (f.experience && JOB_EXPERIENCE.some(s => s.slug === f.experience)) q = q.in('experience', f.experience === 'fresher' ? ['fresher', 'any'] : [f.experience, 'any'])
  const { data, error } = await q
  if (error) return { ready: false, jobs: [] }
  let rows = (data || []) as JobRow[]
  if (viewerId) {
    const blocked = await blockedSet(db, viewerId)
    rows = rows.filter(r => !blocked.has(r.dentist_id))
  }
  return { ready: true, jobs: await views(db, rows) }
}

/**
 * Jobs card on the dentist home (website + app, 10 Dec 2026): the newest open
 * jobs in the dentist's city (or anywhere when their city has none), how many
 * are open and how many are new (posted in the last 2 days).
 */
export interface HomeJobs { top: JobView[]; total: number; newCount: number; nearby: boolean }
export async function homeJobs(viewerId: string, city: string | null | undefined, db: SupabaseClient = adminDb(), take = 2): Promise<HomeJobs | null> {
  if (!jobsEnabled()) return null
  const all = await listOpenJobs({}, viewerId, db)
  if (!all.ready) return null
  const near = city ? all.jobs.filter(j => j.city === city) : []
  const pick = near.length ? near : all.jobs
  return { top: pick.slice(0, take), total: all.jobs.length, newCount: all.jobs.filter(j => j.isNew).length, nearby: near.length > 0 }
}

/** Cities that have open jobs, with counts (for the filter). */
export async function openJobCities(db: SupabaseClient = adminDb()): Promise<Array<{ slug: string; name: string; count: number }>> {
  const { data } = await db.from('jobs').select('city').eq('status', 'open').gt('expires_at', new Date().toISOString()).limit(2000)
  const m = new Map<string, number>()
  for (const r of (data || []) as Array<{ city: string }>) m.set(r.city, (m.get(r.city) || 0) + 1)
  return Array.from(m.entries()).map(([slug, count]) => ({ slug, name: cityNameOf(slug) || slug, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

export async function loadJob(slugOrId: string, db: SupabaseClient = adminDb()): Promise<JobView | null> {
  const key = String(slugOrId || '').slice(0, 200)
  if (!key) return null
  const isId = /^[0-9a-f-]{36}$/i.test(key)
  const { data } = await db.from('jobs').select(JOB_COLS).eq(isId ? 'id' : 'slug', key).maybeSingle()
  if (!data || (data as JobRow).status === 'removed') return null
  const [v] = await views(db, [data as JobRow])
  return v
}

async function blockedSet(db: SupabaseClient, viewerId: string): Promise<Set<string>> {
  const [mine, theirs] = await Promise.all([
    db.from('dentist_blocks').select('blocked_id').eq('blocker_id', viewerId).limit(1000),
    db.from('dentist_blocks').select('blocker_id').eq('blocked_id', viewerId).limit(1000),
  ])
  return new Set([
    ...((mine.data || []) as any[]).map(r => r.blocked_id),
    ...((theirs.data || []) as any[]).map(r => r.blocker_id),
  ])
}

/** The viewer's own application to a job, if any. */
export async function myApplication(db: SupabaseClient, jobId: string, dentistId: string): Promise<{ status: string; conversationId: string | null; at: string } | null> {
  const { data } = await db.from('job_applications').select('status, conversation_id, created_at').eq('job_id', jobId).eq('dentist_id', dentistId).maybeSingle()
  return data ? { status: (data as any).status, conversationId: (data as any).conversation_id, at: (data as any).created_at } : null
}

export async function myJobs(dentistId: string, db: SupabaseClient = adminDb()): Promise<Array<JobView & { newApplicants: number }>> {
  const { data } = await db.from('jobs').select(JOB_COLS).eq('dentist_id', dentistId).neq('status', 'removed')
    .order('created_at', { ascending: false }).limit(50)
  const rows = (data || []) as JobRow[]
  const list = await views(db, rows)
  const { data: apps } = rows.length
    ? await db.from('job_applications').select('job_id').in('job_id', rows.map(r => r.id)).eq('status', 'new').limit(5000)
    : { data: [] as any[] }
  const fresh = new Map<string, number>()
  for (const a of (apps || []) as Array<{ job_id: string }>) fresh.set(a.job_id, (fresh.get(a.job_id) || 0) + 1)
  return list.map(j => ({ ...j, newApplicants: fresh.get(j.id) || 0 }))
}

export interface Applicant {
  id: string; status: string; note: string | null; at: string; ago: string
  conversationId: string | null
  dentist: { id: string; name: string; slug: string; photo: string | null; line: string; verified: boolean; phone: string | null }
}

export async function loadApplicants(ownerId: string, jobId: string, db: SupabaseClient = adminDb()): Promise<{ job: JobView; applicants: Applicant[] } | null> {
  const row = await ownJob(db, ownerId, jobId)
  if (!row || row.status === 'removed') return null
  const [job] = await views(db, [row])
  const { data } = await db.from('job_applications').select('id, dentist_id, note, share_phone, status, conversation_id, created_at')
    .eq('job_id', jobId).order('created_at', { ascending: false }).limit(500)
  const apps = (data || []) as any[]
  const ids = apps.map(a => a.dentist_id)
  const { data: ds } = ids.length
    ? await db.from('dentists').select('id, name, slug, profile_photo, is_verified, qualifications, experience_years, city, open_to_work_place, phone, whatsapp').in('id', ids)
    : { data: [] as any[] }
  const byId = new Map((ds || []).map((d: any) => [d.id, d]))
  const now = Date.now()
  const applicants = apps.map(a => {
    const d = byId.get(a.dentist_id) || {}
    const years = typeof d.experience_years === 'number' && d.experience_years > 0 ? `${d.experience_years} yrs` : null
    const where = cityNameOf(d.city) || d.open_to_work_place || null
    return {
      id: a.id, status: a.status, note: a.note, at: a.created_at, ago: agoLine(a.created_at, now),
      conversationId: a.conversation_id,
      dentist: {
        id: a.dentist_id, name: drName(d.name, 'Dentist'), slug: d.slug || '', photo: d.profile_photo || null,
        line: [d.qualifications, years, where].filter(Boolean).join(' · '),
        verified: !!d.is_verified,
        phone: a.share_phone ? (d.whatsapp || d.phone || null) : null,
      },
    }
  })
  return { job, applicants }
}

// ── Applying ─────────────────────────────────────────────────────────
export type ApplyResult = { ok: true; conversationId: string | null } | { ok: false; error: string; status: number }

export async function applyToJob(me: { id: string; name: string }, jobId: string, rawNote: string, sharePhone: boolean, db: SupabaseClient = adminDb()): Promise<ApplyResult> {
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) return { ok: false, error: 'Job not found.', status: 404 }
  const { data: jr } = await db.from('jobs').select(JOB_COLS).eq('id', jobId).maybeSingle()
  const job = jr as JobRow | null
  if (!job || job.status === 'removed') return { ok: false, error: 'Job not found.', status: 404 }
  if (job.status !== 'open' || new Date(job.expires_at).getTime() < Date.now()) return { ok: false, error: 'This job is no longer taking applications.', status: 410 }
  if (job.dentist_id === me.id) return { ok: false, error: 'This is your own job.', status: 400 }
  const note = String(rawNote || '').replace(/\r\n/g, '\n').trim()
  if (note.length > NOTE_MAX) return { ok: false, error: `Your note can be up to ${NOTE_MAX} characters.`, status: 400 }

  const { data: meRow } = await db.from('dentists').select('id, name, account_type, is_active, qualifications, experience_years, phone, whatsapp').eq('id', me.id).maybeSingle()
  const mine = meRow as any
  if (!mine || mine.is_active === false) return { ok: false, error: 'Your profile isn’t active.', status: 403 }
  if (mine.account_type === 'student' && job.role !== 'internship') return { ok: false, error: 'Students can apply to internships. This job needs a registered dentist.', status: 403 }

  const blocked = await blockedSet(db, me.id)
  if (blocked.has(job.dentist_id)) return { ok: false, error: 'This clinic isn’t taking applications from you.', status: 403 }

  const existing = await myApplication(db, job.id, me.id)
  if (existing) return { ok: false, error: 'You’ve already applied to this job.', status: 409 }
  // 20 applications a day keeps it to real interest.
  const { count: today } = await db.from('job_applications').select('id', { count: 'exact', head: true })
    .eq('dentist_id', me.id).gte('created_at', new Date(Date.now() - DAY).toISOString())
  if ((today ?? 0) >= 20) return { ok: false, error: 'You’ve applied to a lot of jobs today. Please try again tomorrow.', status: 429 }

  const { data: app, error } = await db.from('job_applications')
    .insert({ job_id: job.id, dentist_id: me.id, note: note || null, share_phone: sharePhone })
    .select('id').single()
  if (error || !app) {
    if (/duplicate|unique/i.test(error?.message || '')) return { ok: false, error: 'You’ve already applied to this job.', status: 409 }
    console.error('[jobs] apply failed', error?.message)
    return { ok: false, error: 'Could not send your application. Please try again.', status: 500 }
  }

  // The private chat, accepted straight away: the clinic asked for applicants.
  const title = jobTitle(job)
  const clinic = job.clinic_name || 'your clinic'
  const phone = sharePhone ? (mine.whatsapp || mine.phone || '') : ''
  const body = [
    `Applied for ${title} at ${clinic}.`,
    note || null,
    phone ? `My number: ${phone}` : null,
  ].filter(Boolean).join('\n\n')
  let conversationId: string | null = null
  if (messagesEnabled()) {
    conversationId = await postInChat(db, me.id, job.dentist_id, body, true)
    if (conversationId) await db.from('job_applications').update({ conversation_id: conversationId }).eq('id', (app as any).id)
  }

  // Tell the clinic: phone/browser alert, and WhatsApp at most once an hour per job.
  try {
    const { count: total } = await db.from('job_applications').select('id', { count: 'exact', head: true }).eq('job_id', job.id)
    const who = [drName(mine.name, 'A dentist'), [mine.qualifications, typeof mine.experience_years === 'number' && mine.experience_years > 0 ? `${mine.experience_years} yrs` : null].filter(Boolean).join(' · ')].filter(Boolean).join(', ')
    await notifyNetwork(job.dentist_id, {
      title: `New applicant: ${title}`,
      body: `${who} applied. Tap to see the profile.`,
      url: `/jobs/mine/${job.id}`,
      tag: `job-${job.id}`,
    })
    const lastWa = job.applicant_wa_at ? new Date(job.applicant_wa_at).getTime() : 0
    if (job.whatsapp_alerts && jobsWhatsAppOn() && Date.now() - lastWa > HOUR) {
      const { data: owner } = await db.from('dentists').select('name, phone, whatsapp').eq('id', job.dentist_id).maybeSingle()
      const to = (owner as any)?.whatsapp || (owner as any)?.phone
      if (to && !(await optedOutOfWhatsApp(db, to))) {
        const n = total ?? 1
        const summary = `${drName(mine.name, 'A dentist')} applied for your ${title} job. ${n} applicant${n === 1 ? '' : 's'} so far.`
        const res = await sendWhatsAppTemplate(to, 'job_new_applicant', [firstName((owner as any).name), summary, waJobsLink(job.dentist_id, job.id)])
        if (res.success) await db.from('jobs').update({ applicant_wa_at: new Date().toISOString() }).eq('id', job.id)
      }
    }
  } catch (err: any) {
    console.error('[jobs] applicant alert failed', err?.message)
  }
  return { ok: true, conversationId }
}

function firstName(name: string | null | undefined): string {
  const n = cleanName(name)
  return n.split(' ')[0] || 'Doctor'
}

/**
 * Adds one message to the chat between `from` and `to` (creating it, as
 * accepted, if needed). Returns the conversation id, or null on failure.
 */
async function postInChat(db: SupabaseClient, from: string, to: string, body: string, markRead: boolean): Promise<string | null> {
  try {
    const [a, b] = from < to ? [from, to] : [to, from]
    let { data: conv } = await db.from('dm_conversations').select('id, dentist_a, status').eq('dentist_a', a).eq('dentist_b', b).maybeSingle()
    if (!conv) {
      const { data: created, error } = await db.from('dm_conversations')
        .insert({ dentist_a: a, dentist_b: b, started_by: from, status: 'accepted' }).select('id, dentist_a, status').single()
      if (error) {
        const again = await db.from('dm_conversations').select('id, dentist_a, status').eq('dentist_a', a).eq('dentist_b', b).maybeSingle()
        conv = again.data
      } else conv = created
    }
    if (!conv) return null
    const text = body.slice(0, 2000)
    const { data: msg, error: mErr } = await db.from('dm_messages').insert({ conversation_id: (conv as any).id, sender_id: from, body: text }).select('created_at').single()
    if (mErr || !msg) return null
    const readCol = (conv as any).dentist_a === from ? 'a_read_at' : 'b_read_at'
    await db.from('dm_conversations').update({
      status: 'accepted', last_message_at: (msg as any).created_at, last_sender_id: from, last_preview: clip(text, 140),
      ...(markRead ? { [readCol]: new Date().toISOString() } : {}),
    }).eq('id', (conv as any).id)
    return (conv as any).id
  } catch (err: any) {
    console.error('[jobs] chat message failed', err?.message)
    return null
  }
}

/** The job pinned at the top of a chat that started from an application. */
export async function jobForChat(conversationId: string, db: SupabaseClient = adminDb()): Promise<{ title: string; clinic: string; pay: string; href: string; open: boolean } | null> {
  if (!conversationId) return null
  const { data } = await db.from('job_applications').select('job_id, created_at').eq('conversation_id', conversationId)
    .order('created_at', { ascending: false }).limit(1)
  const jobId = (data || [])[0]?.job_id
  if (!jobId) return null
  const { data: jr } = await db.from('jobs').select(JOB_COLS).eq('id', jobId).maybeSingle()
  const j = jr as JobRow | null
  if (!j || j.status === 'removed') return null
  return {
    title: jobTitle(j), clinic: j.clinic_name || 'Dental Clinic', pay: payLine(j), href: `/jobs/${j.slug}`,
    open: j.status === 'open' && new Date(j.expires_at).getTime() > Date.now(),
  }
}

// ── Clinic actions ───────────────────────────────────────────────────
const POLITE_NOT_SUITABLE = (title: string, clinic: string) =>
  `Thank you for applying for ${title} at ${clinic}. The clinic has moved ahead with other applicants this time. We wish you the best.\n\n(Sent by DentistIn for the clinic)`
const POLITE_CLOSED = (title: string, clinic: string, filled: boolean) =>
  `Thank you for applying for ${title} at ${clinic}. ${filled ? 'The position has now been filled.' : 'The clinic has closed this job.'} We wish you the best.\n\n(Sent by DentistIn for the clinic)`

export type JobAction = 'pause' | 'resume' | 'close' | 'renew'

export async function jobAction(ownerId: string, jobId: string, action: JobAction, extra: { reason?: string; hiredId?: string | null } = {}, db: SupabaseClient = adminDb()): Promise<{ ok: true; job: JobView } | { ok: false; error: string; status: number }> {
  const row = await ownJob(db, ownerId, jobId)
  if (!row) return { ok: false, error: 'Job not found.', status: 404 }
  if (row.status === 'removed') return { ok: false, error: 'This job was removed by DentistIn.', status: 403 }
  const now = new Date().toISOString()
  let patch: Record<string, unknown> = {}
  if (action === 'pause') {
    if (row.status !== 'open') return { ok: false, error: 'Only an open job can be paused.', status: 400 }
    patch = { status: 'paused' }
  } else if (action === 'resume' || action === 'renew') {
    if (row.status === 'filled' || row.status === 'closed') {
      // Reopening a closed job is fine too, but counts toward the limit.
      const { count } = await db.from('jobs').select('id', { count: 'exact', head: true }).eq('dentist_id', ownerId).in('status', ['open', 'paused'])
      if ((count ?? 0) >= MAX_OPEN_JOBS) return { ok: false, error: `You can have ${MAX_OPEN_JOBS} open jobs at a time.`, status: 429 }
    }
    patch = { status: 'open', close_reason: null, closed_at: null, renew_nudged_at: null, expires_at: new Date(Date.now() + JOB_DAYS * DAY).toISOString() }
  } else if (action === 'close') {
    const reason = CLOSE_REASONS.find(r => r.slug === extra.reason)?.slug || 'not_hiring'
    let hired: string | null = null
    if (reason === 'filled_here' && extra.hiredId) {
      const { data: h } = await db.from('job_applications').select('id, dentist_id').eq('job_id', jobId).eq('dentist_id', extra.hiredId).maybeSingle()
      if (h) hired = (h as any).dentist_id
    }
    patch = { status: reason === 'not_hiring' ? 'closed' : 'filled', close_reason: reason, hired_dentist_id: hired, closed_at: now }
    if (hired) await db.from('job_applications').update({ status: 'hired', updated_at: now }).eq('job_id', jobId).eq('dentist_id', hired)
    await notifyWaitingApplicants(db, row, reason !== 'not_hiring', hired)
  } else {
    return { ok: false, error: 'Unknown action.', status: 400 }
  }
  const { data, error } = await db.from('jobs').update({ ...patch, updated_at: now }).eq('id', jobId).select(JOB_COLS).single()
  if (error || !data) return { ok: false, error: 'Could not save. Please try again.', status: 500 }
  const [job] = await views(db, [data as JobRow])
  return { ok: true, job }
}

/** Every applicant still waiting gets a polite note; their application closes. */
async function notifyWaitingApplicants(db: SupabaseClient, job: JobRow, filled: boolean, hiredId: string | null): Promise<number> {
  const { data } = await db.from('job_applications').select('id, dentist_id, status').eq('job_id', job.id).in('status', ['new', 'shortlisted']).limit(500)
  const waiting = ((data || []) as any[]).filter(a => a.dentist_id !== hiredId)
  const title = jobTitle(job)
  const clinic = job.clinic_name || 'the clinic'
  for (const a of waiting) {
    if (messagesEnabled()) await postInChat(db, job.dentist_id, a.dentist_id, POLITE_CLOSED(title, clinic, filled), false)
  }
  if (waiting.length) await db.from('job_applications').update({ status: 'closed', updated_at: new Date().toISOString() }).in('id', waiting.map(a => a.id))
  return waiting.length
}

export type ApplicationAction = 'shortlist' | 'not_suitable' | 'undo'

export async function applicationAction(ownerId: string, applicationId: string, action: ApplicationAction, db: SupabaseClient = adminDb()): Promise<{ ok: true; status: string } | { ok: false; error: string; status: number }> {
  if (!/^[0-9a-f-]{36}$/i.test(applicationId)) return { ok: false, error: 'Not found.', status: 404 }
  const { data: a } = await db.from('job_applications').select('id, job_id, dentist_id, status').eq('id', applicationId).maybeSingle()
  if (!a) return { ok: false, error: 'Not found.', status: 404 }
  const job = await ownJob(db, ownerId, (a as any).job_id)
  if (!job) return { ok: false, error: 'Not found.', status: 404 }
  const cur = (a as any).status as string
  if (cur === 'closed' || cur === 'hired') return { ok: false, error: 'This application is already closed.', status: 400 }
  let next = cur
  if (action === 'shortlist') next = 'shortlisted'
  else if (action === 'undo') {
    if (cur === 'not_suitable') return { ok: false, error: 'The applicant was already told. You can still message them.', status: 400 }
    next = 'new'
  } else if (action === 'not_suitable') {
    next = 'not_suitable'
    if (cur !== 'not_suitable' && messagesEnabled()) {
      await postInChat(db, ownerId, (a as any).dentist_id, POLITE_NOT_SUITABLE(jobTitle(job), job.clinic_name || 'the clinic'), false)
    }
  } else return { ok: false, error: 'Unknown action.', status: 400 }
  await db.from('job_applications').update({ status: next, updated_at: new Date().toISOString() }).eq('id', applicationId)
  return { ok: true, status: next }
}

export async function reportJob(reporterId: string, jobId: string, reason: string, db: SupabaseClient = adminDb()): Promise<{ ok: boolean; error?: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) return { ok: false, error: 'Job not found.' }
  const why = (REPORT_REASONS as readonly string[]).includes(reason) ? reason : 'Something else'
  const { error } = await db.from('job_reports').insert({ job_id: jobId, reporter_id: reporterId, reason: why })
  if (error && !/duplicate|unique/i.test(error.message)) return { ok: false, error: 'Could not send the report.' }
  // Three reports take a job off the board until admin looks at it.
  const { count } = await db.from('job_reports').select('id', { count: 'exact', head: true }).eq('job_id', jobId)
  if ((count ?? 0) >= 3) await db.from('jobs').update({ status: 'paused', updated_at: new Date().toISOString() }).eq('id', jobId).eq('status', 'open')
  return { ok: true }
}

/** Admin: take a job down for good. */
export async function removeJob(jobId: string, db: SupabaseClient = adminDb()): Promise<boolean> {
  const { data: jr } = await db.from('jobs').select(JOB_COLS).eq('id', jobId).maybeSingle()
  if (!jr) return false
  const now = new Date().toISOString()
  await db.from('jobs').update({ status: 'removed', close_reason: 'removed', closed_at: now, updated_at: now }).eq('id', jobId)
  await db.from('job_applications').update({ status: 'closed', updated_at: now }).eq('job_id', jobId).in('status', ['new', 'shortlisted'])
  return true
}

// ── Job alerts to Open to Work dentists ──────────────────────────────
interface Seeker {
  id: string; name: string; city: string | null; open_to_work_roles: string[] | null; open_to_work_place: string | null
  phone: string | null; whatsapp: string | null
}
const SEEKER_COLS = 'id, name, city, open_to_work_roles, open_to_work_place, phone, whatsapp, account_type, is_active, open_to_work, open_to_work_alerts'

/** Does this Open to Work dentist want this job? Same city, or the place they typed names it; and one of their roles. */
export function seekerMatches(s: Pick<Seeker, 'city' | 'open_to_work_roles' | 'open_to_work_place'>, j: Pick<JobRow, 'city' | 'role'>): boolean {
  const roleOtw = JOB_ROLES.find(r => r.slug === j.role)?.otw
  if (!roleOtw) return false // internships: students browse, no alerts
  const roles = Array.isArray(s.open_to_work_roles) ? s.open_to_work_roles : []
  if (roles.length && !roles.includes(roleOtw)) return false
  return placeMatches(s, j.city)
}

/** Same city, or the place they typed names this city (or "anywhere"). */
function placeMatches(s: Pick<Seeker, 'city' | 'open_to_work_place'>, city: string): boolean {
  if (s.city && s.city === city) return true
  const place = String(s.open_to_work_place || '').toLowerCase()
  if (!place) return false
  if (/\b(anywhere|any city|all india|pan india|any where)\b/.test(place)) return true
  const name = (cityNameOf(city) || city).toLowerCase()
  return place.includes(name) || place.includes(city.replace(/-/g, ' '))
}

/** How many Open to Work dentists (alerts on) would hear about a job in this city. */
export async function countOpenSeekers(city: string, excludeId: string, db: SupabaseClient = adminDb()): Promise<number> {
  const { data } = await db.from('dentists').select(SEEKER_COLS)
    .eq('open_to_work', true).eq('open_to_work_alerts', true).eq('is_active', true).neq('account_type', 'student')
    .neq('id', excludeId).limit(3000)
  return ((data || []) as any[]).filter(s => placeMatches(s, city)).length
}

async function matchingSeekers(db: SupabaseClient, job: JobRow): Promise<Seeker[]> {
  const { data } = await db.from('dentists').select(SEEKER_COLS)
    .eq('open_to_work', true).eq('open_to_work_alerts', true).eq('is_active', true).neq('account_type', 'student')
    .neq('id', job.dentist_id).limit(3000)
  const blockedByPoster = await blockedSet(db, job.dentist_id)
  return ((data || []) as any[]).filter(s => !blockedByPoster.has(s.id) && seekerMatches(s, job)) as Seeker[]
}

const IST_OFFSET_MS = 330 * 60 * 1000
function istDayStart(now = Date.now()): number {
  const d = new Date(now + IST_OFFSET_MS)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - IST_OFFSET_MS
}

/**
 * Sends one alert to one Open to Work dentist covering every matching job
 * posted since their last alert. Returns false (sends nothing) if they
 * already had a job alert today (IST), or there's nothing new.
 */
async function alertSeeker(db: SupabaseClient, s: Seeker, openJobs: JobRow[], now = Date.now()): Promise<'push' | 'whatsapp' | 'none' | 'skipped'> {
  const { data: last } = await db.from('job_alerts').select('sent_at').eq('dentist_id', s.id).order('sent_at', { ascending: false }).limit(1)
  const lastAt = (last || [])[0]?.sent_at ? new Date((last as any)[0].sent_at).getTime() : 0
  if (lastAt >= istDayStart(now)) return 'skipped'
  const since = Math.max(lastAt, now - 3 * DAY)
  let fresh = openJobs.filter(j => new Date(j.created_at).getTime() > since && j.dentist_id !== s.id && seekerMatches(s, j))
  if (!fresh.length) return 'skipped'
  const { data: applied } = await db.from('job_applications').select('job_id').eq('dentist_id', s.id).in('job_id', fresh.map(j => j.id))
  const appliedIds = new Set(((applied || []) as any[]).map(a => a.job_id))
  fresh = fresh.filter(j => !appliedIds.has(j.id))
  if (!fresh.length) return 'skipped'

  const first = fresh[0]
  const firstLine = `${jobTitle(first)}, ${[first.area_name, cityNameOf(first.city)].filter(Boolean).join(', ')} · ${payLine(first)}`
  const cities = Array.from(new Set(fresh.map(j => cityNameOf(j.city) || j.city)))
  const title = fresh.length === 1 ? 'New job for you' : `${fresh.length} new jobs${cities.length === 1 ? ` in ${cities[0]}` : ''} for you`
  const body = fresh.length === 1 ? firstLine : `${firstLine}, and ${fresh.length - 1} more`
  const url = fresh.length === 1 ? `/jobs/${first.slug}` : '/jobs'

  let channel: 'push' | 'whatsapp' | 'none' = 'none'
  const pushed = await notifyNetwork(s.id, { title, body, url, tag: 'job-alert' })
  if (pushed) channel = 'push'
  else if (jobsWhatsAppOn()) {
    const to = s.whatsapp || s.phone
    if (to && !(await optedOutOfWhatsApp(db, to))) {
      const res = await sendWhatsAppTemplate(to, 'job_alert_new', [firstName(s.name), fresh.length === 1 ? firstLine : `${title}: ${body}`, waJobsLink(s.id)])
      if (res.success) channel = 'whatsapp'
    }
  }
  // Logged even when nothing reached them, so the daily limit still holds.
  await db.from('job_alerts').insert({ dentist_id: s.id, job_ids: fresh.map(j => j.id), channel })
  return channel
}

async function openJobRows(db: SupabaseClient, sinceMs: number): Promise<JobRow[]> {
  const { data } = await db.from('jobs').select(JOB_COLS).eq('status', 'open').gt('expires_at', new Date().toISOString())
    .gte('created_at', new Date(sinceMs).toISOString()).order('created_at', { ascending: false }).limit(500)
  return (data || []) as JobRow[]
}

/** Right after a job is posted: alert matching seekers who had no job alert today. Outside 8 AM–9 PM IST it waits for the round-up. */
export async function alertForNewJob(jobId: string, db: SupabaseClient = adminDb()): Promise<{ matched: number; sent: number }> {
  if (!jobsEnabled() || inQuietHours()) return { matched: 0, sent: 0 }
  const { data: jr } = await db.from('jobs').select(JOB_COLS).eq('id', jobId).maybeSingle()
  const job = jr as JobRow | null
  if (!job || job.status !== 'open') return { matched: 0, sent: 0 }
  const seekers = await matchingSeekers(db, job)
  const open = await openJobRows(db, Date.now() - 3 * DAY)
  let sent = 0
  for (let i = 0; i < seekers.length; i += 10) {
    const batch = seekers.slice(i, i + 10)
    const res = await Promise.allSettled(batch.map(s => alertSeeker(db, s, open)))
    sent += res.filter(r => r.status === 'fulfilled' && r.value !== 'skipped').length
  }
  return { matched: seekers.length, sent }
}

/** 7 PM IST round-up: one alert for everyone with matching jobs they haven't heard about, unless they had one today. */
export async function eveningRoundup(db: SupabaseClient = adminDb(), dry = false): Promise<{ seekers: number; sent: number }> {
  const open = await openJobRows(db, Date.now() - 3 * DAY)
  if (!open.length) return { seekers: 0, sent: 0 }
  const { data } = await db.from('dentists').select(SEEKER_COLS)
    .eq('open_to_work', true).eq('open_to_work_alerts', true).eq('is_active', true).neq('account_type', 'student').limit(3000)
  const seekers = ((data || []) as any[]).filter(s => open.some(j => j.dentist_id !== s.id && seekerMatches(s, j))) as Seeker[]
  if (dry) return { seekers: seekers.length, sent: 0 }
  let sent = 0
  for (let i = 0; i < seekers.length; i += 10) {
    const res = await Promise.allSettled(seekers.slice(i, i + 10).map(async s => {
      const blocked = await blockedSet(db, s.id)
      return alertSeeker(db, s, open.filter(j => !blocked.has(j.dentist_id)))
    }))
    sent += res.filter(r => r.status === 'fulfilled' && r.value !== 'skipped').length
  }
  return { seekers: seekers.length, sent }
}

/** Daily: close jobs past 30 days (applicants told), and ask on day 25 "still hiring?". */
export async function expireAndNudge(db: SupabaseClient = adminDb(), dry = false): Promise<{ expired: number; nudged: number }> {
  const nowIso = new Date().toISOString()
  const { data: old } = await db.from('jobs').select(JOB_COLS).in('status', ['open', 'paused']).lte('expires_at', nowIso).limit(200)
  let expired = 0
  for (const j of (old || []) as JobRow[]) {
    if (dry) { expired++; continue }
    await db.from('jobs').update({ status: 'closed', close_reason: 'expired', closed_at: nowIso, updated_at: nowIso }).eq('id', j.id)
    await notifyWaitingApplicants(db, j, false, null)
    expired++
  }
  const soon = new Date(Date.now() + 5 * DAY).toISOString()
  const { data: due } = await db.from('jobs').select(JOB_COLS).eq('status', 'open').is('renew_nudged_at', null)
    .gt('expires_at', nowIso).lte('expires_at', soon).limit(200)
  let nudged = 0
  for (const j of (due || []) as JobRow[]) {
    if (dry) { nudged++; continue }
    await notifyNetwork(j.dentist_id, {
      title: 'Still hiring?',
      body: `Your ${jobTitle(j)} job closes in a few days. Keep it open for 30 more days with one tap.`,
      url: `/jobs/mine/${j.id}`, tag: `job-renew-${j.id}`,
    })
    await db.from('jobs').update({ renew_nudged_at: nowIso }).eq('id', j.id)
    nudged++
  }
  return { expired, nudged }
}

// ── Google job search (JobPosting structured data) ───────────────────
export function jobPostingJsonLd(j: JobView): Record<string, unknown> {
  const unitText: Record<string, string> = { month: 'MONTH', day: 'DAY' }
  const descParts = [
    `${j.title} at ${j.clinicName}, ${j.place}.`,
    `Working time: ${j.timeLine}.`,
    `Salary: ${j.payLine}.`,
    j.experienceLabel ? `Experience: ${j.experienceLabel}.` : null,
    j.about || null,
    'Apply on DentistIn India with your profile. DentistIn never charges dentists to apply.',
  ].filter(Boolean)
  return {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: j.title,
    description: descParts.map(p => `<p>${escapeHtml(String(p))}</p>`).join(''),
    datePosted: j.postedAt,
    validThrough: j.expiresAt,
    employmentType: j.role === 'internship' ? 'INTERN' : j.role === 'locum' ? 'TEMPORARY' : j.role === 'consultant' ? 'CONTRACTOR' : j.jobType === 'part_time' ? 'PART_TIME' : 'FULL_TIME',
    hiringOrganization: { '@type': 'Organization', name: j.clinicName, sameAs: j.poster.slug ? `${NATIONAL_ORIGIN}/professional/${j.poster.slug}` : undefined },
    jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: j.areaName || j.cityName, addressRegion: j.cityName, addressCountry: 'IN' } },
    ...(unitText[j.payUnit] ? {
      baseSalary: { '@type': 'MonetaryAmount', currency: 'INR', value: { '@type': 'QuantitativeValue', minValue: j.payMin, maxValue: j.payMax, unitText: unitText[j.payUnit] } },
    } : {}),
    directApply: true,
    url: `${NATIONAL_ORIGIN}${j.href}`,
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
}
