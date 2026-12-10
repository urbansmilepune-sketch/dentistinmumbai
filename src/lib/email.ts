import { Resend } from 'resend'
import { CITY_CONFIGS, DEFAULT_CITY, NATIONAL_HOST, type CitySlug } from '@/config/cities'

import { adminViewMessagesOff } from '@/lib/adminView'

const realResend = new Resend(process.env.RESEND_API_KEY)
// While the owner admin is inside a dentist's clinic panel (src/lib/adminView.ts)
// no email goes out from that window's actions.
const resend = {
  emails: {
    send: async (...args: Parameters<typeof realResend.emails.send>) => {
      if (await adminViewMessagesOff()) {
        console.log('[email] admin is inside a clinic panel; not sending')
        return { data: null, error: { name: 'application_error', message: 'admin view: messages off' } } as unknown as Awaited<ReturnType<typeof realResend.emails.send>>
      }
      return realResend.emails.send(...args)
    },
  },
}

const ADMIN_EMAIL = 'dentistinmumbaiapp@gmail.com'

/**
 * From-address for the national professional-network surface
 * (dentistinindia.in). Lives outside VERIFIED_RESEND_DOMAINS because
 * 'india' is not a CitySlug — see src/config/cities.ts. Same DKIM
 * prerequisite applies: the apex must be DKIM-verified in Resend
 * before sending from this address, or Resend will 403.
 */
export const NATIONAL_FROM_EMAIL = `hello@${NATIONAL_HOST}`

// TODO(future): Resend bounce/complaint webhook is NOT yet implemented.
//
// What's missing:
//   - A webhook receiver (e.g. /api/webhooks/resend) that verifies the
//     `Svix-Signature` header against RESEND_WEBHOOK_SECRET.
//   - A `patients.emails_status` (or sibling) column flipping to 'bounced' /
//     'complained' / 'unsubscribed' on the relevant Resend events, so the
//     booking ack / dentist new-request / recall flows can skip dead
//     addresses instead of burning quota on them.
//   - Admin surface listing recent bounces so the dentist can clean up
//     typos in patient records.
//
// Until this lands, repeated sends to a bouncing address quietly succeed
// from the app's point of view (Resend swallows the bounce) and the
// dentist sees no signal. Low priority because patient_email is optional
// at booking time, but worth wiring up before we lean on email more.

/**
 * Domains that have been DKIM-verified in Resend and can therefore be used
 * as a from-address without bounces. Anything outside this set is rewritten
 * to the mumbai address by getCityEmail below — better to send a slightly
 * off-brand from-address than to have the message rejected.
 *
 * To enable a new city's branded sender:
 *   1. Add the apex domain in Resend (Settings → Domains → Add Domain).
 *   2. Wait for DKIM/SPF green checkmarks.
 *   3. Append the slug here.
 */
const VERIFIED_RESEND_DOMAINS: ReadonlySet<CitySlug> = new Set<CitySlug>([
  'mumbai',
  'pune',
  'nagpur',
  'kolhapur',
  'surat',
  'sambhajinagar',
  // Nashik DKIM still pending in Resend at the time this was added — sends
  // from hello@dentistinnashik.com will 403 until verification completes.
  // The Sentry capture in lib/approval.ts surfaces the failure if it happens.
  'nashik',
  // NOT YET VERIFIED — the three Karnataka cities (bangalore, mysore,
  // mangalore) went live in CITY_CONFIGS without their apex domains being
  // added to Resend. dentistinbangalore.in, dentistinmysore.com and
  // dentistinmangalore.com each need DKIM/SPF verification (Resend →
  // Settings → Domains → Add Domain) before they can be appended here.
  // Until then getCityEmail rewrites their sends to the mumbai
  // from-address, so mail still delivers — just un-branded for those cities.
])

/**
 * The per-city from-address used in Resend `from:` headers. Format is
 * always `hello@<city-domain>`, which lines up with the CityConfig.domain
 * values in src/config/cities.ts (both `.in` and `.com` TLDs supported).
 * Unknown slugs and unverified domains both fall back to the mumbai
 * sender so the send still goes through.
 *
 * Pass `{ national: true }` for surfaces that live on dentistinindia.in
 * rather than a city domain — bypasses city resolution and returns
 * NATIONAL_FROM_EMAIL directly. Used by /api/india/register.
 */
export function getCityEmail(citySlug?: string | null, opts?: { national?: boolean }): string {
  if (opts?.national) return NATIONAL_FROM_EMAIL
  const slug = (citySlug && Object.prototype.hasOwnProperty.call(CITY_CONFIGS, citySlug)
    ? citySlug
    : DEFAULT_CITY) as CitySlug
  if (VERIFIED_RESEND_DOMAINS.has(slug)) return `hello@${CITY_CONFIGS[slug].domain}`
  return `hello@${CITY_CONFIGS[DEFAULT_CITY].domain}`
}

/**
 * The value to put in a Resend `from:` header — the city-branded address from
 * getCityEmail wrapped in the "DentistIn" display name, e.g.
 * `DentistIn <hello@dentistinpune.in>`. Without the display name, inboxes
 * render the sender as the local-part ("hello"); with it they show "DentistIn".
 *
 * This wraps getCityEmail rather than rebuilding the address so the DKIM
 * verification fallback and the `.in`/`.com` TLD handling stay in exactly one
 * place. Every transactional + outreach send routes its `from:` through here.
 */
export function getCityFrom(citySlug?: string | null, opts?: { national?: boolean }): string {
  return `DentistIn <${getCityEmail(citySlug, opts)}>`
}

/**
 * Resolve a CitySlug-ish input to a CityConfig with sensible fallback.
 * Email callers pass the city slug they have on the row (or omit it for
 * legacy data), and we use that to brand every template.
 */
function resolveCity(v: string | null | undefined) {
  const slug = (v && Object.prototype.hasOwnProperty.call(CITY_CONFIGS, v) ? v : DEFAULT_CITY) as CitySlug
  const cfg = CITY_CONFIGS[slug]
  return { ...cfg, origin: `https://${cfg.domain}` }
}

export async function sendRegistrationEmailToAdmin(data: {
  name: string
  clinic_name: string
  area: string
  phone: string
  email: string
  qualification: string
  ref_no: string
  city?: string
}) {
  const city = resolveCity(data.city)
  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: ADMIN_EMAIL,
    subject: `🦷 New Dentist Registration — ${data.name} | ${data.ref_no}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #1877F2; padding: 20px; border-radius: 10px 10px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 22px;">New Dentist Registration</h1>
          <p style="color: rgba(255,255,255,0.8); margin: 8px 0 0;">${city.domain}</p>
        </div>
        <div style="background: #f8faff; padding: 24px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 10px 10px;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr><td style="padding: 10px 0; border-bottom: 1px solid #e2e8f0; color: #64748b; width: 40%;">Reference</td><td style="padding: 10px 0; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #1877F2;">${data.ref_no}</td></tr>
            <tr><td style="padding: 10px 0; border-bottom: 1px solid #e2e8f0; color: #64748b;">Name</td><td style="padding: 10px 0; border-bottom: 1px solid #e2e8f0; font-weight: bold;">${data.name}</td></tr>
            <tr><td style="padding: 10px 0; border-bottom: 1px solid #e2e8f0; color: #64748b;">Clinic</td><td style="padding: 10px 0; border-bottom: 1px solid #e2e8f0;">${data.clinic_name}</td></tr>
            <tr><td style="padding: 10px 0; border-bottom: 1px solid #e2e8f0; color: #64748b;">City</td><td style="padding: 10px 0; border-bottom: 1px solid #e2e8f0;">${city.cityName}</td></tr>
            <tr><td style="padding: 10px 0; border-bottom: 1px solid #e2e8f0; color: #64748b;">Area</td><td style="padding: 10px 0; border-bottom: 1px solid #e2e8f0;">${data.area}</td></tr>
            <tr><td style="padding: 10px 0; border-bottom: 1px solid #e2e8f0; color: #64748b;">Phone</td><td style="padding: 10px 0; border-bottom: 1px solid #e2e8f0;">${data.phone}</td></tr>
            <tr><td style="padding: 10px 0; border-bottom: 1px solid #e2e8f0; color: #64748b;">Email</td><td style="padding: 10px 0; border-bottom: 1px solid #e2e8f0;">${data.email}</td></tr>
            <tr><td style="padding: 10px 0; color: #64748b;">Qualification</td><td style="padding: 10px 0;">${data.qualification}</td></tr>
          </table>
          <div style="margin-top: 24px; text-align: center;">
            <a href="${city.origin}/admin" style="background: #1877F2; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold;">Review in Admin Panel →</a>
          </div>
        </div>
      </div>
    `,
  })
}

