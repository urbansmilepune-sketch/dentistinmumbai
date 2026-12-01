/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped (no generated DB types in this repo) */
// Find a visiting consultant (1 Dec 2026, mockup approved by Ashish the same
// day: /mnt/project-files/visiting-consultant/mockup.html).
//
// GP dentists on dentistinindia.in find endodontists, implantologists,
// orthodontists and oral surgeons who visit their area and request a visit
// (or send the patient to the consultant's clinic). The consultant answers
// with a WhatsApp quick-reply button (Accept / Suggest another day / Can't
// this time) or on /consultants/requests. Either side can invite the other.
//
// Rules (from the approved plan):
//   - No paid ranking, ever. Order: visits your area, then next visit date,
//     then distance from your clinic.
//   - Only council-verified (dentists.is_verified) consultants are listed.
//   - Patient names never go in a request; X-rays are shown only to the
//     two dentists on the request.
//   - Phone numbers are shared only after the consultant accepts.
//   - The after-visit rating is private (only DentistIn sees it).
//   - Free for both sides; no booking fee until 100 requests a month.
//
// Tables: supabase/migrations/20261201150000_visiting_consultants.sql (run
// by hand). Until it runs, every page says "opening soon".
// The finder, requests and WhatsApp messages are off until
// CONSULTANTS_ENABLED=true (after Meta approves the 4 templates). The setup
// page (/consultants/setup) works before that, so the pilot consultants can
// list their days first.

import { NATIONAL_ORIGIN } from '@/config/cities'
import { adminDb, isMissingColumnError } from '@/lib/national'
import { cleanName, drName } from '@/lib/dentistName'
import { haversineKm } from '@/lib/distance'
import { sendWhatsAppTemplate, sendWhatsAppText } from '@/lib/whatsapp'
import { waConsultantsLink } from '@/lib/waLoginLink'
import { CONSULTANT_SPECIALTIES, specialtyLabel, WEEKDAYS, fmtTime, fmtWindow, fmtDate } from '@/lib/consultantSpecialties'


export function consultantsEnabled(): boolean {
  return process.env.CONSULTANTS_ENABLED === 'true'
}

export { CONSULTANT_SPECIALTIES, specialtyLabel, WEEKDAYS, fmtTime, fmtWindow, fmtDate }

// ---------- dates and times (all IST) ----------

const IST_MS = 330 * 60000

