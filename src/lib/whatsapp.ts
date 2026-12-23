// WhatsApp template messages via MSG91 (account dentaura2, number 917719013232).
//
// Five Meta-approved UTILITY templates. Each takes positional values that
// MSG91 maps onto body_1..body_N:
//
//   booking_received          → patient, after an online booking
//                               {{1}} clinic, {{2}} date + time
//   new_appointment           → dentist, after an online booking
//                               {{1}} patient name, {{2}} date + time
//   appointment_confirmation  → patient, when the dentist confirms
//                               {{1}} clinic, {{2}} date, {{3}} time
//   appointment_cancellation  → patient, when the dentist cancels
//                               {{1}} clinic, {{2}} date
//   appointment_reminder      → patient only, 3 h and 30 min before
//                               {{1}} name, {{2}} with whom, {{3}} clinic, {{4}} date, {{5}} time
//   review_request            → patient, right after the visit is Done (9 AM-8 PM IST)
//                               {{1}} first name, {{2}} clinic, {{3}} link
//                               (also needs REVIEW_REQUESTS_ENABLED=true)
//   network_weekly_digest     → dentist, weekly, new cases from people they follow
//                               {{1}} first name, {{2}} summary line, {{3}} link
//                               (also needs FOLLOW_DIGEST_ENABLED=true; NOT yet
//                               approved in MSG91 as of 25 Nov 2026)
//   case_followup_reminder    → dentist, 3/6/12 months after a case was posted
//                               {{1}} first name, {{2}} months, {{3}} case title, {{4}} link
//                               (also needs CASE_FOLLOWUP_REMINDERS_ENABLED=true)
//   event_alert_live          → dentist, when a paid Featured event / course goes live
//   event_alert_reminder      → dentist, 2 days before that event
//                               both: {{1}} first name, {{2}} event name, {{3}} date,
//                               {{4}} place, {{5}} link; MARKETING category with a
//                               "Stop event alerts" quick-reply button
//                               (also need EVENT_ALERTS_ENABLED=true; created 26 Nov 2026,
//                               not yet approved by Meta)
//   consultant_request_new    → consultant, when a GP requests a visit (UTILITY, quick-reply
//                               buttons Accept / Suggest another day / Can't this time)
//                               {{1}} first name, {{2}} GP + clinic, {{3}} when, {{4}} what for, {{5}} link
//   consultant_request_update → GP or consultant, when the other side answers
//                               {{1}} first name, {{2}} other dentist, {{3}} update line, {{4}} link
//   consultant_fee_ask        → consultant, when a GP negotiates the fee (UTILITY, quick-reply
//                               Accept / Offer new price / Can't this time). 3 Dec 2026.
//                               {{1}} first name, {{2}} GP + clinic, {{3}} when, {{4}} what for,
//                               {{5}} consultant's fee, {{6}} GP's ask, {{7}} link
//   consultant_fee_offer      → GP, when the consultant offers a new price (UTILITY, quick-reply
//                               Accept new price / Negotiate / Cancel request). 3 Dec 2026.
//                               {{1}} first name, {{2}} consultant, {{3}} new price, {{4}} GP's ask,
//                               {{5}} when, {{6}} link
//   consultant_visit_reminder → GP + consultant, evening before an accepted visit
//                               {{1}} first name, {{2}} other dentist, {{3}} when + where, {{4}} what for
//   patient_birthday_wish     → patient, 9 AM IST on their birthday (MARKETING, 23 Dec 2026)
//                               {{1}} first name, {{2}} clinic
//                               (also needs BIRTHDAY_WHATSAPP_ENABLED=true; replaces the
//                               birthday SMS, which Airtel DLT rejected as promotional)
//   consultant_invite         → a dentist not on DentistIn, invited from the consultant pages (MARKETING)
//                               {{1}} first name, {{2}} inviter, {{3}} why, {{4}} link
//                               (all four also need CONSULTANTS_ENABLED=true; created 1 Dec 2026)
//
// Env:
//   WHATSAPP_ENABLED        — must be "true" or nothing is sent (master switch)
//   MSG91_WHATSAPP_AUTH_KEY — optional; falls back to MSG91_AUTH_KEY
//   MSG91_WHATSAPP_NUMBER   — optional; defaults to 917719013232
//   MSG91_WHATSAPP_NAMESPACE— optional; defaults to the dentaura2 namespace
//
// Callers treat a failed send as "fall back to SMS". The helper never throws.