export async function sendAutoApprovedAdminAlert(data: {
  name: string
  clinic_name: string
  area: string
  phone: string
  email: string
  ref_no: string
  slug: string
  city?: string
}) {
  const city = resolveCity(data.city)
  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: ADMIN_EMAIL,
    subject: `✅ Auto-approved: ${data.name} (${data.ref_no})`,
    text: `Auto-approved at signup: ${data.name}, ${data.clinic_name}, ${data.area}, ${data.phone}. Profile is live at ${city.origin}/dentist/${data.slug}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
        <div style="background: #DCFCE7; border: 1px solid #BBF7D0; border-radius: 10px; padding: 16px 20px; margin-bottom: 18px;">
          <p style="margin: 0; color: #166534; font-size: 14px; font-weight: 700;">✅ Auto-approved at signup — no admin action needed</p>
          <p style="margin: 6px 0 0; color: #166534; font-size: 13px;">All gating checks passed (phone, State Dental Council, name, clinic, area).</p>
        </div>
        <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
          <tr><td style="padding: 8px 0; color: #64748b; width: 40%;">Reference</td><td style="padding: 8px 0; font-weight: bold; color: #1877F2;">${data.ref_no}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b;">Name</td><td style="padding: 8px 0; font-weight: bold;">${data.name}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b;">Clinic</td><td style="padding: 8px 0;">${data.clinic_name}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b;">City · Area</td><td style="padding: 8px 0;">${city.cityName} · ${data.area}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b;">Phone</td><td style="padding: 8px 0;">${data.phone}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b;">Email</td><td style="padding: 8px 0;">${data.email}</td></tr>
        </table>
        <div style="margin-top: 20px; display: flex; gap: 10px; flex-wrap: wrap;">
          <a href="${city.origin}/dentist/${data.slug}" style="background: #1877F2; color: #fff; padding: 11px 20px; border-radius: 8px; text-decoration: none; font-weight: 700; display: inline-block; font-size: 14px;">View Live Profile →</a>
          <a href="${city.origin}/admin" style="background: #fff; color: #1877F2; border: 2px solid #1877F2; padding: 9px 18px; border-radius: 8px; text-decoration: none; font-weight: 700; display: inline-block; font-size: 14px;">Open Admin Panel</a>
        </div>
      </div>
    `,
  })
}

export async function sendStaffInviteEmail(data: {
  to_email: string
  invite_url: string
  clinic_name: string
  owner_name: string
  role: 'owner' | 'associate_dentist' | 'reception'
  city?: string
}) {
  const city = resolveCity(data.city)
  const roleLabel = data.role === 'reception'
    ? 'Reception'
    : data.role === 'associate_dentist'
      ? 'Associate Dentist'
      : 'Clinic Owner'
  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: data.to_email,
    subject: `${data.owner_name} invited you to join ${data.clinic_name} on ${city.domain}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
        <div style="background: linear-gradient(135deg, #1877F2, #1877F2); padding: 28px 20px; border-radius: 12px 12px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 22px;">You're invited 👋</h1>
          <p style="color: rgba(255,255,255,0.85); margin: 8px 0 0; font-size: 14px;">Join ${data.clinic_name} on ${city.domain}</p>
        </div>
        <div style="background: #fff; padding: 28px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 12px 12px;">
          <p style="color: #374151; font-size: 15px; line-height: 1.6;">
            <strong>${data.owner_name}</strong> has invited you to join <strong>${data.clinic_name}</strong> as <strong>${roleLabel}</strong>.
          </p>
          <p style="color: #374151; font-size: 14px; line-height: 1.6;">
            Click the button below to accept the invite and sign in. The link is single-use and expires in 30 days.
          </p>
          <div style="text-align: center; margin: 28px 0;">
            <a href="${data.invite_url}" style="background: #1877F2; color: white; padding: 14px 30px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 15px; display: inline-block;">Accept Invite →</a>
          </div>
          <p style="color: #64748b; font-size: 12px; line-height: 1.6;">
            If you weren't expecting this email, you can safely ignore it — the invite won't activate until you click the link.
          </p>
          <p style="color: #94a3b8; font-size: 12px; margin-top: 18px;">
            © ${new Date().getFullYear()} DentistIn. All rights reserved.
          </p>
        </div>
      </div>
    `,
  })
}

