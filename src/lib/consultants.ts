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
//
// Fees and negotiation (3 Dec 2026, mockup approved by Ashish): a fee per
// treatment, fixed ₹ or % of the patient fee, and an optional visit charge
// (supabase/migrations/20261203150000_consultant_fees.sql). A GP accepts the
// fee or negotiates; the consultant accepts or offers a new price; the GP
// accepts it or negotiates again, up to MAX_ROUNDS. The visit is confirmed
// only once both agree. Fees go only to signed-in dentists, never patients,
// and never change the order of the list. Two more templates:
// consultant_fee_ask (to the consultant) and consultant_fee_offer (to the GP).

import { NATIONAL_ORIGIN } from '@/config/cities'
import { adminDb, isMissingColumnError } from '@/lib/national'
import { cleanName, drName } from '@/lib/dentistName'
import { haversineKm } from '@/lib/distance'
import { sendWhatsAppTemplate, sendWhatsAppText } from '@/lib/whatsapp'
import { waConsultantsLink } from '@/lib/waLoginLink'
import { CONSULTANT_SPECIALTIES, specialtyLabel, WEEKDAYS, fmtTime, fmtWindow, fmtDate } from '@/lib/consultantSpecialties'
import { MAX_ROUNDS, cleanAmount, cleanRupees, hasAsk, inr, linesTotal, type Fee, type FeeLine } from '@/lib/consultantFees'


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
  fees: Fee[]
  visitCharge: number | null
  openToNegotiation: boolean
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
  const [dentists, days, links, cases, fees] = await Promise.all([
    db.from('dentists').select('id, slug, name, profile_photo, qualifications, clinic_name, lat, lng, is_active, is_verified, areas(name)').in('id', ids),
    db.from('consultant_visit_days').select('*').in('consultant_id', ids).order('weekday'),
    db.from('consultant_links').select('consultant_id').in('consultant_id', ids).limit(10000),
    db.from('cases').select('dentist_id').in('dentist_id', ids).eq('status', 'approved').limit(10000),
    db.from('consultant_fees').select('consultant_id, name, fee_type, amount, unit, sort').in('consultant_id', ids).order('sort').limit(5000),
  ])
  // Before the fees SQL runs the table is missing: everyone shows "Fees: ask".
  const feesOf = new Map<string, Fee[]>()
  for (const f of (fees.error ? [] : fees.data || []) as Array<Record<string, any>>) {
    const list = feesOf.get(f.consultant_id) || []
    list.push({ name: f.name, type: f.fee_type === 'percent' ? 'percent' : 'fixed', amount: f.amount ?? null, unit: f.unit || 'per tooth' })
    feesOf.set(f.consultant_id, list)
  }
  const gpCount = new Map<string, number>()
  for (const l of (links.data || []) as Array<{ consultant_id: string }>) gpCount.set(l.consultant_id, (gpCount.get(l.consultant_id) || 0) + 1)
  const caseCount = new Map<string, number>()
  for (const c of (cases.data || []) as Array<{ dentist_id: string }>) caseCount.set(c.dentist_id, (caseCount.get(c.dentist_id) || 0) + 1)
  const byId = new Map(((dentists.data || []) as Array<Record<string, any>>).map(d => [d.id, d]))
  const out: ConsultantCard[] = []
  for (const p of profiles) {
    const d = byId.get(p.dentist_id)
    if (!d || d.is_active === false || !d.is_verified || p.active === false) continue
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
      fees: feesOf.get(d.id) || [], visitCharge: typeof p.visit_charge === 'number' && p.visit_charge > 0 ? p.visit_charge : null,
      openToNegotiation: p.open_to_negotiation !== false,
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
  return { ready: true, card: cards[0] || null, paused: !!(p as any).paused || (p as any).active === false }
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

// ---------- fees on a request ----------

/** The lines stored on a request (jsonb), cleaned. */
export function readLines(raw: unknown): FeeLine[] {
  return (Array.isArray(raw) ? raw : []).map((l: any) => ({
    name: String(l?.name || ''), type: l?.type === 'percent' ? 'percent' : 'fixed', unit: String(l?.unit || ''),
    amount: typeof l?.amount === 'number' ? l.amount : null, qty: Math.max(0, Math.min(20, Number(l?.qty) || 0)),
    patient_fee: typeof l?.patient_fee === 'number' ? l.patient_fee : null, ask: typeof l?.ask === 'number' ? l.ask : null,
  } as FeeLine)).filter(l => l.name && l.qty > 0)
}

export const listedTotalOf = (lines: FeeLine[], visit: number | null) => linesTotal(lines, l => l.amount, visit)
export const askTotalOf = (lines: FeeLine[], visitAsk: number | null) => linesTotal(lines, l => l.ask ?? l.amount, visitAsk)

/** "₹11,500" or "₹9,000 + ask". */
export function money(total: number, lines: FeeLine[]): string {
  return `${inr(total)}${hasAsk(lines) ? ' + ask' : ''}`
}

/**
 * The GP's picks checked against the consultant's current fee list: only
 * names on that list, quantities 1–20, a patient fee for % lines, and an
 * optional ask per line. Fees come from the list, never from the browser.
 */
export function buildLines(fees: Fee[], raw: unknown, negotiate: boolean): FeeLine[] {
  const out: FeeLine[] = []
  for (const r of (Array.isArray(raw) ? raw : []).slice(0, 20) as Array<Record<string, unknown>>) {
    const fee = fees.find(f => f.name === String(r?.name || ''))
    const qty = Math.max(0, Math.min(20, Math.round(Number(r?.qty) || 0)))
    if (!fee || !qty || out.some(o => o.name === fee.name)) continue
    const patient_fee = fee.type === 'percent' ? cleanRupees(r?.patient_fee) : null
    const ask = negotiate && fee.amount != null ? cleanAmount(fee.type, r?.ask) : null
    out.push({ ...fee, qty, patient_fee, ask: ask ?? (negotiate ? fee.amount : null) })
  }
  return out
}

/** Short line for WhatsApp: "2 × RCT, molar, 1 × Retreatment". */
export function linesText(lines: FeeLine[]): string {
  return lines.map(l => `${l.qty} × ${l.name}`).join(', ').slice(0, 200)
}

export async function sendFeeAskWhatsApp(req: Record<string, any>, gp: ViewerClinic, consultant: { id: string; name: string }, lines: FeeLine[], listed: number, ask: number): Promise<boolean> {
  if (!consultantsEnabled()) return false
  const phone = await phoneOf(consultant.id)
  if (!phone) return false
  const who = [drName(gp.name), gp.clinic_name, gp.area_name].filter(Boolean).join(', ')
  const res = await sendWhatsAppTemplate(phone, 'consultant_fee_ask', [
    firstNameOf(consultant.name), who, whenLine(req as any, gp), (linesText(lines) || String(req.procedures || '')).slice(0, 200),
    money(listed, lines), money(ask, lines), waConsultantsLink(consultant.id),
  ])
  return res.success
}

async function sendFeeOfferWhatsApp(req: Record<string, any>, gp: ViewerClinic, cons: ViewerClinic, offer: number, asked: number, lines: FeeLine[]): Promise<void> {
  if (!consultantsEnabled()) return
  const phone = await phoneOf(gp.id)
  if (!phone) return
  await sendWhatsAppTemplate(phone, 'consultant_fee_offer', [
    firstNameOf(gp.name), drName(cons.name), money(offer, lines), money(asked, lines), whenLine(req as any, gp), waConsultantsLink(gp.id),
  ])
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

export type Action = 'accept' | 'other_day' | 'decline' | 'accept_suggested' | 'cancel' | 'rate' | 'counter' | 'accept_price' | 'negotiate'

/** A new price or a new ask: one amount per line name, and the visit charge. */
export interface PriceInput { lines?: Array<{ name?: unknown; amount?: unknown }>; visit?: unknown; note?: unknown }

export type AnswerResult = { ok: true; message: string } | { ok: false; error: string; status: number }

export async function answerRequest(requestId: string, actorId: string, action: Action, extra: { day?: string; rating?: string; price?: PriceInput } = {}): Promise<AnswerResult> {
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
  const lines = readLines(req.fee_lines)
  const feeStatus = (req.fee_status as string | null) || null
  const visitNow = typeof req.visit_charge === 'number' ? req.visit_charge : null
  const visitAsk = typeof req.visit_ask === 'number' ? req.visit_ask : visitNow
  const listedNow = listedTotalOf(lines, visitNow)
  const askNow = askTotalOf(lines, visitAsk)
  const offerRow = async (by: 'gp' | 'consultant', ls: FeeLine[], visit: number | null, total: number, note: string | null) => {
    await db.from('consultant_fee_offers').insert({
      request_id: requestId, by_role: by, visit_charge: visit, total, note,
      lines: ls.map(l => ({ name: l.name, type: l.type, qty: l.qty, patient_fee: l.patient_fee, amount: by === 'gp' ? (l.ask ?? l.amount) : l.amount })),
    })
  }
  /** New amounts per line from the form, falling back to `keep`. */
  const priced = (keep: (l: FeeLine) => number | null) => {
    const given = new Map((extra.price?.lines || []).map(x => [String(x?.name || ''), x?.amount]))
    return lines.map(l => ({ l, v: given.has(l.name) ? cleanAmount(l.type, given.get(l.name)) : keep(l) }))
  }
  const priceNote = String(extra.price?.note || '').replace(/\s+/g, ' ').trim().slice(0, 200) || null

  // Consultant: a new price for what the GP asked.
  if (isConsultant && action === 'counter') {
    if (req.status !== 'sent' || feeStatus !== 'gp_asked') return { ok: false, error: 'There is no fee to answer on this request.', status: 409 }
    const next = priced(l => l.amount).map(({ l, v }) => ({ ...l, amount: v ?? l.amount }))
    const visit = visitNow == null && extra.price?.visit == null ? null : cleanRupees(extra.price?.visit ?? visitNow, 50000)
    const total = listedTotalOf(next, visit)
    if (!(await set({ fee_lines: next, visit_charge: visit, fee_status: 'consultant_offered', replied_at: now }))) return { ok: false, error: 'Could not save. Please try again.', status: 500 }
    await offerRow('consultant', next, visit, total, priceNote)
    await sendFeeOfferWhatsApp(req, gp, cons, total, askNow, next)
    return { ok: true, message: `New price sent: ${money(total, next)}. ${drName(gp.name)} can accept it or negotiate.` }
  }

  // GP: accept the consultant's new price (this also confirms the visit).
  if (isGp && action === 'accept_price') {
    if (req.status !== 'sent' || feeStatus !== 'consultant_offered') return { ok: false, error: 'There is no new price to accept.', status: 409 }
    if (!(await set({ status: 'accepted', fee_status: 'agreed', agreed_total: listedNow }))) return { ok: false, error: 'Could not save. Please try again.', status: 500 }
    await link()
    const num = prettyPhone(gp.phone)
    await sendUpdate(cons, drName(gp.name), `accepted your price of ${money(listedNow, lines)}. Visit confirmed: ${when}${num ? `. Their number: ${num}` : ''}`)
    return { ok: true, message: `Fee agreed: ${money(listedNow, lines)}. Visit confirmed.${prettyPhone(cons.phone) ? ` Their number: ${prettyPhone(cons.phone)}.` : ''}` }
  }

  // GP: negotiate again with a new ask.
  if (isGp && action === 'negotiate') {
    if (req.status !== 'sent' || feeStatus !== 'consultant_offered') return { ok: false, error: 'You can negotiate after the consultant offers a price.', status: 409 }
    if ((req.fee_round || 0) >= MAX_ROUNDS) return { ok: false, error: `That's ${MAX_ROUNDS} rounds. Accept the price, or call them to settle it.`, status: 409 }
    const next = priced(l => l.ask ?? l.amount).map(({ l, v }) => ({ ...l, ask: v ?? l.amount }))
    const vAsk = visitNow == null ? null : cleanRupees(extra.price?.visit ?? visitAsk, 50000)
    const total = askTotalOf(next, vAsk)
    if (!(await set({ fee_lines: next, visit_ask: vAsk, fee_status: 'gp_asked', fee_round: (req.fee_round || 0) + 1 }))) return { ok: false, error: 'Could not save. Please try again.', status: 500 }
    await offerRow('gp', next, vAsk, total, priceNote)
    await sendFeeAskWhatsApp(req, gp, { id: cons.id, name: cons.name }, next, listedNow, total)
    return { ok: true, message: `Sent. ${drName(cons.name)} can accept ${money(total, next)} or offer a new price.` }
  }

  if (isConsultant && (action === 'accept' || action === 'other_day' || action === 'decline')) {
    if (req.status !== 'sent' && !(req.status === 'other_day' && action !== 'other_day')) return { ok: false, error: 'This request was already answered.', status: 409 }
    if (action === 'accept' && feeStatus === 'consultant_offered') return { ok: false, error: `You offered a new price. Waiting for ${drName(gp.name)} to accept or negotiate.`, status: 409 }
    if (action === 'accept') {
      // Accepting a request also accepts the fee on it: what the GP asked, or the listed fee.
      const agreed = feeStatus === 'gp_asked' ? askNow : listedNow
      const patch: Record<string, unknown> = { status: 'accepted', replied_at: now }
      if (feeStatus) Object.assign(patch, { fee_status: 'agreed', agreed_total: agreed })
      if (feeStatus === 'gp_asked') Object.assign(patch, { fee_lines: lines.map(l => ({ ...l, amount: l.ask ?? l.amount })), visit_charge: visitAsk })
      if (!(await set(patch))) return { ok: false, error: 'Could not save. Please try again.', status: 500 }
      await link()
      const num = prettyPhone(cons.phone)
      const fee = feeStatus ? ` at ${money(agreed, lines)}` : ''
      await sendUpdate(gp, drName(cons.name), `accepted${fee}, ${when}${num ? `. Their number: ${num}` : ''}`)
      return { ok: true, message: `Accepted${fee}. ${drName(gp.name)} is told.${prettyPhone(gp.phone) ? ` Their number: ${prettyPhone(gp.phone)}.` : ''}` }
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
    if (feeStatus === 'consultant_offered' || feeStatus === 'gp_asked') {
      if (!(await set({ status: 'cancelled' }))) return { ok: false, error: 'Could not save. Please try again.', status: 500 }
      await sendUpdate(cons, drName(gp.name), `did not agree on the fee and cancelled the request for ${when}`)
      return { ok: true, message: 'Request cancelled.' }
    }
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
// Fee buttons. "Offer new price" and "Negotiate" need numbers, so they open the requests page.
const OFFER_NEW_PRICE = /^\s*offer\s+(a\s+)?new\s+price\s*$/i
const GP_BUTTONS: Array<[RegExp, Action | 'link']> = [
  [/^\s*accept\s+new\s+price\s*$/i, 'accept_price'],
  [/^\s*negotiate(\s+again)?\s*$/i, 'link'],
  [/^\s*cancel\s+request\s*$/i, 'cancel'],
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
  if (OFFER_NEW_PRICE.test(text)) {
    return `consultant offer-new-price link; ${await reply('Set your new price here (fixed ₹ or %, per treatment): ' + waConsultantsLink(dentistIds[0]))}`
  }
  const gpButton = GP_BUTTONS.find(([re]) => re.test(text))
  if (gpButton) {
    const { data, error } = await db.from('consultant_requests').select('id, gp_id')
      .in('gp_id', dentistIds).eq('status', 'sent').eq('fee_status', 'consultant_offered').order('created_at', { ascending: false }).limit(5)
    if (error) return null
    const open = (data || []) as Array<{ id: string; gp_id: string }>
    if (gpButton[1] === 'link' || open.length !== 1) {
      const why = gpButton[1] === 'link' ? 'Type the fee you would like here' : open.length ? `You have ${open.length} prices waiting. Please answer each one here` : 'There is no new price waiting. See your requests here'
      return `gp fee button "${text}": ${open.length} open; ${await reply(`${why}: ${waConsultantsLink(dentistIds[0])}`)}`
    }
    const res = await answerRequest(open[0].id, open[0].gp_id, gpButton[1])
    if (!res.ok) return `gp ${gpButton[1]} FAILED: ${res.error}`
    return `gp ${gpButton[1]} ${open[0].id}; ${await reply(res.message)}`
  }
  const button = BUTTONS.find(([re]) => re.test(text))
  if (button) {
    // Requests waiting on the GP (consultant already offered a price) are not answered here.
    let q = await db.from('consultant_requests').select('id, consultant_id')
      .in('consultant_id', dentistIds).eq('status', 'sent').or('fee_status.is.null,fee_status.neq.consultant_offered')
      .order('created_at', { ascending: false }).limit(5)
    if (q.error && isMissingColumnError(q.error)) {
      q = await db.from('consultant_requests').select('id, consultant_id')
        .in('consultant_id', dentistIds).eq('status', 'sent').order('created_at', { ascending: false }).limit(5)
    }
    const { data, error } = q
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