import { adminViewMessagesOff } from '@/lib/adminView'
const ENDPOINT = 'https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/'
const DEFAULT_NUMBER = '917719013232'
const DEFAULT_NAMESPACE = 'a850f4ce_542d_40b1_b34d_e08383aa117f'

export type WhatsAppTemplate =
  | 'booking_received'
  | 'new_appointment'
  | 'appointment_confirmation'
  | 'appointment_confirmed_link'
  | 'appointment_cancellation'
  | 'appointment_reminder'
  | 'review_request'
  | 'network_weekly_digest'
  | 'case_followup_reminder'
  | 'event_alert_live'
  | 'event_alert_reminder'
  | 'network_activity_summary'
  | 'network_your_week'
  | 'network_first_case_nudge'
  | 'case_new_photos_needed'
  | 'consultant_request_new'
  | 'consultant_request_update'
  | 'consultant_fee_ask'
  | 'consultant_fee_offer'
  | 'consultant_visit_reminder'
  | 'consultant_invite'
  | 'colleague_opinion_request'
  | 'dentist_login_code'
  | 'dentist_message_invite'
  | 'dentist_message_nudge'
  | 'job_alert_new'
  | 'job_new_applicant'
  | 'community_weekly'
  // Admin > Messages templates (9 Dec 2026, src/lib/adminMessages.ts)
  | 'dentist_welcome'
  | 'profile_needs_attention'
  | 'profile_reg_number'
  | 'profile_verified_live'
  | 'monthly_profile_stats'
  | 'dentist_comeback'
  | 'feature_announcement'
  | 'contest_announcement'
  | 'app_download_invite'
  | 'colleague_invite_nudge'
  | 'festival_greeting'
  // Patient birthday wish (23 Dec 2026), MARKETING, src/app/api/cron/birthday-wishes
  | 'patient_birthday_wish'

/** Number of {{n}} values each template expects. */
export const TEMPLATE_VALUE_COUNT: Record<WhatsAppTemplate, number> = {
  booking_received: 2,
  new_appointment: 2,
  appointment_confirmation: 3,
  appointment_confirmed_link: 4,
  appointment_cancellation: 2,
  appointment_reminder: 5,
  review_request: 3,
  network_weekly_digest: 3,
  case_followup_reminder: 4,
  event_alert_live: 5,
  event_alert_reminder: 5,
  network_activity_summary: 3,
  network_your_week: 3,
  network_first_case_nudge: 2,
  case_new_photos_needed: 4,
  consultant_request_new: 5,
  consultant_request_update: 4,
  consultant_fee_ask: 7,
  consultant_fee_offer: 6,
  consultant_visit_reminder: 4,
  consultant_invite: 4,
  colleague_opinion_request: 4,
  dentist_login_code: 1,
  dentist_message_invite: 3,
  dentist_message_nudge: 3,
  job_alert_new: 3,
  job_new_applicant: 3,
  community_weekly: 3,
  dentist_welcome: 3,
  profile_needs_attention: 4,
  profile_reg_number: 2,
  profile_verified_live: 2,
  monthly_profile_stats: 4,
  dentist_comeback: 3,
  feature_announcement: 4,
  contest_announcement: 5,
  app_download_invite: 2,
  colleague_invite_nudge: 2,
  festival_greeting: 2,
  patient_birthday_wish: 2,
}

export type WhatsAppResult =
  | { success: true; response: string }
  | { success: false; error: string; status?: number }

export function whatsAppEnabled(): boolean {
  return process.env.WHATSAPP_ENABLED === 'true'
}

/** 10-digit Indian mobile → "91XXXXXXXXXX". Returns null if it can't be. */
export function toWhatsAppNumber(phone: string | null | undefined): string | null {
  if (!phone) return null
  let d = String(phone).replace(/\D/g, '')
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1)
  if (d.length === 10) d = `91${d}`
  if (d.length !== 12 || !d.startsWith('91') || !/^[6-9]/.test(d.slice(2))) return null
  return d
}

/** "2026-11-05" → "5 Nov 2026" */
export function formatApptDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  if (!y || !m || !d) return isoDate
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  })
}