export async function sendNewRegistrationAdminAlert(data: {
  name: string
  clinic_name: string
  area: string
  phone: string
  city?: string
}) {
  const city = resolveCity(data.city)
  const summary = `New dentist registration: ${data.name}, ${data.clinic_name}, ${data.area}, ${data.phone}. Approve here: ${city.origin}/admin`
  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: ADMIN_EMAIL,
    subject: `🚨 New dentist registration — ${data.name}`,
    text: summary,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
        <p style="font-size: 15px; color: #0F1923; line-height: 1.6; margin: 0 0 18px;">${summary.replace('Approve here:', '<br/><br/>Approve here:')}</p>
        <a href="${city.origin}/admin" style="background: #1877F2; color: #fff; padding: 12px 22px; border-radius: 8px; text-decoration: none; font-weight: 700; display: inline-block;">Open Admin Panel →</a>
      </div>
    `,
  })
}

// ─── Admin notification alerts ───────────────────────────────────────────
// Lightweight "something needs your attention" pings to the ops inbox
// (ADMIN_EMAIL) for the four events an admin actions: new dentist
// registration, new patient booking, article awaiting review, case awaiting
// review. All four:
//   • send from the mumbai (DKIM-verified) from-address regardless of the
//     event's city — the recipient is always the same ops inbox;
//   • swallow their own errors (try/catch → log → return null) so a Resend
//     hiccup can NEVER block the action that triggered them. Call sites still
//     add .catch(console.error) as a second layer.

const ADMIN_PANEL_URL = 'https://dentistinmumbai.in/admin'

/** Shared, deliberately plain HTML shell for the admin alerts — a header, a
 *  label/value table (empty values are dropped), and one CTA button. */
function adminAlertHtml(opts: {
  heading: string
  intro?: string
  rows: Array<[string, string | null | undefined]>
  ctaLabel: string
  ctaHref: string
}): string {
  const visibleRows = opts.rows.filter(([, v]) => v != null && String(v).trim().length > 0)
  const rowsHtml = visibleRows
    .map(([label, value], i) => {
      const border = i < visibleRows.length - 1 ? 'border-bottom: 1px solid #e2e8f0; ' : ''
      return `
            <tr>
              <td style="padding: 9px 0; ${border}color: #64748b; width: 38%; font-size: 13px; vertical-align: top;">${escapeHtml(label)}</td>
              <td style="padding: 9px 0; ${border}color: #0F1923; font-weight: 600; font-size: 14px;">${escapeHtml(String(value))}</td>
            </tr>`
    })
    .join('')
  return `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 20px;">
        <div style="background: #1877F2; padding: 22px 20px; border-radius: 10px 10px 0 0;">
          <h1 style="color: #fff; margin: 0; font-size: 19px;">${escapeHtml(opts.heading)}</h1>
          <p style="color: rgba(255,255,255,0.8); margin: 6px 0 0; font-size: 12px;">dentistinmumbai.in · admin notification</p>
        </div>
        <div style="background: #f8faff; padding: 24px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 10px 10px;">
          ${opts.intro ? `<p style="margin: 0 0 16px; color: #374151; font-size: 14px; line-height: 1.6;">${escapeHtml(opts.intro)}</p>` : ''}
          <table style="width: 100%; border-collapse: collapse;">${rowsHtml}
          </table>
          <div style="margin-top: 22px; text-align: center;">
            <a href="${opts.ctaHref}" style="background: #1877F2; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 14px; display: inline-block;">${escapeHtml(opts.ctaLabel)} →</a>
          </div>
        </div>
      </div>`
}

/** New dentist registration — fires from both the city and national flows. */
export async function sendAdminNewRegistrationAlert(data: {
  dentistName: string
  clinicName: string
  city: string
  area: string
  phone: string
  email: string
  refNo: string
}) {
  try {
    return await resend.emails.send({
      from: getCityFrom('mumbai'),
      to: ADMIN_EMAIL,
      subject: `🦷 New Dentist Registration — ${data.clinicName}, ${data.city}`,
      html: adminAlertHtml({
        heading: 'New Dentist Registration',
        intro: 'A new dentist just registered on the platform.',
        rows: [
          ['Reference', data.refNo],
          ['Name', data.dentistName],
          ['Clinic', data.clinicName],
          ['City', data.city],
          ['Area', data.area],
          ['Phone', data.phone],
          ['Email', data.email],
        ],
        ctaLabel: 'Review in Admin Panel',
        ctaHref: ADMIN_PANEL_URL,
      }),
    })
  } catch (err) {
    console.error('[email] sendAdminNewRegistrationAlert failed', err)
    return null
  }
}

/** New patient appointment booking. */
export async function sendAdminAppointmentAlert(data: {
  patientName: string
  patientPhone: string
  dentistName: string
  clinicName: string
  city: string
  appointmentDate: string
  appointmentTime: string
  treatment: string
}) {
  try {
    return await resend.emails.send({
      from: getCityFrom('mumbai'),
      to: ADMIN_EMAIL,
      subject: `📅 New Appointment — ${data.patientName} → ${data.clinicName}`,
      html: adminAlertHtml({
        heading: 'New Appointment Booked',
        intro: 'A patient just booked an appointment.',
        rows: [
          ['Patient', data.patientName],
          ['Phone', data.patientPhone],
          ['Dentist', data.dentistName],
          ['Clinic', data.clinicName],
          ['City', data.city],
          ['Date', data.appointmentDate],
          ['Time', data.appointmentTime],
          ['Treatment', data.treatment],
        ],
        ctaLabel: 'Open Admin Panel',
        ctaHref: ADMIN_PANEL_URL,
      }),
    })
  } catch (err) {
    console.error('[email] sendAdminAppointmentAlert failed', err)
    return null
  }
}

/** An appointment WhatsApp (booking / confirm / cancel) failed. */
export async function sendAdminWhatsAppFailedAlert(data: {
  template: string
  recipient: string
  phone: string
  summary: string
  reason: string
  backup: string
  when: string
}) {
  try {
    return await resend.emails.send({
      from: getCityFrom('mumbai'),
      to: ADMIN_EMAIL,
      subject: `⚠️ WhatsApp failed — ${data.template} to ${data.recipient}`,
      html: adminAlertHtml({
        heading: 'WhatsApp message failed',
        intro: 'An appointment WhatsApp did not reach the person.',
        rows: [
          ['Message', data.template],
          ['To', `${data.recipient} (${data.phone})`],
          ['Appointment', data.summary || '—'],
          ['What happened', data.when],
          ['Reason', data.reason],
          ['Backup', data.backup],
        ],
        ctaLabel: 'Open Admin Panel',
        ctaHref: ADMIN_PANEL_URL,
      }),
    })
  } catch (err) {
    console.error('[email] sendAdminWhatsAppFailedAlert failed', err)
    return null
  }
}

/** Dentist submitted an article — needs admin approval (status='pending'). */
export async function sendAdminNewArticleAlert(data: {
  dentistName: string
  clinicName: string
  city: string
  articleTitle: string
  articleSlug: string
  dentistSlug: string
}) {
  try {
    return await resend.emails.send({
      from: getCityFrom('mumbai'),
      to: ADMIN_EMAIL,
      subject: `✍️ New Article Pending Review — ${data.articleTitle}`,
      html: adminAlertHtml({
        heading: 'Article Pending Review',
        intro: 'A dentist submitted an article. It stays hidden until approved.',
        rows: [
          ['Title', data.articleTitle],
          ['Dentist', data.dentistName],
          ['Clinic', data.clinicName],
          ['City', data.city],
          ['Article slug', data.articleSlug],
          ['Dentist profile', `dentistinmumbai.in/dentist/${data.dentistSlug}`],
        ],
        ctaLabel: 'Review in Admin → Articles',
        ctaHref: ADMIN_PANEL_URL,
      }),
    })
  } catch (err) {
    console.error('[email] sendAdminNewArticleAlert failed', err)
    return null
  }
}

/** Dentist submitted a clinical case — surfaced in the admin Cases tab. */
export async function sendAdminNewCaseAlert(data: {
  dentistName: string
  clinicName: string
  city: string
  caseTitle: string
  caseId: string
}) {
  try {
    return await resend.emails.send({
      from: getCityFrom('mumbai'),
      to: ADMIN_EMAIL,
      subject: `🦷 New Case Submitted — ${data.caseTitle} by ${data.dentistName}`,
      html: adminAlertHtml({
        heading: 'New Case Submitted',
        intro: 'A dentist submitted a clinical case.',
        rows: [
          ['Case', data.caseTitle],
          ['Dentist', data.dentistName],
          ['Clinic', data.clinicName],
          ['City', data.city],
          ['Case ID', data.caseId],
        ],
        ctaLabel: 'Review in Admin → Cases',
        ctaHref: ADMIN_PANEL_URL,
      }),
    })
  } catch (err) {
    console.error('[email] sendAdminNewCaseAlert failed', err)
    return null
  }
}

export async function sendRegistrationEmailToDentist(data: {
  name: string
  clinic_name: string
  area: string
  phone: string
  ref_no: string
  to_email: string
  city?: string
}) {
  const city = resolveCity(data.city)
  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: data.to_email,
    subject: `Welcome to ${city.domain} — Your Registration is Confirmed!`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #1877F2, #1877F2); padding: 32px 20px; border-radius: 10px 10px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 26px;">Welcome, ${data.name.split(' ')[0]}! 🎉</h1>
          <p style="color: rgba(255,255,255,0.85); margin: 10px 0 0; font-size: 15px;">Your registration on ${city.domain} is confirmed</p>
        </div>
        <div style="background: #fff; padding: 32px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 10px 10px;">
          <div style="background: #E8F3FF; border: 1px solid #BFDBFE; border-radius: 10px; padding: 20px; text-align: center; margin-bottom: 24px;">
            <p style="color: #64748b; margin: 0 0 4px; font-size: 13px;">Your Reference Number</p>
            <p style="color: #1877F2; font-size: 28px; font-weight: bold; margin: 0;">${data.ref_no}</p>
          </div>
          <h3 style="color: #0F1923; margin-bottom: 16px;">What happens next?</h3>
          <div style="display: flex; flex-direction: column; gap: 12px;">
            <div style="display: flex; gap: 12px; align-items: flex-start; padding: 12px; background: #f8faff; border-radius: 8px;">
              <span style="font-size: 20px;">✅</span>
              <p style="margin: 0; color: #374151; font-size: 14px;">Our team will review your registration and build your clinic profile for <strong>${data.clinic_name}</strong> in <strong>${data.area}</strong> within 24 hours.</p>
            </div>
            <div style="display: flex; gap: 12px; align-items: flex-start; padding: 12px; background: #f8faff; border-radius: 8px;">
              <span style="font-size: 20px;">📱</span>
              <p style="margin: 0; color: #374151; font-size: 14px;">We will call you on <strong>${data.phone}</strong> to collect your clinic photos and any additional details.</p>
            </div>
            <div style="display: flex; gap: 12px; align-items: flex-start; padding: 12px; background: #FEF3C7; border-radius: 8px;">
              <span style="font-size: 20px;">🏅</span>
              <p style="margin: 0; color: #374151; font-size: 14px;">As a <strong>Founding Member</strong>, you get a free listing forever plus priority placement in search results.</p>
            </div>
          </div>
          <div style="margin-top: 28px; text-align: center; padding-top: 20px; border-top: 1px solid #e2e8f0;">
            <p style="color: #64748b; font-size: 13px; margin-bottom: 16px;">Once your profile is live, you can manage it from your dashboard</p>
            <a href="${city.origin}/for-dentists/login" style="background: #EF8232; color: white; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 15px;">Access Your Dashboard →</a>
          </div>
          <div style="margin-top: 24px; text-align: center;">
            <p style="color: #94a3b8; font-size: 12px;">Questions? Email us at <a href="mailto:admin@${city.domain}" style="color: #1877F2;">admin@${city.domain}</a></p>
            <p style="color: #94a3b8; font-size: 12px; margin-top: 4px;">© ${new Date().getFullYear()} DentistIn. All rights reserved.</p>
          </div>
        </div>
      </div>
    `,
  })
}