/** Today's date in IST as "YYYY-MM-DD". */
export function istToday(now = Date.now()): string {
  return new Date(now + IST_MS).toISOString().slice(0, 10)
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** The next `count` dates (from tomorrow) that fall on this weekday. */
export function nextDates(weekday: number, count: number, now = Date.now()): string[] {
  const out: string[] = []
  let d = addDays(istToday(now), 1)
  for (let i = 0; i < 60 && out.length < count; i++) {
    if (new Date(`${d}T00:00:00Z`).getUTCDay() === weekday) out.push(d)
    d = addDays(d, 1)
  }
  return out
}

// ---------- types ----------

export interface VisitDay { id?: string; area_id: string | null; area_name: string; weekday: number; start_time: string; end_time: string }

export interface ViewerClinic {
  id: string
  name: string
  city: string | null
  clinic_name: string | null
  area_id: string | null
  area_name: string | null
  lat: number | null
  lng: number | null
  phone: string | null
}

export interface ConsultantCard {
  id: string
  slug: string
  name: string
  photo: string | null
  qualifications: string | null
  specialties: string[]
  takes_referrals: boolean
  note: string | null
  clinic_name: string | null
  area_name: string | null
  days: VisitDay[]
  visitsYourArea: boolean
  next: { date: string; window: string; area: string } | null
  km: number | null
  gpCount: number
  caseCount: number
}

export interface Slot { date: string; window: string; area: string }

// ---------- reads ----------

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

export async function loadViewerClinic(dentistId: string): Promise<ViewerClinic | null> {
  const { data } = await adminDb().from('dentists')
    .select('id, name, city, clinic_name, area_id, lat, lng, phone, whatsapp, areas(name)')
    .eq('id', dentistId).maybeSingle()
  if (!data) return null
  const d = data as Record<string, any>
  const area = Array.isArray(d.areas) ? d.areas[0] : d.areas
  return {
    id: d.id, name: d.name, city: d.city, clinic_name: d.clinic_name || null,
    area_id: d.area_id || null, area_name: area?.name || null,
    lat: num(d.lat), lng: num(d.lng), phone: d.whatsapp || d.phone || null,
  }
}

function inArea(day: VisitDay, clinic: Pick<ViewerClinic, 'area_id' | 'area_name'>): boolean {
  if (day.area_id && clinic.area_id) return day.area_id === clinic.area_id
  return !!clinic.area_name && day.area_name.trim().toLowerCase() === clinic.area_name.trim().toLowerCase()
}

/** Next visit dates, preferring days in the GP's area. */
export function slotsFor(days: VisitDay[], clinic: Pick<ViewerClinic, 'area_id' | 'area_name'> | null, count = 3, now = Date.now()): { slots: Slot[]; inYourArea: boolean } {
  const local = clinic ? days.filter(d => inArea(d, clinic)) : []
  const use = local.length ? local : days
  const all: Slot[] = []
  for (const d of use) {
    for (const date of nextDates(d.weekday, count, now)) all.push({ date, window: fmtWindow(d.start_time, d.end_time), area: d.area_name })
  }
  all.sort((a, b) => a.date.localeCompare(b.date))
  const seen = new Set<string>()
  const slots = all.filter(s => { const k = s.date; if (seen.has(k)) return false; seen.add(k); return true }).slice(0, count)
  return { slots, inYourArea: local.length > 0 }
}

type Loaded = { ready: boolean; items: ConsultantCard[] }

async function buildCards(db: ReturnType<typeof adminDb>, profiles: Array<Record<string, any>>, clinic: ViewerClinic | null): Promise<ConsultantCard[]> {
  const ids = profiles.map(p => p.dentist_id as string)
  if (!ids.length) return []
  const [dentists, days, links, cases] = await Promise.all([
    db.from('dentists').select('id, slug, name, profile_photo, qualifications, clinic_name, lat, lng, is_active, is_verified, areas(name)').in('id', ids),
    db.from('consultant_visit_days').select('*').in('consultant_id', ids).order('weekday'),
    db.from('consultant_links').select('consultant_id').in('consultant_id', ids).limit(10000),
    db.from('cases').select('dentist_id').in('dentist_id', ids).eq('status', 'approved').limit(10000),
  ])
  const gpCount = new Map<string, number>()
  for (const l of (links.data || []) as Array<{ consultant_id: string }>) gpCount.set(l.consultant_id, (gpCount.get(l.consultant_id) || 0) + 1)
  const caseCount = new Map<string, number>()
  for (const c of (cases.data || []) as Array<{ dentist_id: string }>) caseCount.set(c.dentist_id, (caseCount.get(c.dentist_id) || 0) + 1)
  const byId = new Map(((dentists.data || []) as Array<Record<string, any>>).map(d => [d.id, d]))
  const out: ConsultantCard[] = []
  for (const p of profiles) {
    const d = byId.get(p.dentist_id)
    if (!d || d.is_active === false || !d.is_verified) continue
    const myDays = ((days.data || []) as VisitDay[] & Array<Record<string, any>>).filter((v: any) => v.consultant_id === d.id)
    const { slots, inYourArea } = slotsFor(myDays, clinic, 1)
    const dl = num(d.lat), dg = num(d.lng)
    const km = clinic?.lat != null && clinic?.lng != null && dl != null && dg != null ? haversineKm(clinic.lat, clinic.lng, dl, dg) : null
    const area = Array.isArray(d.areas) ? d.areas[0] : d.areas
    out.push({
      id: d.id, slug: d.slug, name: d.name, photo: d.profile_photo || null, qualifications: d.qualifications || null,
      specialties: p.specialties || [], takes_referrals: p.takes_referrals !== false, note: p.note || null,
      clinic_name: d.clinic_name || null, area_name: area?.name || null,
      days: myDays, visitsYourArea: inYourArea, next: slots[0] || null, km,
      gpCount: gpCount.get(d.id) || 0, caseCount: caseCount.get(d.id) || 0,
    })
  }
  return out
}

/**
 * Consultants of one specialty for a GP, in their city. Order (never paid):
 * visits your area first, then the soonest next visit, then distance.
 */
export async function listConsultants(clinic: ViewerClinic, specialty: string): Promise<Loaded> {
  const db = adminDb()
  const { data, error } = await db.from('consultant_profiles').select('*')
    .eq('paused', false).contains('specialties', [specialty]).neq('dentist_id', clinic.id).limit(500)
  if (error) {
    if (isMissingColumnError(error)) return { ready: false, items: [] }
    throw error
  }
  let items = await buildCards(db, (data || []) as Array<Record<string, any>>, clinic)
  // Same city only (consultants travel within a city). Consultants with no
  // visit days yet are still shown if they take referrals to their clinic.
  const { data: cityRows } = await db.from('dentists').select('id, city').in('id', items.map(i => i.id))
  const cityOf = new Map(((cityRows || []) as Array<{ id: string; city: string | null }>).map(r => [r.id, r.city]))
  items = items.filter(i => !clinic.city || cityOf.get(i.id) === clinic.city).filter(i => i.days.length || i.takes_referrals)
  items.sort((a, b) =>
    Number(b.visitsYourArea) - Number(a.visitsYourArea)
    || (a.next?.date || '9999').localeCompare(b.next?.date || '9999')
    || (a.km ?? 9999) - (b.km ?? 9999))
  return { ready: true, items }
}

export async function loadConsultantBySlug(slug: string, clinic: ViewerClinic | null): Promise<{ ready: boolean; card: ConsultantCard | null; paused: boolean }> {
  const db = adminDb()
  const { data: d } = await db.from('dentists').select('id').eq('slug', slug).maybeSingle()
  if (!d) return { ready: true, card: null, paused: false }
  const { data: p, error } = await db.from('consultant_profiles').select('*').eq('dentist_id', (d as any).id).maybeSingle()
  if (error) return { ready: !isMissingColumnError(error), card: null, paused: false }
  if (!p) return { ready: true, card: null, paused: false }
  const cards = await buildCards(db, [p as Record<string, any>], clinic)
  return { ready: true, card: cards[0] || null, paused: !!(p as any).paused }
}

// ---------- WhatsApp ----------

export function firstNameOf(name: string | null | undefined): string {
  return cleanName(name).split(' ')[0] || 'Doctor'
}

/** "Fri 4 Dec, 4–8 PM at Smile Care, Kothrud" / "patient to your clinic". */
export function whenLine(r: { mode: string; visit_date: string | null; time_window: string | null; suggested_day?: string | null; status?: string }, gp?: { clinic_name: string | null; area_name: string | null }): string {
  const day = r.visit_date ? `${fmtDate(r.visit_date)}${r.time_window ? `, ${r.time_window}` : ''}` : (r.time_window || 'a day you suggest')
  if (r.mode === 'send') return `patient to your clinic, ${day}`
  const where = [gp?.clinic_name, gp?.area_name].filter(Boolean).join(', ')
  return where ? `${day} at ${where}` : day
}

export async function phoneOf(dentistId: string): Promise<string | null> {
  const { data } = await adminDb().from('dentists').select('phone, whatsapp').eq('id', dentistId).maybeSingle()
  return (data as any)?.whatsapp || (data as any)?.phone || null
}

/** Shown only after the consultant accepts: "98220 41177". */
export function prettyPhone(p: string | null): string {
  const d = String(p || '').replace(/\D/g, '').slice(-10)
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : ''
}

async function sendUpdate(to: { id: string; name: string }, other: string, line: string) {
  if (!consultantsEnabled()) return
  const phone = await phoneOf(to.id)
  if (!phone) return
  await sendWhatsAppTemplate(phone, 'consultant_request_update', [firstNameOf(to.name), other, line, waConsultantsLink(to.id)])
}

export async function sendNewRequestWhatsApp(req: Record<string, any>, gp: ViewerClinic, consultant: { id: string; name: string }): Promise<boolean> {
  if (!consultantsEnabled()) return false
  const phone = await phoneOf(consultant.id)
  if (!phone) return false
  const who = [drName(gp.name), gp.clinic_name, gp.area_name].filter(Boolean).join(', ')
  const res = await sendWhatsAppTemplate(phone, 'consultant_request_new', [
    firstNameOf(consultant.name), who, whenLine(req as any, gp), String(req.procedures || '').slice(0, 200), waConsultantsLink(consultant.id),
  ])
  return res.success
}

// ---------- answering a request (web and WhatsApp share this) ----------

export type Action = 'accept' | 'other_day' | 'decline' | 'accept_suggested' | 'cancel' | 'rate'

export type AnswerResult = { ok: true; message: string } | { ok: false; error: string; status: number }

export async function answerRequest(requestId: string, actorId: string, action: Action, extra: { day?: string; rating?: string } = {}): Promise<AnswerResult> {
  const db = adminDb()
  const { data: r } = await db.from('consultant_requests').select('*').eq('id', requestId).maybeSingle()
  if (!r) return { ok: false, error: 'Request not found.', status: 404 }
  const req = r as Record<string, any>
  const isConsultant = req.consultant_id === actorId, isGp = req.gp_id === actorId
  if (!isConsultant && !isGp) return { ok: false, error: 'This is not your request.', status: 403 }
  const [gp, cons] = await Promise.all([loadViewerClinic(req.gp_id), loadViewerClinic(req.consultant_id)])
  if (!gp || !cons) return { ok: false, error: 'Dentist not found.', status: 404 }
  const now = new Date().toISOString()
  const set = async (patch: Record<string, unknown>) => {
    const { error } = await db.from('consultant_requests').update(patch).eq('id', requestId)
    return !error
  }
  const link = async () => {
    const { data: l } = await db.from('consultant_links').select('visits').eq('gp_id', req.gp_id).eq('consultant_id', req.consultant_id).maybeSingle()
    if (l) await db.from('consultant_links').update({ visits: ((l as any).visits || 0) + 1, last_at: now }).eq('gp_id', req.gp_id).eq('consultant_id', req.consultant_id)
    else await db.from('consultant_links').insert({ gp_id: req.gp_id, consultant_id: req.consultant_id, visits: 1 })
  }
  const when = whenLine(req as any, gp)

  if (isConsultant && (action === 'accept' || action === 'other_day' || action === 'decline')) {
    if (req.status !== 'sent' && !(req.status === 'other_day' && action !== 'other_day')) return { ok: false, error: 'This request was already answered.', status: 409 }
    if (action === 'accept') {
      if (!(await set({ status: 'accepted', replied_at: now }))) return { ok: false, error: 'Could not save. Please try again.', status: 500 }
      await link()
      const num = prettyPhone(cons.phone)
      await sendUpdate(gp, drName(cons.name), `accepted, ${when}${num ? `. Their number: ${num}` : ''}`)
      return { ok: true, message: `Accepted. ${drName(gp.name)} is told.${prettyPhone(gp.phone) ? ` Their number: ${prettyPhone(gp.phone)}.` : ''}` }
    }
    if (action === 'decline') {
      if (!(await set({ status: 'declined', replied_at: now }))) return { ok: false, error: 'Could not save. Please try again.', status: 500 }
      await sendUpdate(gp, drName(cons.name), "can't take this one. You can request another consultant")
      return { ok: true, message: `Done. ${drName(gp.name)} is told.` }
    }
    const day = String(extra.day || '').replace(/\s+/g, ' ').trim().slice(0, 80)
    if (!(await set({ status: 'other_day', replied_at: now, suggested_day: day || null }))) return { ok: false, error: 'Could not save. Please try again.', status: 500 }
    if (day) await sendUpdate(gp, drName(cons.name), `can't make ${when} and suggests ${day}. Confirm it on DentistIn`)
    return { ok: true, message: day ? `Sent. ${drName(gp.name)} will confirm ${day}.` : 'Which day and time works?' }
  }

  if (isGp && action === 'accept_suggested') {
    if (req.status !== 'other_day' || !req.suggested_day) return { ok: false, error: 'There is no new day to confirm.', status: 409 }
    if (!(await set({ status: 'accepted', visit_date: null, time_window: req.suggested_day }))) return { ok: false, error: 'Could not save. Please try again.', status: 500 }
    await link()
    const num = prettyPhone(gp.phone)
    await sendUpdate(cons, drName(gp.name), `confirmed ${req.suggested_day}${num ? `. Their number: ${num}` : ''}`)
    return { ok: true, message: 'Confirmed.' }
  }
  if (isGp && action === 'cancel') {
    if (!['sent', 'other_day', 'accepted'].includes(req.status)) return { ok: false, error: 'This request is already closed.', status: 409 }
    if (!(await set({ status: 'cancelled' }))) return { ok: false, error: 'Could not save. Please try again.', status: 500 }
    if (req.status === 'accepted' || req.wa_sent) await sendUpdate(cons, drName(gp.name), `cancelled the request for ${when}`)
    return { ok: true, message: 'Request cancelled.' }
  }
  if (isGp && action === 'rate') {
    const rating = extra.rating
    if (req.status !== 'accepted' || !['good', 'okay', 'problem'].includes(String(rating))) return { ok: false, error: 'Could not save that.', status: 400 }
    if (!(await set({ gp_rating: rating, rated_at: now }))) return { ok: false, error: 'Could not save. Please try again.', status: 500 }
    return { ok: true, message: 'Thanks. Only DentistIn sees this.' }
  }
  return { ok: false, error: 'Not allowed.', status: 403 }
}

// ---------- WhatsApp replies (called from the inbound webhook) ----------

const BUTTONS: Array<[RegExp, Action]> = [
  [/^\s*accept\s*[.!]?\s*$/i, 'accept'],
  [/^\s*suggest\s+another\s+day\s*$/i, 'other_day'],
  [/^\s*can['’]?t\s+this\s+time\s*[.!]?\s*$/i, 'decline'],
]

/**
 * Handles a consultant's WhatsApp button tap, or their typed day after
 * "Suggest another day". Returns an outcome for the log, or null when the
 * message is not about a consultant request (the caller carries on).
 */
export async function handleConsultantWhatsApp(dentistIds: string[], phone: string, text: string): Promise<string | null> {
  if (!consultantsEnabled() || !dentistIds.length || !text) return null
  const db = adminDb()
  const reply = async (msg: string) => {
    const r = await sendWhatsAppText(phone, msg)
    return r.success ? 'reply sent' : 'reply FAILED'
  }
  const button = BUTTONS.find(([re]) => re.test(text))
  if (button) {
    const { data, error } = await db.from('consultant_requests').select('id, consultant_id')
      .in('consultant_id', dentistIds).eq('status', 'sent').order('created_at', { ascending: false }).limit(5)
    if (error) return null
    const open = (data || []) as Array<{ id: string; consultant_id: string }>
    if (!open.length) return `consultant button "${text}": no open request; ${await reply('There is no open request to answer. See all your requests here: ' + waConsultantsLink(dentistIds[0]))}`
    if (open.length > 1) return `consultant button: ${open.length} open; ${await reply(`You have ${open.length} requests waiting. Please answer each one here: ${waConsultantsLink(open[0].consultant_id)}`)}`
    const res = await answerRequest(open[0].id, open[0].consultant_id, button[1])
    if (!res.ok) return `consultant ${button[1]} FAILED: ${res.error}`
    const msg = button[1] === 'other_day' ? 'Which day and time works for you? Reply with one line, for example: Sat 5 Dec, 11 AM to 3 PM.' : res.message
    return `consultant ${button[1]} ${open[0].id}; ${await reply(msg)}`
  }
  // Typed day after "Suggest another day" (within 2 hours).
  const since = new Date(Date.now() - 2 * 3600000).toISOString()
  const { data: waiting, error } = await db.from('consultant_requests').select('id, consultant_id')
    .in('consultant_id', dentistIds).eq('status', 'other_day').is('suggested_day', null).gte('replied_at', since)
    .order('replied_at', { ascending: false }).limit(1)
  if (error || !waiting?.length) return null
  const w = waiting[0] as { id: string; consultant_id: string }
  // Status is other_day, so answerRequest needs it back at 'sent' to record the day.
  await db.from('consultant_requests').update({ status: 'sent' }).eq('id', w.id)
  const res = await answerRequest(w.id, w.consultant_id, 'other_day', { day: text })
  if (!res.ok) return `consultant day FAILED: ${res.error}`
  return `consultant suggested day ${w.id}; ${await reply(res.message)}`
}

export const CONSULTANTS_URL = `${NATIONAL_ORIGIN}/consultants`