/** "14:30" → "2:30 PM". Leaves anything else (e.g. "2:30 PM") unchanged. */
export function formatApptTime(slot: string | null | undefined): string {
  if (!slot) return ''
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(slot.trim())
  if (!m) return slot
  const h = Number(m[1])
  const hour12 = ((h + 11) % 12) + 1
  return `${hour12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`
}

/** WhatsApp rejects empty / newline-containing template values. */
function cleanValue(v: string): string {
  const s = String(v ?? '').replace(/[\r\n\t]+/g, ' ').replace(/ {4,}/g, '   ').trim()
  return s || '-'
}

/**
 * Send one approved template to one phone number. Does nothing (returns a
 * failure) when WHATSAPP_ENABLED isn't "true", so callers fall back to SMS.
 * Pass { force: true } only from the admin test page.
 */
export async function sendWhatsAppTemplate(
  phone: string | null | undefined,
  template: WhatsAppTemplate,
  values: string[],
  opts: { force?: boolean; copyCode?: string } = {},
): Promise<WhatsAppResult> {
  if (!opts.force && !whatsAppEnabled()) {
    return { success: false, error: 'WHATSAPP_ENABLED is not "true"' }
  }
  if (await adminViewMessagesOff()) {
    console.log('[WhatsApp] admin is inside a clinic panel; not sending', template)
    return { success: false, error: 'admin view: messages off' }
  }
  const authKey = process.env.MSG91_WHATSAPP_AUTH_KEY || process.env.MSG91_AUTH_KEY
  if (!authKey) {
    console.log('[WhatsApp] auth key not set; skipping', template)
    return { success: false, error: 'MSG91 auth key not configured' }
  }
  const to = toWhatsAppNumber(phone)
  if (!to) return { success: false, error: `invalid phone: ${phone ?? '(empty)'}` }

  const expected = TEMPLATE_VALUE_COUNT[template]
  const components: Record<string, { type: 'text'; value: string; subtype?: 'url' }> = {}
  for (let i = 0; i < expected; i++) {
    components[`body_${i + 1}`] = { type: 'text', value: cleanValue(values[i] ?? '') }
  }
  // Authentication templates: Meta requires the code again for the
  // "Copy code" button (MSG91 sends it as a url-subtype button value).
  if (opts.copyCode) components.button_1 = { subtype: 'url', type: 'text', value: opts.copyCode }

  const body = {
    integrated_number: process.env.MSG91_WHATSAPP_NUMBER || DEFAULT_NUMBER,
    content_type: 'template',
    payload: {
      messaging_product: 'whatsapp',
      type: 'template',
      template: {
        name: template,
        language: { code: 'en', policy: 'deterministic' },
        namespace: process.env.MSG91_WHATSAPP_NAMESPACE || DEFAULT_NAMESPACE,
        to_and_components: [{ to: [to], components }],
      },
    },
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10000)
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', authkey: authKey },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    clearTimeout(timeout)
    const text = await res.text().catch(() => '')
    // MSG91 can answer 200 with {"status":"fail"} — treat that as a failure.
    let apiFailed = false
    try {
      const j = JSON.parse(text)
      apiFailed = j?.status === 'fail' || j?.hasError === true
    } catch { /* non-JSON body */ }
    if (!res.ok || apiFailed) {
      console.error('[WhatsApp] send failed', { template, to, status: res.status, body: text })
      return { success: false, error: text || `HTTP ${res.status}`, status: res.status }
    }
    console.log('[WhatsApp] sent', { template, to, body: text })
    return { success: true, response: text }
  } catch (err: any) {
    clearTimeout(timeout)
    console.error('[WhatsApp] request error', { template, to, message: err?.message })
    return { success: false, error: err?.message || 'Unknown error' }
  }
}

// ── One helper per app event, so the value order lives in one place ──

export function sendBookingReceivedWhatsApp(p: { patientPhone: string; clinicName: string; apptDate: string; timeSlot: string }) {
  return sendWhatsAppTemplate(p.patientPhone, 'booking_received', [
    p.clinicName, `${formatApptDate(p.apptDate)}, ${formatApptTime(p.timeSlot)}`,
  ])
}

export function sendNewAppointmentWhatsApp(p: { dentistPhone: string; patientName: string; apptDate: string; timeSlot: string }) {
  return sendWhatsAppTemplate(p.dentistPhone, 'new_appointment', [
    p.patientName, `${formatApptDate(p.apptDate)}, ${formatApptTime(p.timeSlot)}`,
  ])
}