export async function sendDeclineEmail(data: {
  name: string
  clinic_name: string
  to_email: string
  reason: string | null
  city?: string
}) {
  const city = resolveCity(data.city)
  const safeReason = (data.reason || '').trim()
  const reasonBlock = safeReason
    ? `
          <div style="background: #FEF2F2; border: 1px solid #FECACA; border-radius: 10px; padding: 16px 20px; margin: 20px 0;">
            <p style="margin: 0 0 6px; color: #991B1B; font-size: 13px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px;">Reason from our team</p>
            <p style="margin: 0; color: #7F1D1D; font-size: 14px; line-height: 1.6; white-space: pre-wrap;">${safeReason.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>
          </div>`
    : ''

  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: data.to_email,
    subject: `Update on your ${city.domain} registration`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #475569, #0F1923); padding: 32px 20px; border-radius: 10px 10px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 24px;">Registration Update</h1>
          <p style="color: rgba(255,255,255,0.85); margin: 10px 0 0; font-size: 14px;">${city.domain}</p>
        </div>
        <div style="background: #fff; padding: 32px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 10px 10px;">
          <p style="color: #374151; font-size: 15px;">Dear ${data.name},</p>
          <p style="color: #374151; font-size: 15px; line-height: 1.6;">Thank you for your interest in listing <strong>${data.clinic_name}</strong> on ${city.domain}. After reviewing your registration, we are unable to approve your application at this time.</p>
          ${reasonBlock}
          <p style="color: #374151; font-size: 15px; line-height: 1.6;">If you believe this was a mistake, or if you can address the points raised above, you are welcome to submit a fresh registration. Our team is also happy to discuss your application directly — please reach out and we will help where we can.</p>
          <div style="background: #f8faff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px 20px; margin: 22px 0;">
            <p style="margin: 0 0 8px; color: #0F1923; font-size: 14px; font-weight: bold;">Next steps</p>
            <p style="margin: 0 0 6px; color: #374151; font-size: 14px; line-height: 1.6;">• Reapply: <a href="${city.origin}/for-dentists/register" style="color: #1877F2;">${city.domain}/for-dentists/register</a></p>
            <p style="margin: 0; color: #374151; font-size: 14px; line-height: 1.6;">• Contact us: <a href="mailto:${ADMIN_EMAIL}" style="color: #1877F2;">${ADMIN_EMAIL}</a></p>
          </div>
          <p style="color: #374151; font-size: 15px; line-height: 1.6;">We appreciate the time you took to apply and wish you the very best with your practice.</p>
          <p style="color: #374151; font-size: 15px; margin-top: 20px;">Warm regards,<br/><strong>The ${city.domain} team</strong></p>
          <div style="margin-top: 28px; padding-top: 20px; border-top: 1px solid #e2e8f0; text-align: center;">
            <p style="color: #94a3b8; font-size: 12px; margin: 0;">© ${new Date().getFullYear()} DentistIn. All rights reserved.</p>
          </div>
        </div>
      </div>
    `,
  })
}

export async function sendProfileReminderEmail(data: {
  name: string
  to_email: string
  completion_pct: number
  missing: Array<{ label: string; href: string }>
  unsubscribe_url: string
  city?: string
}) {
  const city = resolveCity(data.city)
  const missingRows = data.missing.map(item => `
    <a href="${city.origin}${item.href}" style="display: flex; align-items: center; gap: 12px; padding: 14px 16px; background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; text-decoration: none; margin-bottom: 8px;">
      <span style="display: inline-block; width: 24px; height: 24px; border-radius: 50%; background: #FEE2E2; color: #991B1B; text-align: center; line-height: 24px; font-size: 14px; font-weight: bold; flex-shrink: 0;">✗</span>
      <span style="color: #0F1923; font-size: 14px; font-weight: 600; flex: 1;">${item.label}</span>
      <span style="color: #1877F2; font-size: 13px; font-weight: 600;">Fix →</span>
    </a>
  `).join('')

  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: data.to_email,
    subject: `Your ${city.domain} profile needs attention 🦷`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #1877F2, #1877F2); padding: 28px 20px; border-radius: 10px 10px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 22px;">Hi ${data.name.split(' ')[0]}, your profile needs a little love 🦷</h1>
          <p style="color: rgba(255,255,255,0.85); margin: 10px 0 0; font-size: 14px;">Your profile is <strong>${data.completion_pct}% complete</strong></p>
        </div>
        <div style="background: #f8faff; padding: 28px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 10px 10px;">
          <div style="background: linear-gradient(135deg, #FFF7ED 0%, #FEF3C7 100%); border: 1px solid #FDE68A; border-radius: 10px; padding: 16px 18px; margin-bottom: 22px;">
            <p style="margin: 0; color: #7C2D12; font-size: 14px; line-height: 1.5;">
              <strong>Dentists with complete profiles get 5x more patient enquiries.</strong> A few minutes today could mean a lot more bookings this week.
            </p>
          </div>

          <h3 style="margin: 0 0 12px; color: #0F1923; font-size: 15px;">Still to do:</h3>
          ${missingRows}

          <div style="text-align: center; margin-top: 24px;">
            <a href="${city.origin}/for-dentists/dashboard" style="background: #EF8232; color: white; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 15px;">Open My Dashboard →</a>
          </div>

          <div style="margin-top: 28px; padding-top: 18px; border-top: 1px solid #e2e8f0; text-align: center;">
            <p style="color: #94a3b8; font-size: 12px; margin: 0 0 6px;">
              Don't want profile reminders? <a href="${data.unsubscribe_url}" style="color: #64748b; text-decoration: underline;">Unsubscribe</a>
            </p>
            <p style="color: #94a3b8; font-size: 12px; margin: 0;">© ${new Date().getFullYear()} DentistIn. All rights reserved.</p>
          </div>
        </div>
      </div>
    `,
  })
}

export async function sendApprovalEmail(data: {
  name: string
  clinic_name: string
  slug: string
  to_email: string
  selected_plan?: 'monthly' | 'annual' | null
  city?: string
  /** One-time magic link minted by lib/approval.ts. When present, the email
   * leads with a big "Access Your Dashboard" CTA that skips the password
   * step entirely. When null (link generation failed), the email falls back
   * to the regular login URL. */
  auth_link?: string | null
}) {
  const city = resolveCity(data.city)
  const planCopy = data.selected_plan === 'annual'
    ? { label: 'Annual', price: '₹9,999/year' }
    : data.selected_plan === 'monthly'
      ? { label: 'Monthly', price: '₹999/month' }
      : null

  const planBlock = planCopy
    ? `
          <div style="background: linear-gradient(135deg, #FFF7ED 0%, #FEF3C7 100%); border: 1.5px solid #FDE68A; border-radius: 10px; padding: 20px; margin-bottom: 20px;">
            <p style="margin: 0 0 8px; color: #7C2D12; font-size: 15px; font-weight: bold;">⭐ Your Gold ${planCopy.label} plan is ready to activate</p>
            <p style="margin: 0 0 14px; color: #7C2D12; font-size: 14px; line-height: 1.6;">You selected <strong>Gold ${planCopy.label} — ${planCopy.price}</strong> at registration. Click below to complete payment and unlock priority placement, full analytics, and PMS tools.</p>
            <a href="${city.origin}/for-dentists/dashboard/upgrade?plan=${data.selected_plan}" style="display: inline-block; background: #EF8232; color: white; padding: 11px 22px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 14px;">Activate Gold ${planCopy.label} →</a>
          </div>`
    : ''

  // Lead CTA: when we have a working magic link the dentist can skip the
  // password step entirely. Without one we still ship the email — they hit
  // /for-dentists/login and use Forgot Password to recover access.
  const dashboardBlock = data.auth_link
    ? `
          <div style="background: linear-gradient(135deg, #E8F3FF 0%, #DCFCE7 100%); border: 1.5px solid #BFDBFE; border-radius: 12px; padding: 22px; margin-bottom: 24px; text-align: center;">
            <p style="margin: 0 0 6px; color: #0F1923; font-size: 15px; font-weight: 700;">🚀 Access your dashboard in one click</p>
            <p style="margin: 0 0 16px; color: #3D4F60; font-size: 14px; line-height: 1.6;">
              Click below to access your dashboard — no password needed for first login. You can set a password from your profile settings.
            </p>
            <a href="${data.auth_link}" style="display: inline-block; background: #1877F2; color: white; padding: 14px 30px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 15px;">Access Your Dashboard →</a>
            <p style="margin: 12px 0 0; color: #64748B; font-size: 12px;">This single-use link expires in 24 hours. Keep this email safe until you log in.</p>
          </div>`
    : `
          <div style="background: #FEF3C7; border: 1px solid #FDE68A; border-radius: 12px; padding: 18px; margin-bottom: 24px;">
            <p style="margin: 0 0 6px; color: #7C2D12; font-size: 14px; font-weight: 700;">Set up your dashboard access</p>
            <p style="margin: 0 0 12px; color: #7C2D12; font-size: 13px; line-height: 1.6;">Your account is ready. Use the "Forgot password" link on the sign-in page to set a password for the first time.</p>
            <a href="${city.origin}/for-dentists/login" style="display: inline-block; background: #EF8232; color: white; padding: 11px 22px; border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 14px;">Go to Sign In →</a>
          </div>`

  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: data.to_email,
    subject: `🎉 Your ${city.domain} profile is LIVE!`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #00A878, #1877F2); padding: 32px 20px; border-radius: 10px 10px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 26px;">Your Profile is Live! 🎉</h1>
          <p style="color: rgba(255,255,255,0.85); margin: 10px 0 0;">Patients can now find and book you on ${city.domain}</p>
        </div>
        <div style="background: #fff; padding: 32px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 10px 10px;">
          <p style="color: #374151; font-size: 15px;">Dear ${data.name},</p>
          <p style="color: #374151; font-size: 15px;">Great news! Your clinic <strong>${data.clinic_name}</strong> is now live on ${city.domain} and patients can find and book you directly.</p>

          ${dashboardBlock}

          <div style="text-align: center; margin: 24px 0;">
            <a href="${city.origin}/dentist/${data.slug}" style="background: #fff; color: #1877F2; border: 2px solid #1877F2; padding: 12px 26px; border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 14px;">View Your Live Profile →</a>
          </div>${planBlock}

          <div style="background: #f8faff; border-radius: 10px; padding: 20px; margin-bottom: 20px;">
            <h3 style="margin-top: 0; color: #0F1923;">Complete your profile to get more patients:</h3>
            <ul style="color: #374151; font-size: 14px; padding-left: 20px; line-height: 2;">
              <li>Add your profile photo and clinic photos</li>
              <li>Add your WhatsApp number for direct leads</li>
              <li>Set your working hours</li>
              <li>Add all treatments with fee ranges</li>
            </ul>
          </div>
          <div style="margin-top: 24px; text-align: center;">
            <p style="color: #94a3b8; font-size: 12px;">© ${new Date().getFullYear()} DentistIn. All rights reserved.</p>
          </div>
        </div>
      </div>
    `,
  })
}

/**
 * Login OTP for the "Email OTP" method on the dentist login page. Sends a
 * 6-digit code the dentist types back to sign in. Branded with the city
 * from-address (DKIM-verified via getCityEmail) like every other template.
 *
 * Subject carries the code itself ("Your DentistIn Login Code: 123456") so it
 * is glanceable from the inbox list; the body shows it large and centred. The
 * code is the only dynamic value and is numeric, so no HTML-escaping is needed.
 */
export async function sendLoginOtpEmail(data: {
  to_email: string
  otp: string
  city?: string
}) {
  const city = resolveCity(data.city)
  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: data.to_email,
    subject: `Your DentistIn Login Code: ${data.otp}`,
    text: `Your DentistIn login code is ${data.otp}. It expires in 10 minutes. If you didn't request this, you can ignore this email.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
        <div style="text-align: center; margin-bottom: 24px;">
          <span style="font-family: Arial, sans-serif; font-weight: bold; font-size: 20px; color: #1877F2;">DentistIn<span style="color: #EF8232;">${city.cityName.replace(/\s+/g, '')}</span></span>
        </div>
        <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 32px 28px; text-align: center;">
          <p style="color: #0F1923; font-size: 16px; font-weight: 600; margin: 0 0 6px;">Your login code</p>
          <p style="color: #64748b; font-size: 13px; margin: 0 0 22px;">Enter this code on the sign-in page to log in.</p>
          <div style="background: #F1F5F9; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px 12px; margin-bottom: 22px;">
            <span style="font-family: 'Courier New', monospace; font-size: 38px; font-weight: 800; letter-spacing: 10px; color: #1877F2;">${data.otp}</span>
          </div>
          <p style="color: #64748b; font-size: 13px; line-height: 1.6; margin: 0;">
            This code expires in <strong>10 minutes</strong> and can be used once.
          </p>
        </div>
        <p style="color: #94a3b8; font-size: 12px; text-align: center; line-height: 1.6; margin: 20px 0 0;">
          Didn't try to sign in? You can safely ignore this email — no one can access your account without this code.
        </p>
        <p style="color: #cbd5e1; font-size: 11px; text-align: center; margin: 10px 0 0;">
          © ${new Date().getFullYear()} DentistIn. All rights reserved.
        </p>
      </div>
    `,
  })
}

/**
 * Magic-link sign-in email for a dentist whose registration adopted a
 * pre-existing auth.users row (see api/registrations). That row's password is
 * deliberately left untouched — resetting it would let anyone who knows an
 * orphaned address take the account over — so a link the recipient can only
 * click from their own inbox is the only way in. Proving inbox control IS the
 * authentication step here.
 */
export async function sendDentistLoginLinkEmail(data: {
  to_email: string
  name: string
  action_link: string
  city?: string
}) {
  const city = resolveCity(data.city)
  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: data.to_email,
    subject: `Finish setting up your ${city.domain} dashboard`,
    text: `Hello ${data.name}, your clinic profile is live. Open your dashboard using this link (expires in 1 hour): ${data.action_link}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #1877F2, #1877F2); padding: 28px; border-radius: 10px 10px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 22px;">${city.domain}</h1>
          <p style="color: rgba(255,255,255,0.8); margin: 6px 0 0; font-size: 14px;">Your Dashboard Access</p>
        </div>
        <div style="background: #fff; padding: 32px; border: 1px solid #e2e8f0; border-radius: 0 0 10px 10px;">
          <h2 style="color: #0F1923; margin-bottom: 8px;">Hello, ${data.name}!</h2>
          <p style="color: #374151; font-size: 15px; margin-bottom: 8px;">Your clinic profile is live on ${city.domain}.</p>
          <p style="color: #374151; font-size: 15px; margin-bottom: 24px;">You already had an account with us from an earlier sign-up attempt, so we've linked your new profile to it rather than creating a duplicate. Click below to open your dashboard — the link expires in 1 hour.</p>
          <div style="text-align: center; margin: 24px 0;">
            <a href="${data.action_link}" style="background: #1877F2; color: white; padding: 14px 28px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 15px;">Open My Dashboard →</a>
          </div>
          <p style="color: #64748b; font-size: 13px;">Once inside, set a password from your profile settings so you can sign in directly next time.</p>
          <p style="color: #94a3b8; font-size: 12px; margin-top: 20px; text-align: center;">© ${new Date().getFullYear()} DentistIn. All rights reserved.</p>
        </div>
      </div>
    `,
  })
}

// ─── Appointment notification helpers ────────────────────────────────────
// Three shapes covering the booking lifecycle:
//   - sendBookingRequestToPatient: ack after the patient submits a booking
//   - sendBookingRequestToDentist: heads-up so the dentist knows to act
//   - sendAppointmentConfirmedToPatient: fired when the dentist confirms
// All three share the en-IN date format the rest of email.ts uses so dentists
// and patients see the same string everywhere.

function formatApptDate(iso: string): string {
  // appt_date is stored as a plain YYYY-MM-DD; Date(iso) parses it as UTC
  // midnight which is fine for date-only display in IST.
  return new Date(iso).toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })
}

export async function sendBookingRequestToPatient(data: {
  to_email: string
  patient_name: string
  dentist_name: string
  clinic_name: string
  clinic_phone: string | null
  appt_date: string
  time_slot: string
  reference_no: string
  city?: string
}) {
  const city = resolveCity(data.city)
  const dateLabel = formatApptDate(data.appt_date)
  const cancelLine = data.clinic_phone
    ? `To cancel: reply to this email or call ${escapeHtml(data.clinic_phone)}.`
    : 'To cancel: reply to this email and the clinic will get back to you.'
  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: data.to_email,
    subject: `Appointment request received — Ref: ${data.reference_no}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #1877F2, #1877F2); padding: 26px 20px; border-radius: 12px 12px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 22px;">Appointment request received</h1>
          <p style="color: rgba(255,255,255,0.85); margin: 8px 0 0; font-size: 14px;">${city.domain}</p>
        </div>
        <div style="background: #fff; padding: 28px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 12px 12px;">
          <p style="color: #374151; font-size: 15px; line-height: 1.6; margin: 0 0 16px;">
            Hi ${escapeHtml(data.patient_name)}, your appointment request has been received.
          </p>

          <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 20px;">
            <tr><td style="padding: 8px 0; color: #64748b; width: 38%;">Clinic</td><td style="padding: 8px 0; font-weight: 600; color: #0F1923;">${escapeHtml(data.clinic_name)}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Doctor</td><td style="padding: 8px 0; font-weight: 600; color: #0F1923;">${escapeHtml(data.dentist_name)}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Date</td><td style="padding: 8px 0; font-weight: 600; color: #0F1923;">${dateLabel}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Time</td><td style="padding: 8px 0; font-weight: 600; color: #0F1923;">${escapeHtml(data.time_slot)}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Reference</td><td style="padding: 8px 0; font-weight: 700; color: #1877F2; font-family: monospace;">${data.reference_no}</td></tr>
          </table>

          <div style="background: #FEF3C7; border: 1px solid #FDE68A; border-radius: 10px; padding: 14px 16px; margin-bottom: 18px;">
            <p style="color: #7C2D12; margin: 0; font-size: 13px; line-height: 1.55;">
              ⏳ <strong>Pending confirmation from the clinic.</strong> You will receive another email once the clinic confirms.
            </p>
          </div>

          <p style="color: #64748b; font-size: 13px; line-height: 1.6; margin: 0;">
            ${cancelLine}
          </p>

          <div style="margin-top: 22px; padding-top: 16px; border-top: 1px solid #e2e8f0; text-align: center;">
            <p style="color: #94a3b8; font-size: 12px; margin: 0;">© ${new Date().getFullYear()} DentistIn. All rights reserved.</p>
          </div>
        </div>
      </div>
    `,
  })
}

export async function sendBookingRequestToDentist(data: {
  to_email: string
  dentist_name: string
  patient_name: string
  patient_phone: string
  appt_date: string
  time_slot: string
  treatment_name: string
  reference_no: string
  city?: string
}) {
  const city = resolveCity(data.city)
  const dateLabel = formatApptDate(data.appt_date)
  const dashboardUrl = `${city.origin}/for-dentists/dashboard/appointments`
  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: data.to_email,
    subject: `New appointment request — ${data.patient_name} on ${dateLabel}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #1877F2, #1877F2); padding: 26px 20px; border-radius: 12px 12px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 22px;">🦷 New appointment request</h1>
          <p style="color: rgba(255,255,255,0.85); margin: 8px 0 0; font-size: 14px;">${city.domain}</p>
        </div>
        <div style="background: #fff; padding: 28px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 12px 12px;">
          <p style="color: #374151; font-size: 15px; line-height: 1.6; margin: 0 0 16px;">
            Hi ${escapeHtml(data.dentist_name.split(' ')[0] || 'Doctor')}, you have a new appointment request.
          </p>

          <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 22px;">
            <tr><td style="padding: 8px 0; color: #64748b; width: 38%;">Patient</td><td style="padding: 8px 0; font-weight: 600; color: #0F1923;">${escapeHtml(data.patient_name)}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Phone</td><td style="padding: 8px 0; font-weight: 600; color: #0F1923;">${escapeHtml(data.patient_phone)}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Date</td><td style="padding: 8px 0; font-weight: 600; color: #0F1923;">${dateLabel}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Time</td><td style="padding: 8px 0; font-weight: 600; color: #0F1923;">${escapeHtml(data.time_slot)}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Treatment</td><td style="padding: 8px 0; color: #0F1923;">${escapeHtml(data.treatment_name)}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Reference</td><td style="padding: 8px 0; font-weight: 700; color: #1877F2; font-family: monospace;">${data.reference_no}</td></tr>
          </table>

          <!-- Two CTAs that land on the same dashboard route — we don't have a
               signed-token confirm/decline yet, so the buttons are visual cues
               that direct the dentist to confirm or decline in-app. -->
          <div style="display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 14px;">
            <a href="${dashboardUrl}" style="flex: 1; min-width: 160px; display: inline-block; text-align: center; background: #16A34A; color: #fff; padding: 13px 18px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 14px;">✅ Confirm</a>
            <a href="${dashboardUrl}" style="flex: 1; min-width: 160px; display: inline-block; text-align: center; background: #DC2626; color: #fff; padding: 13px 18px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 14px;">❌ Decline</a>
          </div>
          <p style="color: #64748b; font-size: 12px; text-align: center; margin: 0 0 18px;">
            Login to dashboard to confirm or decline.
          </p>

          <div style="margin-top: 22px; padding-top: 16px; border-top: 1px solid #e2e8f0; text-align: center;">
            <p style="color: #94a3b8; font-size: 12px; margin: 0;">© ${new Date().getFullYear()} DentistIn. All rights reserved.</p>
          </div>
        </div>
      </div>
    `,
  })
}

export async function sendAppointmentConfirmedToPatient(data: {
  to_email: string
  patient_name: string
  dentist_name: string
  clinic_name: string
  clinic_address: string | null
  clinic_phone: string | null
  appt_date: string
  time_slot: string
  reference_no: string
  city?: string
}) {
  const city = resolveCity(data.city)
  const dateLabel = formatApptDate(data.appt_date)
  const addressRow = data.clinic_address
    ? `<tr><td style="padding: 8px 0; color: #64748b; width: 38%; vertical-align: top;">Address</td><td style="padding: 8px 0; color: #0F1923; line-height: 1.55;">${escapeHtml(data.clinic_address)}</td></tr>`
    : ''
  const closingLine = data.clinic_phone
    ? `We'll see you then. To cancel or reschedule, reply to this email or call ${escapeHtml(data.clinic_phone)}.`
    : `We'll see you then. To cancel or reschedule, reply to this email and the clinic will get back to you.`
  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: data.to_email,
    subject: `Appointment confirmed ✅ — ${data.clinic_name}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #00A878, #1877F2); padding: 28px 20px; border-radius: 12px 12px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 24px;">✅ Appointment confirmed</h1>
          <p style="color: rgba(255,255,255,0.88); margin: 8px 0 0; font-size: 14px;">${city.domain}</p>
        </div>
        <div style="background: #fff; padding: 28px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 12px 12px;">
          <p style="color: #065F46; font-size: 16px; font-weight: 700; margin: 0 0 8px;">
            Your appointment has been confirmed!
          </p>
          <p style="color: #374151; font-size: 14px; line-height: 1.6; margin: 0 0 18px;">
            Hi ${escapeHtml(data.patient_name)}, the clinic confirmed your appointment. Here are the details:
          </p>

          <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 22px;">
            <tr><td style="padding: 8px 0; color: #64748b; width: 38%;">Doctor</td><td style="padding: 8px 0; font-weight: 600; color: #0F1923;">${escapeHtml(data.dentist_name)}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Clinic</td><td style="padding: 8px 0; font-weight: 600; color: #0F1923;">${escapeHtml(data.clinic_name)}</td></tr>
            ${addressRow}
            <tr><td style="padding: 8px 0; color: #64748b;">Date</td><td style="padding: 8px 0; font-weight: 600; color: #0F1923;">${dateLabel}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Time</td><td style="padding: 8px 0; font-weight: 600; color: #0F1923;">${escapeHtml(data.time_slot)}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Reference</td><td style="padding: 8px 0; font-weight: 700; color: #1877F2; font-family: monospace;">${data.reference_no}</td></tr>
          </table>

          <p style="color: #374151; font-size: 14px; line-height: 1.6; margin: 0;">
            ${closingLine}
          </p>

          <div style="margin-top: 22px; padding-top: 16px; border-top: 1px solid #e2e8f0; text-align: center;">
            <p style="color: #94a3b8; font-size: 12px; margin: 0;">© ${new Date().getFullYear()} DentistIn. All rights reserved.</p>
          </div>
        </div>
      </div>
    `,
  })
}