/**
 * Appointment confirmed. With profileUrl and PROFILE_LINK_WHATSAPP_ENABLED,
 * sends appointment_confirmed_link ({{1}} clinic, {{2}} date, {{3}} time,
 * {{4}} profile and reviews link) and falls back to the old 3-value template
 * if that send fails (e.g. Meta hasn't approved it yet).
 */
export async function sendConfirmationWhatsApp(p: { patientPhone: string; clinicName: string; apptDate: string; timeSlot: string; profileUrl?: string | null }) {
  const date = formatApptDate(p.apptDate)
  const time = formatApptTime(p.timeSlot)
  if (p.profileUrl && process.env.PROFILE_LINK_WHATSAPP_ENABLED === 'true') {
    const r = await sendWhatsAppTemplate(p.patientPhone, 'appointment_confirmed_link', [p.clinicName, date, time, p.profileUrl])
    if (r.success) return r
    console.error('[WhatsApp] appointment_confirmed_link failed, sending old template', { error: r.error })
  }
  return sendWhatsAppTemplate(p.patientPhone, 'appointment_confirmation', [p.clinicName, date, time])
}

export function sendCancellationWhatsApp(p: { patientPhone: string; clinicName: string; apptDate: string }) {
  return sendWhatsAppTemplate(p.patientPhone, 'appointment_cancellation', [
    p.clinicName, formatApptDate(p.apptDate),
  ])
}

/** "Manish Dighade" → "Dr. Manish Dighade"; leaves names already starting with Dr alone. */
export function withDrPrefix(name: string | null | undefined): string {
  const n = (name || '').trim()
  if (!n) return 'your dentist'
  return /^dr\.?\s/i.test(n) ? n : `Dr. ${n}`
}

/**
 * appointment_reminder text:
 *   "Hi {{1}}, your appointment with {{2}} at {{3}} is scheduled for {{4}} at {{5}}. ..."
 * {{1}} greeting name, {{2}} who the appointment is with, {{3}} clinic,
 * {{4}} date, {{5}} time.
 * To the patient: Hi <patient>, ... with Dr. <dentist> ...
 * To the dentist: Hi Dr. <dentist>, ... with <patient> ...
 */
export function sendReminderWhatsApp(p: { phone: string; greetName: string; withName: string; clinicName: string; apptDate: string; timeSlot: string }) {
  return sendWhatsAppTemplate(p.phone, 'appointment_reminder', [
    p.greetName, p.withName, p.clinicName, formatApptDate(p.apptDate), formatApptTime(p.timeSlot),
  ])
}

/** patient_birthday_wish: {{1}} patient first name, {{2}} clinic. */
export function sendBirthdayWishWhatsApp(p: { patientPhone: string; firstName: string; clinicName: string }) {
  return sendWhatsAppTemplate(p.patientPhone, 'patient_birthday_wish', [p.firstName, p.clinicName])
}

/** review_request: {{1}} patient first name, {{2}} clinic, {{3}} review link. */
export function sendReviewRequestWhatsApp(p: { patientPhone: string; firstName: string; clinicName: string; link: string }) {
  return sendWhatsAppTemplate(p.patientPhone, 'review_request', [p.firstName, p.clinicName, p.link])
}

/** network_weekly_digest: {{1}} dentist first name, {{2}} summary line, {{3}} link. */
export function sendFollowDigestWhatsApp(p: { dentistPhone: string; firstName: string; summary: string; link: string }) {
  return sendWhatsAppTemplate(p.dentistPhone, 'network_weekly_digest', [p.firstName, p.summary, p.link])
}

/** network_activity_summary: {{1}} first name, {{2}} summary, {{3}} link (DentistIn India alerts). */
export function sendActivitySummaryWhatsApp(p: { dentistPhone: string; firstName: string; summary: string; link: string }) {
  return sendWhatsAppTemplate(p.dentistPhone, 'network_activity_summary', [p.firstName, p.summary, p.link])
}

/** network_your_week: {{1}} first name, {{2}} week summary, {{3}} link (Monday "Your week" recap). */
export function sendWeekRecapWhatsApp(p: { dentistPhone: string; firstName: string; summary: string; link: string }) {
  return sendWhatsAppTemplate(p.dentistPhone, 'network_your_week', [p.firstName, p.summary, p.link])
}