export async function sendAppointmentCancelledToPatient(data: {
  to_email: string
  patient_name: string
  clinic_name: string
  clinic_phone: string | null
  appt_date: string
  time_slot: string
  reference_no: string
  city?: string
}) {
  const city = resolveCity(data.city)
  const dateLabel = formatApptDate(data.appt_date)
  const rebookLine = data.clinic_phone
    ? `Please call <a href="tel:${escapeHtml(data.clinic_phone)}" style="color: #1877F2;">${escapeHtml(data.clinic_phone)}</a> or visit <a href="${city.origin}" style="color: #1877F2;">${city.domain}</a> to rebook.`
    : `Please visit <a href="${city.origin}" style="color: #1877F2;">${city.domain}</a> to rebook.`
  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: data.to_email,
    subject: `Appointment cancelled — ${data.clinic_name}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #475569, #0F1923); padding: 26px 20px; border-radius: 12px 12px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 22px;">Appointment cancelled</h1>
          <p style="color: rgba(255,255,255,0.85); margin: 8px 0 0; font-size: 14px;">${city.domain}</p>
        </div>
        <div style="background: #fff; padding: 28px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 12px 12px;">
          <p style="color: #374151; font-size: 15px; line-height: 1.6; margin: 0 0 16px;">
            Hi ${escapeHtml(data.patient_name)}, your appointment at <strong>${escapeHtml(data.clinic_name)}</strong> on <strong>${dateLabel}</strong> at <strong>${escapeHtml(data.time_slot)}</strong> has been cancelled.
          </p>

          <div style="background: #FEF2F2; border: 1px solid #FECACA; border-radius: 10px; padding: 14px 16px; margin-bottom: 18px;">
            <p style="color: #7F1D1D; margin: 0; font-size: 13px; line-height: 1.55;">
              ${rebookLine}
            </p>
          </div>

          <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 8px;">
            <tr><td style="padding: 8px 0; color: #64748b; width: 38%;">Reference</td><td style="padding: 8px 0; font-weight: 700; color: #1877F2; font-family: monospace;">${data.reference_no}</td></tr>
          </table>

          <div style="margin-top: 22px; padding-top: 16px; border-top: 1px solid #e2e8f0; text-align: center;">
            <p style="color: #94a3b8; font-size: 12px; margin: 0;">© ${new Date().getFullYear()} DentistIn. All rights reserved.</p>
          </div>
        </div>
      </div>
    `,
  })
}

// Feature bullets advertised in the upgrade-confirmation email. Kept here
// so a tier rename / feature shuffle is a one-place edit; mirrors what the
// dashboard's PlanSelector lists so the email never promises something the
// dashboard doesn't deliver.
const UPGRADE_FEATURES: Record<'silver' | 'gold', string[]> = {
  silver: [
    'Bulk patient messaging (WhatsApp + Email)',
    'All message templates',
    'Staff management (up to 3 accounts)',
    '30-day analytics trends',
    'Send history & audit log',
    '3 clinic locations',
  ],
  gold: [
    'Everything in Silver',
    'Priority placement in search',
    'Full analytics dashboard',
    'Profile views tracking',
    'WhatsApp click tracking',
    'Call tracking',
    'Leaderboard access',
    'Featured badge on listing',
  ],
}

const TIER_DISPLAY: Record<'silver' | 'gold', { label: string; emoji: string }> = {
  silver: { label: 'Silver', emoji: '✦' },
  gold:   { label: 'Gold',   emoji: '⭐' },
}

export async function sendUpgradeConfirmationEmail(data: {
  to_email: string
  name: string
  tier: 'silver' | 'gold'
  /** ISO timestamp from dentists.tier_expires_at — formatted to "DD Month YYYY" inline. */
  tier_expires_at: string
  city?: string
}) {
  const city = resolveCity(data.city)
  const t = TIER_DISPLAY[data.tier]
  const firstName = data.name?.split(' ')[0] || 'there'
  // en-IN gives "18 June 2026" — matches the local convention dentists are
  // used to seeing on every other email template in this file.
  const validUntil = new Date(data.tier_expires_at).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'long', year: 'numeric',
  })
  const featureRows = UPGRADE_FEATURES[data.tier].map(f => `
        <div style="display: flex; gap: 10px; align-items: flex-start; padding: 8px 0; color: #374151; font-size: 14px; line-height: 1.55;">
          <span style="color: #15803D; flex-shrink: 0; font-weight: 700;">✅</span>
          <span>${f}</span>
        </div>
      `).join('')

  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: data.to_email,
    subject: `🎉 Your ${city.domain} ${t.label} plan is now active!`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #1877F2, #1877F2); padding: 32px 20px; border-radius: 12px 12px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 26px;">${t.emoji} You're on ${t.label}!</h1>
          <p style="color: rgba(255,255,255,0.85); margin: 10px 0 0; font-size: 15px;">Hi ${firstName}, your ${t.label} plan is now active on ${city.domain}.</p>
        </div>
        <div style="background: #fff; padding: 28px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 12px 12px;">
          <div style="background: #ECFDF5; border: 1px solid #A7F3D0; border-radius: 10px; padding: 16px 20px; text-align: center; margin-bottom: 22px;">
            <p style="color: #065F46; margin: 0 0 4px; font-size: 13px; text-transform: uppercase; letter-spacing: 0.04em; font-weight: 700;">Valid until</p>
            <p style="color: #064E3B; margin: 0; font-size: 20px; font-weight: 800;">${validUntil}</p>
          </div>

          <h3 style="margin: 0 0 12px; color: #0F1923; font-size: 15px;">Features unlocked</h3>
          <div style="border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; padding: 4px 0; margin-bottom: 24px;">
            ${featureRows}
          </div>

          <div style="text-align: center; margin: 22px 0 18px;">
            <a href="${city.origin}/for-dentists/dashboard" style="display: inline-block; background: #1877F2; color: white; padding: 14px 30px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 15px;">Go to Dashboard →</a>
          </div>

          <div style="margin-top: 24px; padding-top: 18px; border-top: 1px solid #e2e8f0; text-align: center;">
            <p style="color: #475569; font-size: 13px; margin: 0 0 4px;">Thank you for being a ${city.domain} founding member! 🏅</p>
            <p style="color: #94a3b8; font-size: 12px; margin: 6px 0 0;">© ${new Date().getFullYear()} DentistIn. All rights reserved.</p>
          </div>
        </div>
      </div>
    `,
  })
}

/**
 * Sends an ad-hoc admin-authored message to a single dentist. Used by the
 * Communications tab — the API route fans these out, one call per recipient,
 * so each gets the city-branded from-address that matches their own clinic.
 *
 * The message body is treated as plain text with newlines preserved as
 * <br/>. We intentionally do not pass admin-typed HTML through verbatim:
 * admins are trusted, but a stray `<script>` or malformed tag breaks the
 * template for every recipient. Bold/italic via markdown can be a later
 * polish; for now the constraint keeps blast-radius low.
 */
export async function sendAdminBulkMessage(data: {
  to_email: string
  dentist_name: string | null
  subject: string
  message: string
  city?: string
}) {
  const city = resolveCity(data.city)
  const safeBody = escapeHtml(data.message).replace(/\n/g, '<br/>')
  const greeting = data.dentist_name
    ? `Hi ${escapeHtml(data.dentist_name.split(' ')[0])},`
    : 'Hello,'
  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: data.to_email,
    subject: data.subject,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #1877F2, #1877F2); padding: 24px 20px; border-radius: 10px 10px 0 0;">
          <h1 style="color: #fff; margin: 0; font-size: 18px; font-family: Arial, sans-serif;">${city.domain}</h1>
        </div>
        <div style="background: #fff; padding: 28px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 10px 10px;">
          <p style="color: #374151; font-size: 15px; margin: 0 0 14px;">${greeting}</p>
          <div style="color: #374151; font-size: 15px; line-height: 1.7;">${safeBody}</div>
          <div style="margin-top: 28px; padding-top: 18px; border-top: 1px solid #e2e8f0; text-align: center;">
            <a href="${city.origin}/for-dentists/dashboard" style="display: inline-block; background: #1877F2; color: #fff; padding: 11px 24px; border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 14px;">Open Dashboard →</a>
          </div>
          <p style="color: #94a3b8; font-size: 12px; text-align: center; margin: 20px 0 0;">
            © ${new Date().getFullYear()} DentistIn. All rights reserved.
          </p>
        </div>
      </div>
    `,
  })
}