/** network_first_case_nudge: {{1}} first name, {{2}} link (day 1 / day 5 after claiming, no case yet). */
export function sendFirstCaseNudgeWhatsApp(p: { dentistPhone: string; firstName: string; link: string }) {
  return sendWhatsAppTemplate(p.dentistPhone, 'network_first_case_nudge', [p.firstName, p.link])
}

/**
 * colleague_opinion_request (1 Dec 2026): {{1}} colleague's first name,
 * {{2}} who asks ("Dr. Asha Rao from Pune"), {{3}} case title or question,
 * {{4}} private reply link (/opinion/<token>).
 */
export function sendOpinionRequestWhatsApp(p: { phone: string; firstName: string; asker: string; topic: string; link: string }) {
  return sendWhatsAppTemplate(p.phone, 'colleague_opinion_request', [p.firstName, p.asker, p.topic, p.link])
}

/**
 * dentist_login_code (2 Dec 2026): Meta "Authentication" template with a
 * Copy code button. {{1}} = the 6-digit code. Sent even when WHATSAPP_ENABLED
 * is off, because WhatsApp login has its own switch.
 */
export function sendLoginCodeWhatsApp(p: { phone: string; code: string }) {
  return sendWhatsAppTemplate(p.phone, 'dentist_login_code', [p.code], { force: true, copyCode: p.code })
}

/** case_followup_reminder: {{1}} first name, {{2}} months, {{3}} case title, {{4}} link. */
export function sendCaseFollowupReminderWhatsApp(p: { dentistPhone: string; firstName: string; months: number; caseTitle: string; link: string }) {
  return sendWhatsAppTemplate(p.dentistPhone, 'case_followup_reminder', [p.firstName, String(p.months), p.caseTitle, p.link])
}

/** event_alert_live / event_alert_reminder: {{1}} first name, {{2}} event, {{3}} date, {{4}} place, {{5}} link. */
export function sendEventAlertWhatsApp(p: { dentistPhone: string; kind: 'live' | 'reminder'; firstName: string; title: string; when: string; where: string; link: string }) {
  return sendWhatsAppTemplate(p.dentistPhone, p.kind === 'live' ? 'event_alert_live' : 'event_alert_reminder', [p.firstName, p.title, p.when, p.where, p.link])
}

/**
 * Free-text WhatsApp reply inside the 24-hour window after the person wrote
 * to us (no template needed). Used to answer dentists who post a case by
 * WhatsApp. Best-effort, never throws; respects WHATSAPP_ENABLED.
 */
export async function sendWhatsAppText(phone: string | null | undefined, text: string): Promise<WhatsAppResult> {
  if (!whatsAppEnabled()) return { success: false, error: 'WHATSAPP_ENABLED is not "true"' }
  if (await adminViewMessagesOff()) return { success: false, error: 'admin view: messages off' }
  const authKey = process.env.MSG91_WHATSAPP_AUTH_KEY || process.env.MSG91_AUTH_KEY
  if (!authKey) return { success: false, error: 'MSG91 auth key not configured' }
  const to = toWhatsAppNumber(phone)
  if (!to) return { success: false, error: `invalid phone: ${phone ?? '(empty)'}` }
  try {
    const res = await fetch('https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', authkey: authKey },
      body: JSON.stringify({
        integrated_number: process.env.MSG91_WHATSAPP_NUMBER || DEFAULT_NUMBER,
        recipient_number: to,
        content_type: 'text',
        text: text.slice(0, 1000),
      }),
    })
    const body = await res.text().catch(() => '')
    if (!res.ok || /"status"\s*:\s*"fail"/.test(body)) {
      console.error('[WhatsApp] text reply failed', { to, status: res.status, body })
      return { success: false, error: body || `HTTP ${res.status}`, status: res.status }
    }
    return { success: true, response: body }
  } catch (err: any) {
    return { success: false, error: err?.message || 'Unknown error' }
  }
}

/** case_new_photos_needed: {{1}} first name, {{2}} case title, {{3}} reason, {{4}} link (admin "Send back for new photos"). */
export function sendCaseNewPhotosWhatsApp(p: { dentistPhone: string; firstName: string; caseTitle: string; reason: string; link: string }) {
  return sendWhatsAppTemplate(p.dentistPhone, 'case_new_photos_needed', [p.firstName, p.caseTitle, p.reason, p.link])
}