/**
 * Dentist → patient email used by the dashboard Communications tab.
 * Branded with the clinic name in the header (not the city) so the
 * patient sees "Dr. Smile Dental" rather than the platform brand. The
 * city is still set on the from-address through getCityEmail so the
 * Resend DKIM check passes.
 *
 * The message body is plain text with newlines preserved as <br/>;
 * dentists are trusted but anything user-typed still passes through
 * escapeHtml to keep stray `<` from breaking the template. Personalization
 * tags (e.g. {patient_name}) are interpolated by the API route per
 * recipient before calling this — keeping that responsibility outside
 * lets the same helper handle "one to one" and "one to many" cases.
 */
export async function sendPatientMessage(data: {
  to_email: string
  subject: string
  message: string
  clinic_name: string
  dentist_name?: string | null
  clinic_phone?: string | null
  city?: string
}) {
  const city = resolveCity(data.city)
  const safeBody = escapeHtml(data.message).replace(/\n/g, '<br/>')
  const safeClinic = escapeHtml(data.clinic_name || 'Your clinic')
  const safeDentist = data.dentist_name ? escapeHtml(data.dentist_name) : ''
  const safePhone = data.clinic_phone ? escapeHtml(data.clinic_phone) : ''
  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: data.to_email,
    subject: data.subject,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #1877F2, #1877F2); padding: 24px 20px; border-radius: 10px 10px 0 0;">
          <h1 style="color: #fff; margin: 0; font-size: 20px; font-family: Arial, sans-serif;">${safeClinic}</h1>
          ${safeDentist ? `<p style="margin: 4px 0 0; color: rgba(255,255,255,0.8); font-size: 13px;">${safeDentist}</p>` : ''}
        </div>
        <div style="background: #fff; padding: 28px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 10px 10px;">
          <div style="color: #374151; font-size: 15px; line-height: 1.7;">${safeBody}</div>
          ${safePhone ? `<p style="color: #64748b; font-size: 13px; margin: 22px 0 0;">📞 ${safePhone}</p>` : ''}
          <p style="color: #94a3b8; font-size: 11px; text-align: center; margin: 22px 0 0; padding-top: 18px; border-top: 1px solid #e2e8f0;">
            You're receiving this because you're a patient of ${safeClinic}. Reply to this email or call the clinic to opt out of future messages.
          </p>
        </div>
      </div>
    `,
  })
}

// Minimal HTML escape — covers the five characters that can break the
// surrounding template. We're not trying to neutralise XSS for untrusted
// input here; admins are trusted. The goal is to keep stray `<` `>` `&`
// from rendering as broken markup when an admin types something like
// "fees < ₹500" in the message body.
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// Sent to the clinic when a patient moves or cancels an appointment from the
// patient app. A moved appointment goes back to "pending" so the clinic
// confirms the new time in the dashboard.
export async function sendPatientChangedAppointmentToDentist(data: {
  to_email: string
  dentist_name: string
  patient_name: string
  patient_phone: string
  action: 'rescheduled' | 'cancelled'
  old_date: string
  old_time: string
  new_date?: string
  new_time?: string
  reference_no: string | null
  city?: string
}) {
  const city = resolveCity(data.city)
  const dashboardUrl = `${city.origin}/for-dentists/dashboard/appointments`
  const moved = data.action === 'rescheduled'
  const subject = moved
    ? `${data.patient_name} moved their appointment to ${formatApptDate(data.new_date || '')}, ${data.new_time}`
    : `${data.patient_name} cancelled their appointment on ${formatApptDate(data.old_date)}`
  const row = (k: string, v: string) =>
    `<tr><td style="padding: 8px 0; color: #64748b; width: 38%;">${k}</td><td style="padding: 8px 0; font-weight: 600; color: #0F172A;">${v}</td></tr>`
  return resend.emails.send({
    from: getCityFrom(city.citySlug),
    to: data.to_email,
    subject,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #0F172A; padding: 24px 20px; border-radius: 12px 12px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 21px;">${moved ? 'Appointment moved by patient' : 'Appointment cancelled by patient'}</h1>
          <p style="color: #7CC4F2; margin: 8px 0 0; font-size: 13px;">From the DentistIn patient app</p>
        </div>
        <div style="background: #fff; padding: 26px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 12px 12px;">
          <p style="color: #374151; font-size: 15px; line-height: 1.6; margin: 0 0 16px;">
            Hi ${escapeHtml(data.dentist_name.split(' ')[0] || 'Doctor')}, ${escapeHtml(data.patient_name)} ${moved ? 'picked a new time. Please confirm it in your dashboard.' : 'cancelled. The slot is free again.'}
          </p>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 22px;">
            ${row('Patient', escapeHtml(data.patient_name))}
            ${row('Phone', escapeHtml(data.patient_phone))}
            ${row(moved ? 'Old time' : 'Was booked for', `${formatApptDate(data.old_date)}, ${escapeHtml(data.old_time)}`)}
            ${moved ? row('New time', `${formatApptDate(data.new_date || '')}, ${escapeHtml(data.new_time || '')}`) : ''}
            ${data.reference_no ? row('Reference', escapeHtml(data.reference_no)) : ''}
          </table>
          <a href="${dashboardUrl}" style="display: block; text-align: center; background: #1877F2; color: #fff; padding: 13px 18px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 14px;">Open appointments</a>
        </div>
      </div>
    `,
  })
}

// "Delete my account" (store requirement, 1 Dec 2026): tells the team to
// finish the clinic side within 7 days. Network content is already gone.
export async function sendAccountDeletionAdminAlert(data: { name: string; email: string; reason: string; city?: string | null }) {
  const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
  return resend.emails.send({
    from: getCityFrom(null, { national: true }),
    to: ADMIN_EMAIL,
    subject: `Account deletion request: ${data.name || data.email}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #0F1923;">
        <h2 style="margin: 0 0 12px;">Account deletion request</h2>
        <p><b>${esc(data.name || '')}</b> (${esc(data.email)})${data.city ? `, ${esc(data.city)}` : ''} asked to delete their DentistIn account.</p>
        <p>Their cases, comments, posts, likes and follows were removed straight away and they were signed out.</p>
        <p><b>To do within 7 days:</b> offer an export of their clinic's patient records, then close the clinic account and its login. Mark it done in Admin &gt; Clinical Cases.</p>
        ${data.reason ? `<p style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:10px 12px;">Reason: ${esc(data.reason)}</p>` : ''}
      </div>
    `,
  })
}

/** Dentist-to-dentist messages (3 Dec 2026): a chat was reported, or a sender was paused. */
export async function sendAdminMessagesAlert(data: { heading: string; intro: string; rows: [string, string][] }) {
  try {
    return await resend.emails.send({
      from: getCityFrom('mumbai'),
      to: ADMIN_EMAIL,
      subject: `🚩 ${data.heading}`,
      html: adminAlertHtml({
        heading: data.heading,
        intro: data.intro,
        rows: data.rows,
        ctaLabel: 'Open Admin Panel',
        ctaHref: ADMIN_PANEL_URL,
      }),
    })
  } catch (err) {
    console.error('[email] sendAdminMessagesAlert failed', err)
    return null
  }
}
