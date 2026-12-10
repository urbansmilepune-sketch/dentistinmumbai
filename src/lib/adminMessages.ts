// Admin > Messages (9 Dec 2026): one place to message dentists on WhatsApp
// (MSG91), Email (Resend) and SMS (MSG91 Flow, DLT) from ready templates.
// Replaces the old email-only Communications tab.
//
// Flow: admin picks a template + audience + channels → /preview shows the
// count, skips, cost and a sample → /send creates one campaign row and one
// recipient row per dentist per channel (status queued) → processQueue()
// sends them in small batches (inline for the first ~40 s, then the
// /api/cron/admin-messages cron every 2 minutes). WhatsApp delivered/read
// comes back on the existing MSG91 status webhook via provider_id.
//
// Safety rules (built in, not optional):
//   - bulk sends only go out 9 AM to 9 PM IST (outside that they wait)
//   - at most one promotional WhatsApp per dentist per 7 days
//   - promo WhatsApp skips numbers in whatsapp_opt_outs (replied STOP)
//   - promo email skips dentists.email_reminders_opt_out and carries an
//     Unsubscribe link; account messages (welcome, verified) always go
//   - SMS only for account templates (promotional SMS is blocked on DND)
//   - a WhatsApp template is only used once admin ticks "Approved by Meta"
//     in Templates; an SMS only once its DLT template id is saved there
//
// Tables: admin_message_campaigns, admin_message_recipients,
// admin_message_template_settings (SQL admin-messages/1-run-in-supabase.sql).
import type { SupabaseClient } from '@supabase/supabase-js'
import { Resend } from 'resend'
import { CITY_CONFIGS, DEFAULT_CITY, NATIONAL_HOST, type CitySlug } from '@/config/cities'
import { getCityFrom } from '@/lib/email'
import { sendSMS } from '@/lib/sms'
import { sendWhatsAppTemplate, toWhatsAppNumber, whatsAppEnabled, type WhatsAppTemplate } from '@/lib/whatsapp'
import { requestIdFrom } from '@/lib/whatsappSendLog'
import { setupPct, setupSteps } from '@/lib/setupSteps'
import { dentistTypeOf, type DentistType } from '@/lib/dentistType'

export type Channel = 'whatsapp' | 'email' | 'sms'
export const CHANNELS: Channel[] = ['whatsapp', 'email', 'sms']
export type Kind = 'account' | 'promo'

// Rough cost per message incl. 18% GST (Meta India rates, MSG91 SMS).
export const COST_PER: Record<string, number> = {
  whatsapp_account: 0.14,
  whatsapp_promo: 1.02,
  sms: 0.25,
  email: 0,
}

export interface TemplateField { key: string; label: string; placeholder: string; long?: boolean }

export interface MessageTemplate {
  id: string
  label: string
  group: 'Account' | 'Announcements'
  kind: Kind
  /** One line on when to use it, shown in the picker. */
  hint: string
  /** Extra values the admin types in (feature name, link, ...). */
  fields: TemplateField[]
  /** WhatsApp: MSG91 template name, Meta body text with {{1}}.., and the
   *  ctx keys that fill {{1}}..{{n}} in order. null = no WhatsApp version. */
  whatsapp: { name: string; category: 'UTILITY' | 'MARKETING'; body: string; values: string[]; example: string[] } | null
  email: { subject: string; body: string; cta: string; ctaLink: string }
  /** SMS: DLT text with {#var#} and the ctx keys for var1..varN. */
  sms: { text: string; values: string[] } | null
}

const STOP = 'Reply STOP to stop dentistIN announcements.'

export const TEMPLATES: MessageTemplate[] = [
  {
    id: 'welcome', label: 'Welcome to dentistIN', group: 'Account', kind: 'account',
    hint: 'Right after a dentist signs up.', fields: [],
    whatsapp: {
      name: 'dentist_welcome', category: 'UTILITY',
      body: 'Hi Dr. {{1}}, welcome to dentistIN. Your profile is ready at {{2}}\n\nNext step: add your photo and clinic details so patients can find and book you. Open your dashboard: {{3}}\n\nThank you, team dentistIN.',
      values: ['first_name', 'profile_link', 'dashboard_link'],
      example: ['Priya', 'https://dentistinpune.in/dentist/dr-priya-kulkarni', 'https://dentistinpune.in/for-dentists/dashboard'],
    },
    email: {
      subject: 'Welcome to dentistIN, Dr. {first_name}',
      body: 'Welcome to dentistIN. Your profile is ready at {profile_link}\n\nNext step: add your photo and clinic details so patients can find and book you. It takes about 3 minutes.',
      cta: 'Open My Dashboard', ctaLink: '{dashboard_link}',
    },
    sms: { text: 'Hi Dr. {#var#}, welcome to dentistIN. Complete your profile so patients can book you: {#var#} - DNTPRM', values: ['first_name', 'dashboard_link'] },
  },
  {
    id: 'profile_attention', label: 'Your Profile Needs Attention', group: 'Account', kind: 'account',
    hint: 'Profile under 100%. Fills in the % and what is missing.', fields: [],
    whatsapp: {
      name: 'profile_needs_attention', category: 'UTILITY',
      body: 'Hi Dr. {{1}}, your dentistIN profile is {{2}}% complete. Still missing: {{3}}.\n\nPatients skip profiles with missing details. It takes about 3 minutes to finish: {{4}}\n\nThank you, team dentistIN.',
      values: ['first_name', 'pct', 'missing', 'dashboard_link'],
      example: ['Priya', '60', 'clinic on Google Maps, fee and treatments', 'https://dentistinpune.in/for-dentists/dashboard'],
    },
    email: {
      subject: 'Dr. {first_name}, your profile is {pct}% complete',
      body: 'Your dentistIN profile is {pct}% complete. Still missing: {missing}.\n\nPatients skip profiles with missing details. It takes about 3 minutes to finish.',
      cta: 'Complete My Profile', ctaLink: '{dashboard_link}',
    },
    sms: { text: 'Dr. {#var#}, your dentistIN profile is {#var#}% complete. Finish it here: {#var#} - DNTPRM', values: ['first_name', 'pct', 'dashboard_link'] },
  },
  {
    id: 'reg_number', label: 'Add Your Registration Number', group: 'Account', kind: 'account',
    hint: 'Dentists without a council registration number.', fields: [],
    whatsapp: {
      name: 'profile_reg_number', category: 'UTILITY',
      body: 'Hi Dr. {{1}}, please add your dental council registration number to your dentistIN profile. We show the Verified badge only after it is added.\n\nAdd it here: {{2}}\n\nThank you, team dentistIN.',
      values: ['first_name', 'dashboard_link'],
      example: ['Priya', 'https://dentistinpune.in/for-dentists/dashboard'],
    },
    email: {
      subject: 'Add your registration number to get the Verified badge',
      body: 'Please add your dental council registration number to your dentistIN profile. We show the Verified badge only after it is added.',
      cta: 'Add Registration Number', ctaLink: '{dashboard_link}',
    },
    sms: { text: 'Dr. {#var#}, add your dental council registration number on dentistIN to get the Verified badge: {#var#} - DNTPRM', values: ['first_name', 'dashboard_link'] },
  },
  {
    id: 'verified_live', label: "You're Verified and Live", group: 'Account', kind: 'account',
    hint: 'After you verify a dentist.', fields: [],
    whatsapp: {
      name: 'profile_verified_live', category: 'UTILITY',
      body: 'Hi Dr. {{1}}, your dentistIN profile is now verified and live for patients.\n\nShare your profile link with patients: {{2}}\n\nThank you, team dentistIN.',
      values: ['first_name', 'profile_link'],
      example: ['Priya', 'https://dentistinpune.in/dentist/dr-priya-kulkarni'],
    },
    email: {
      subject: 'You are verified on dentistIN',
      body: 'Your dentistIN profile is now verified and live for patients.\n\nShare your profile link with patients: {profile_link}',
      cta: 'See My Profile', ctaLink: '{profile_link}',
    },
    sms: { text: 'Dr. {#var#}, your dentistIN profile is verified and live. See it here: {#var#} - DNTPRM', values: ['first_name', 'profile_link'] },
  },
  {
    id: 'monthly_stats', label: 'Your Month on dentistIN', group: 'Account', kind: 'account',
    hint: 'Monthly numbers. You type the month; views come from the last 30 days.', fields: [
      { key: 'month', label: 'Month', placeholder: 'November' },
    ],
    whatsapp: {
      name: 'monthly_profile_stats', category: 'UTILITY',
      body: 'Hi Dr. {{1}}, your dentistIN profile in {{2}}: {{3}} patient views.\n\nSee the full report in your dashboard: {{4}}\n\nThank you, team dentistIN.',
      values: ['first_name', 'month', 'views30', 'dashboard_link'],
      example: ['Priya', 'November', '48', 'https://dentistinpune.in/for-dentists/dashboard'],
    },
    email: {
      subject: 'Your {month} on dentistIN: {views30} patient views',
      body: 'Your dentistIN profile in {month}: {views30} patient views.\n\nSee the full report in your dashboard.',
      cta: 'See My Report', ctaLink: '{dashboard_link}',
    },
    sms: null,
  },
  {
    id: 'claim_india', label: 'Claim Your India Profile', group: 'Announcements', kind: 'promo',
    hint: 'Dentists not yet on dentistinindia.in. Uses the approved network_claim_invite.', fields: [],
    whatsapp: null, // network_claim_invite is approved but has its own token links; email here
    email: {
      subject: 'Dr. {first_name}, your colleagues are on dentistinindia.in',
      body: 'Dentists across India are sharing cases and opinions on dentistinindia.in. Your profile is ready for you to claim. It is free and takes a minute.',
      cta: 'Claim My Profile', ctaLink: `https://${NATIONAL_HOST}/professional`,
    },
    sms: null,
  },
  {
    id: 'comeback', label: 'We Miss You', group: 'Announcements', kind: 'promo',
    hint: 'Dentists quiet for 14+ days.', fields: [
      { key: 'news', label: 'What is new (one line)', placeholder: '12 colleagues posted cases this week' },
    ],
    whatsapp: {
      name: 'dentist_comeback', category: 'MARKETING',
      body: 'Hi Dr. {{1}}, it has been a while. {{2}}.\n\nSee what is new on dentistIN: {{3}}\n\n' + STOP,
      values: ['first_name', 'news', 'india_link'],
      example: ['Priya', '12 colleagues posted cases this week', 'https://dentistinindia.in'],
    },
    email: {
      subject: 'Dr. {first_name}, here is what you missed',
      body: 'It has been a while. {news}.',
      cta: 'See What Is New', ctaLink: '{india_link}',
    },
    sms: null,
  },
  {
    id: 'feature', label: 'New Feature Announcement', group: 'Announcements', kind: 'promo',
    hint: 'Tell dentists about something new.', fields: [
      { key: 'feature', label: 'Feature name', placeholder: 'Communities' },
      { key: 'benefit', label: 'Why it helps (one line)', placeholder: 'Run your study club or batch group in one place' },
      { key: 'link', label: 'Link', placeholder: 'https://dentistinindia.in/communities' },
    ],
    whatsapp: {
      name: 'feature_announcement', category: 'MARKETING',
      body: 'Hi Dr. {{1}}, new on dentistIN: {{2}}.\n\n{{3}}.\n\nTry it here: {{4}}\n\n' + STOP,
      values: ['first_name', 'feature', 'benefit', 'link'],
      example: ['Priya', 'Communities', 'Run your study club or batch group in one place', 'https://dentistinindia.in/communities'],
    },
    email: {
      subject: 'New on dentistIN: {feature}',
      body: '{benefit}.\n\nWe built it for dentists like you. Try it and tell us what you think by replying to this email.',
      cta: 'Try {feature}', ctaLink: '{link}',
    },
    sms: null,
  },
  {
    id: 'contest', label: 'Contest / Weekly Challenge', group: 'Announcements', kind: 'promo',
    hint: 'Announce a contest or this week’s challenge.', fields: [
      { key: 'title', label: 'Contest or challenge', placeholder: 'Best Composite Restoration' },
      { key: 'prize', label: 'Prize', placeholder: 'a certificate and a feature on dentistIN' },
      { key: 'date', label: 'Last date', placeholder: '15 Dec' },
      { key: 'link', label: 'Link', placeholder: 'https://dentistinindia.in/contests' },
    ],
    whatsapp: {
      name: 'contest_announcement', category: 'MARKETING',
      body: 'Hi Dr. {{1}}, this week on dentistIN: {{2}}. Win {{3}}.\n\nEnter by {{4}}: {{5}}\n\n' + STOP,
      values: ['first_name', 'title', 'prize', 'date', 'link'],
      example: ['Priya', 'Best Composite Restoration', 'a certificate and a feature on dentistIN', '15 Dec', 'https://dentistinindia.in/contests'],
    },
    email: {
      subject: '{title}: enter by {date}',
      body: 'This week on dentistIN: {title}. Win {prize}.\n\nEntries close on {date}.',
      cta: 'Enter Now', ctaLink: '{link}',
    },
    sms: null,
  },
  {
    id: 'event', label: 'Event or Course Near You', group: 'Announcements', kind: 'promo',
    hint: 'Uses event_alert_live (tick Approved in Templates once Meta approves it).', fields: [
      { key: 'event', label: 'Event name', placeholder: 'Hands-on Endo Workshop' },
      { key: 'date', label: 'Date', placeholder: '20 Dec 2026' },
      { key: 'place', label: 'Place', placeholder: 'Pune' },
      { key: 'link', label: 'Link', placeholder: 'https://dentistinindia.in/events/...' },
    ],
    whatsapp: {
      name: 'event_alert_live', category: 'MARKETING',
      body: '(already created in MSG91, 26 Nov 2026)',
      values: ['first_name', 'event', 'date', 'place', 'link'],
      example: [],
    },
    email: {
      subject: '{event} on {date}',
      body: '{event} is on {date} at {place}.',
      cta: 'See Details', ctaLink: '{link}',
    },
    sms: null,
  },
  {
    id: 'app_invite', label: 'Get the dentistIN App', group: 'Announcements', kind: 'promo',
    hint: 'After the store launch.', fields: [
      { key: 'link', label: 'Download link', placeholder: 'https://play.google.com/store/apps/details?id=...' },
    ],
    whatsapp: {
      name: 'app_download_invite', category: 'MARKETING',
      body: 'Hi Dr. {{1}}, the dentistIN app is here. Run your clinic, see cases and get booking alerts on your phone.\n\nDownload it: {{2}}\n\n' + STOP,
      values: ['first_name', 'link'],
      example: ['Priya', 'https://play.google.com/store/apps/details?id=in.dentistin.app'],
    },
    email: {
      subject: 'The dentistIN app is here',
      body: 'Run your clinic, see cases and get booking alerts on your phone.',
      cta: 'Download the App', ctaLink: '{link}',
    },
    sms: null,
  },
  {
    id: 'invite_colleague', label: 'Invite a Colleague', group: 'Announcements', kind: 'promo',
    hint: 'Ask dentists to bring a colleague.', fields: [],
    whatsapp: {
      name: 'colleague_invite_nudge', category: 'MARKETING',
      body: 'Hi Dr. {{1}}, know a dentist who should be on dentistIN? Invite them from here and they join your network: {{2}}\n\n' + STOP,
      values: ['first_name', 'invite_link'],
      example: ['Priya', 'https://dentistinindia.in/invite'],
    },
    email: {
      subject: 'Know a dentist who should be on dentistIN?',
      body: 'Invite a colleague and they join your network on dentistIN. It is free for them.',
      cta: 'Invite a Colleague', ctaLink: '{invite_link}',
    },
    sms: null,
  },
  {
    id: 'festival', label: 'Festival Greeting', group: 'Announcements', kind: 'promo',
    hint: 'Diwali, New Year, Dentist’s Day.', fields: [
      { key: 'festival', label: 'Festival', placeholder: 'New Year' },
    ],
    whatsapp: {
      name: 'festival_greeting', category: 'MARKETING',
      body: 'Hi Dr. {{1}}, wishing you, your family and your clinic team a very happy {{2}} from all of us at dentistIN.\n\n' + STOP,
      values: ['first_name', 'festival'],
      example: ['Priya', 'New Year'],
    },
    email: {
      subject: 'Happy {festival} from dentistIN',
      body: 'Wishing you, your family and your clinic team a very happy {festival} from all of us at dentistIN.',
      cta: 'Open dentistIN', ctaLink: '{india_link}',
    },
    sms: null,
  },
  {
    id: 'free_text', label: 'Free-Text Note (Email Only)', group: 'Announcements', kind: 'promo',
    hint: 'Anything you type. Email only: WhatsApp and SMS need pre-approved text.', fields: [
      { key: 'subject', label: 'Subject', placeholder: 'A quick update from dentistIN' },
      { key: 'message', label: 'Message', placeholder: 'Type your message. You can use {first_name}, {city}, {pct}.', long: true },
      { key: 'link', label: 'Button link (optional)', placeholder: 'https://dentistinindia.in' },
    ],
    whatsapp: null,
    email: { subject: '{subject}', body: '{message}', cta: 'Open dentistIN', ctaLink: '{link}' },
    sms: null,
  },
]

export function templateById(id: string): MessageTemplate | null {
  return TEMPLATES.find(t => t.id === id) ?? null
}

// ── Audience ─────────────────────────────────────────────────────────────

export type SmartFilter = 'incomplete' | 'no_reg' | 'not_india' | 'quiet14'
export const SMART_LABEL: Record<SmartFilter, string> = {
  incomplete: 'Profile Under 100%',
  no_reg: 'No Registration Number',
  not_india: 'Not on India Site Yet',
  quiet14: 'Quiet 14+ Days',
}

export interface Audience {
  mode: 'one' | 'all' | 'selected' | 'filter'
  ids?: string[]
  cities?: string[]
  genders?: string[] // 'female' | 'male' | 'other' | 'unset'
  types?: DentistType[]
  smart?: SmartFilter[]
}

export interface DentistRow {
  id: string
  name: string | null
  clinic_name: string | null
  email: string | null
  phone: string | null
  whatsapp: string | null
  city: string | null
  gender: string | null
  account_type: string | null
  slug: string | null
  profile_photo: string | null
  mci_number: string | null
  maps_embed: string | null
  consultation_fee: number | string | null
  bio: string | null
  network_claimed_at: string | null
  email_reminders_opt_out: boolean | null
}

const DENTIST_COLS = 'id, name, clinic_name, email, phone, whatsapp, city, gender, account_type, slug, profile_photo, mci_number, maps_embed, consultation_fee, bio, network_claimed_at, email_reminders_opt_out'

/** All active dentists (paged past PostgREST's 1000-row cap). */
export async function loadActiveDentists(db: SupabaseClient): Promise<DentistRow[]> {
  const out: DentistRow[] = []
  for (let from = 0; from < 50000; from += 1000) {
    const { data, error } = await db.from('dentists').select(DENTIST_COLS)
      .eq('is_active', true).order('id').range(from, from + 999)
    if (error) throw new Error(error.message)
    out.push(...((data ?? []) as DentistRow[]))
    if (!data || data.length < 1000) break
  }
  return out
}

export function genderKey(g: string | null | undefined): string {
  const v = String(g || '').trim().toLowerCase()
  if (v === 'female' || v === 'male') return v
  if (!v || v === 'prefer not to say') return 'unset'
  return 'other'
}

async function quietIds(db: SupabaseClient): Promise<Set<string> | null> {
  // Seen in the last 14 days (dentist_presence, CEO admin SQL). Missing table → null (filter off).
  const since = new Date(Date.now() - 14 * 86400000).toISOString()
  const seen = new Set<string>()
  for (let from = 0; from < 50000; from += 1000) {
    const { data, error } = await db.from('dentist_presence').select('dentist_id')
      .gte('last_seen_at', since).range(from, from + 999)
    if (error) return null
    for (const r of (data ?? []) as Array<{ dentist_id: string }>) seen.add(r.dentist_id)
    if (!data || data.length < 1000) break
  }
  return seen
}

export async function resolveAudience(db: SupabaseClient, a: Audience, all?: DentistRow[]): Promise<DentistRow[]> {
  const rows = all ?? await loadActiveDentists(db)
  if (a.mode === 'all') return rows
  if (a.mode === 'one' || a.mode === 'selected') {
    const ids = new Set((a.ids ?? []).slice(0, a.mode === 'one' ? 1 : 5000))
    return rows.filter(d => ids.has(d.id))
  }
  const cities = new Set(a.cities ?? [])
  const genders = new Set(a.genders ?? [])
  const types = new Set(a.types ?? [])
  const smart = new Set(a.smart ?? [])
  const seen = smart.has('quiet14') ? await quietIds(db) : null
  return rows.filter(d => {
    if (cities.size && !cities.has(d.city || '')) return false
    if (genders.size && !genders.has(genderKey(d.gender))) return false
    if (types.size && !types.has(dentistTypeOf(d))) return false
    if (smart.has('incomplete') && setupPct(d) >= 100) return false
    if (smart.has('no_reg') && (d.mci_number || '').trim()) return false
    if (smart.has('not_india') && d.network_claimed_at) return false
    if (smart.has('quiet14') && seen && seen.has(d.id)) return false
    return true
  })
}

export function audienceLabel(a: Audience, count: number): string {
  if (a.mode === 'all') return `All dentists (${count})`
  if (a.mode === 'one') return 'One dentist'
  if (a.mode === 'selected') return `Selected group (${count})`
  const parts: string[] = []
  if (a.cities?.length) parts.push(a.cities.map(cityName).join(', '))
  if (a.genders?.length) parts.push(a.genders.map(g => g === 'unset' ? 'Gender not set' : g[0].toUpperCase() + g.slice(1)).join(', '))
  if (a.types?.length) parts.push(a.types.map(t => ({ practising: 'Practising', no_clinic: 'No Clinic Yet', student: 'Student' })[t]).join(', '))
  if (a.smart?.length) parts.push(a.smart.map(s => SMART_LABEL[s]).join(', '))
  return parts.length ? parts.join(' · ') : `All dentists (${count})`
}

// ── Per-dentist values ───────────────────────────────────────────────────

export function cityName(slug: string | null | undefined): string {
  if (slug && Object.prototype.hasOwnProperty.call(CITY_CONFIGS, slug)) return CITY_CONFIGS[slug as CitySlug].cityName
  return slug ? slug[0].toUpperCase() + slug.slice(1) : ''
}

function cityOrigin(slug: string | null | undefined): string {
  const s = (slug && Object.prototype.hasOwnProperty.call(CITY_CONFIGS, slug) ? slug : DEFAULT_CITY) as CitySlug
  return `https://${CITY_CONFIGS[s].domain}`
}

function firstName(name: string | null | undefined): string {
  const parts = String(name || '').replace(/^\s*dr\.?\s+/i, '').trim().split(/\s+/)
  return parts[0] || 'Doctor'
}

const MISSING_LABEL: Record<string, string> = {
  photo: 'profile photo', registration: 'registration number', location: 'clinic on Google Maps',
  fee: 'fee and treatments', about: 'about you',
}

export function dentistVars(d: DentistRow, fields: Record<string, string>, extra: { views30?: number } = {}): Record<string, string> {
  const origin = cityOrigin(d.city)
  const type = dentistTypeOf(d)
  const missing = setupSteps(d).filter(s => !s.done).map(s => MISSING_LABEL[s.key])
  const national = `https://${NATIONAL_HOST}`
  const base: Record<string, string> = {
    first_name: firstName(d.name),
    name: d.name || '',
    city: cityName(d.city),
    pct: String(setupPct(d)),
    missing: missing.length ? missing.join(', ') : 'nothing, it is complete',
    profile_link: type === 'practising' && d.slug ? `${origin}/dentist/${d.slug}` : `${national}/professional`,
    dashboard_link: type === 'practising' ? `${origin}/for-dentists/dashboard` : `${national}/professional`,
    india_link: national,
    invite_link: `${national}/invite`,
    views30: String(extra.views30 ?? 0),
  }
  const out = { ...base }
  for (const [k, v] of Object.entries(fields)) out[k] = render(String(v ?? ''), base)
  return out
}

export function render(text: string, vars: Record<string, string>): string {
  return text.replace(/\{([a-z0-9_]+)\}/g, (m, k) => (k in vars ? vars[k] : m))
}

// ── Channel availability ─────────────────────────────────────────────────

export interface TemplateSettings { template_id: string; whatsapp_live: boolean; sms_template_id: string | null }

export async function loadSettings(db: SupabaseClient): Promise<{ map: Record<string, TemplateSettings>; tablesReady: boolean }> {
  const { data, error } = await db.from('admin_message_template_settings').select('template_id, whatsapp_live, sms_template_id')
  if (error) return { map: {}, tablesReady: false }
  const map: Record<string, TemplateSettings> = {}
  for (const r of (data ?? []) as TemplateSettings[]) map[r.template_id] = r
  return { map, tablesReady: true }
}

export function channelStatus(t: MessageTemplate, s: TemplateSettings | undefined): Record<Channel, { ok: boolean; why: string }> {
  const wa = !t.whatsapp ? { ok: false, why: 'No WhatsApp version' }
    : !whatsAppEnabled() ? { ok: false, why: 'WHATSAPP_ENABLED is off in Vercel' }
    : !s?.whatsapp_live ? { ok: false, why: 'Waiting for Meta approval (tick Approved in Templates)' }
    : { ok: true, why: '' }
  const sms = !t.sms ? { ok: false, why: t.kind === 'promo' ? 'Not for announcements (DND)' : 'No SMS version' }
    : !s?.sms_template_id ? { ok: false, why: 'Awaiting DLT (add template id in Templates)' }
    : !process.env.MSG91_AUTH_KEY ? { ok: false, why: 'MSG91_AUTH_KEY missing' }
    : { ok: true, why: '' }
  const email = !process.env.RESEND_API_KEY ? { ok: false, why: 'RESEND_API_KEY missing' } : { ok: true, why: '' }
  return { whatsapp: wa, email, sms }
}

// ── Plan: who gets what, what is skipped ─────────────────────────────────

export interface PlannedRow { dentist: DentistRow; channel: Channel; to: string | null; skip: string | null }

export async function planSends(db: SupabaseClient, t: MessageTemplate, people: DentistRow[], channels: Channel[]): Promise<PlannedRow[]> {
  const plan: PlannedRow[] = []
  let optOut = new Set<string>()
  let recentPromo = new Set<string>()
  if (channels.includes('whatsapp') && t.kind === 'promo') {
    const { data } = await db.from('whatsapp_opt_outs').select('phone10').limit(10000)
    optOut = new Set(((data ?? []) as Array<{ phone10: string }>).map(r => r.phone10))
    const since = new Date(Date.now() - 7 * 86400000).toISOString()
    const { data: recent } = await db.from('admin_message_recipients')
      .select('dentist_id, admin_message_campaigns!inner(kind, is_test)')
      .eq('channel', 'whatsapp').in('status', ['sent', 'delivered', 'read']).gte('sent_at', since)
      .eq('admin_message_campaigns.kind', 'promo').eq('admin_message_campaigns.is_test', false)
      .limit(10000)
    recentPromo = new Set(((recent ?? []) as Array<{ dentist_id: string | null }>).map(r => r.dentist_id || ''))
  }
  const seenTo = new Set<string>()
  for (const d of people) {
    for (const ch of channels) {
      let to: string | null = null
      let skip: string | null = null
      if (ch === 'email') {
        to = (d.email || '').trim().toLowerCase() || null
        if (!to || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) skip = 'No valid email'
        else if (t.kind === 'promo' && d.email_reminders_opt_out) skip = 'Unsubscribed from emails'
      } else {
        to = toWhatsAppNumber(d.whatsapp || d.phone)
        if (!to) skip = 'No valid mobile number'
        else if (ch === 'whatsapp' && t.kind === 'promo' && optOut.has(to.slice(2))) skip = 'Replied STOP on WhatsApp'
        else if (ch === 'whatsapp' && t.kind === 'promo' && recentPromo.has(d.id)) skip = 'Got a promo WhatsApp this week'
      }
      // Two dentist rows sharing one email/number get one message.
      if (!skip && to) {
        const key = `${ch}:${to}`
        if (seenTo.has(key)) skip = 'Duplicate contact'
        seenTo.add(key)
      }
      plan.push({ dentist: d, channel: ch, to, skip })
    }
  }
  return plan
}

export function costOf(t: MessageTemplate, plan: PlannedRow[]): number {
  let c = 0
  for (const p of plan) {
    if (p.skip) continue
    if (p.channel === 'whatsapp') c += t.kind === 'promo' ? COST_PER.whatsapp_promo : COST_PER.whatsapp_account
    else if (p.channel === 'sms') c += COST_PER.sms
  }
  return Math.round(c * 100) / 100
}

/** Rendered text per channel for one dentist (preview + email send). */
export function renderFor(t: MessageTemplate, vars: Record<string, string>) {
  const wa = t.whatsapp && t.whatsapp.body.includes('{{1}}')
    ? t.whatsapp.body.replace(/\{\{(\d+)\}\}/g, (_m, n) => vars[t.whatsapp!.values[Number(n) - 1]] ?? '')
    : t.whatsapp ? `${t.whatsapp.name}: ${t.whatsapp.values.map(k => vars[k] ?? '').join(' | ')}` : null
  let sms: string | null = null
  if (t.sms) {
    let i = 0
    sms = t.sms.text.replace(/\{#var#\}/g, () => vars[t.sms!.values[i++]] ?? '')
  }
  return {
    whatsapp: wa,
    email: { subject: render(t.email.subject, vars), body: render(t.email.body, vars), cta: render(t.email.cta, vars), ctaLink: render(t.email.ctaLink, vars) },
    sms,
  }
}

// ── Quiet hours ──────────────────────────────────────────────────────────

/** Now if it's 9 AM-9 PM IST, else the next 9 AM IST. */
export function nextSendWindow(from = new Date()): Date {
  const IST = 5.5 * 3600000
  const ist = new Date(from.getTime() + IST)
  const h = ist.getUTCHours()
  if (h >= 9 && h < 21) return from
  const nine = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), 9, 0, 0) - IST)
  return h >= 21 ? new Date(nine.getTime() + 86400000) : nine
}

// ── Sending ──────────────────────────────────────────────────────────────

const resend = new Resend(process.env.RESEND_API_KEY)

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

function linkify(s: string): string {
  return s.replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}" style="color:#1877F2">${u}</a>`)
}

export async function sendTemplateEmail(p: {
  to: string; city: string | null; subject: string; body: string; firstName: string
  cta: string; ctaLink: string; unsubscribeUrl: string | null
}) {
  const origin = cityOrigin(p.city)
  const link = /^https?:\/\//.test(p.ctaLink) ? p.ctaLink : ''
  const html = `
  <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #0F172A;">
    <div style="background: #1877F2; padding: 20px; border-radius: 10px 10px 0 0;">
      <div style="color: #fff; font-size: 20px; font-weight: 800;">dentist<span style="color: #EF8232;">IN</span></div>
    </div>
    <div style="background: #fff; padding: 28px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 10px 10px;">
      <p style="font-size: 15px; margin: 0 0 14px;">Hi Dr. ${esc(p.firstName)},</p>
      <div style="font-size: 15px; line-height: 1.7; color: #334155;">${linkify(esc(p.body)).replace(/\n/g, '<br/>')}</div>
      ${link ? `<div style="margin-top: 24px; text-align: center;"><a href="${esc(link)}" style="display: inline-block; background: #1877F2; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 14px;">${esc(p.cta)}</a></div>` : ''}
      <p style="color: #64748b; font-size: 12px; text-align: center; margin: 26px 0 0; line-height: 1.6;">
        dentistIN · Dentaura Prime LLP · <a href="${origin}" style="color: #64748b;">${origin.replace('https://', '')}</a>
        ${p.unsubscribeUrl ? `<br/><a href="${esc(p.unsubscribeUrl)}" style="color: #64748b;">Unsubscribe from announcements</a>` : ''}
      </p>
    </div>
  </div>`
  const headers: Record<string, string> = {}
  if (p.unsubscribeUrl) headers['List-Unsubscribe'] = `<${p.unsubscribeUrl}>`
  const r = await resend.emails.send({ from: getCityFrom(p.city), to: p.to, subject: p.subject, html, headers })
  if (r.error) throw new Error(r.error.message || 'Resend error')
  return r.data?.id ?? null
}

interface QueueRow {
  id: number
  campaign_id: string
  dentist_id: string | null
  channel: Channel
  to_address: string
  vars: Record<string, string>
}

interface CampaignRow { id: string; template_id: string; kind: Kind; status: string; is_test: boolean }

async function sendOne(db: SupabaseClient, c: CampaignRow, t: MessageTemplate, s: TemplateSettings | undefined, r: QueueRow, city: string | null) {
  const vars = r.vars || {}
  try {
    if (r.channel === 'whatsapp') {
      if (!t.whatsapp) throw new Error('No WhatsApp version')
      const res = await sendWhatsAppTemplate(r.to_address, t.whatsapp.name as WhatsAppTemplate, t.whatsapp.values.map(k => vars[k] ?? ''))
      if (!res.success) throw new Error(res.error)
      return { status: 'sent', provider_id: requestIdFrom(res.response), error: null }
    }
    if (r.channel === 'sms') {
      if (!t.sms || !s?.sms_template_id) throw new Error('SMS template id missing')
      const res = await sendSMS(r.to_address, s.sms_template_id, t.sms.values.map(k => vars[k] ?? ''))
      if (!res.success) throw new Error(res.error)
      return { status: 'sent', provider_id: null, error: null }
    }
    const txt = renderFor(t, vars)
    const unsub = c.kind === 'promo' && r.dentist_id
      ? `${cityOrigin(city)}/api/email/unsubscribe?id=${encodeURIComponent(r.dentist_id)}` : null
    const id = await sendTemplateEmail({
      to: r.to_address, city, subject: txt.email.subject, body: txt.email.body,
      firstName: vars.first_name || 'Doctor', cta: txt.email.cta, ctaLink: txt.email.ctaLink, unsubscribeUrl: unsub,
    })
    return { status: 'sent', provider_id: id, error: null }
  } catch (err) {
    return { status: 'failed', provider_id: null, error: (err instanceof Error ? err.message : String(err)).slice(0, 500) }
  }
}

/**
 * Sends queued rows until the time budget runs out. Safe to run from
 * several places at once: each batch is claimed (queued → sending) first.
 */
export async function processQueue(db: SupabaseClient, opts: { campaignId?: string; budgetMs?: number } = {}) {
  const started = Date.now()
  const budget = opts.budgetMs ?? 40000
  const { map: settings } = await loadSettings(db)
  let sent = 0, failed = 0
  // Rows stuck in 'sending' for 10+ minutes (a timed-out run) go back to the queue.
  await db.from('admin_message_recipients').update({ status: 'queued' })
    .eq('status', 'sending').lt('updated_at', new Date(Date.now() - 10 * 60000).toISOString())
    .then(() => {}, () => {})

  while (Date.now() - started < budget) {
    let cq = db.from('admin_message_campaigns').select('id, template_id, kind, status, is_test')
      .in('status', ['queued', 'sending']).lte('send_after', new Date().toISOString())
      .order('created_at').limit(5)
    if (opts.campaignId) cq = cq.eq('id', opts.campaignId)
    const { data: camps, error } = await cq
    if (error || !camps?.length) break
    let didWork = false
    for (const c of camps as CampaignRow[]) {
      const t = templateById(c.template_id)
      if (!t) continue
      const { data: batch } = await db.from('admin_message_recipients')
        .select('id, campaign_id, dentist_id, channel, to_address, vars')
        .eq('campaign_id', c.id).eq('status', 'queued').order('id').limit(20)
      const rows = (batch ?? []) as QueueRow[]
      if (!rows.length) {
        const { count } = await db.from('admin_message_recipients').select('id', { count: 'exact', head: true })
          .eq('campaign_id', c.id).in('status', ['queued', 'sending'])
        if (!count) {
          await db.from('admin_message_campaigns').update({ status: 'done', finished_at: new Date().toISOString() })
            .eq('id', c.id).in('status', ['queued', 'sending'])
        }
        continue
      }
      const { data: claimed } = await db.from('admin_message_recipients')
        .update({ status: 'sending', updated_at: new Date().toISOString() })
        .in('id', rows.map(r => r.id)).eq('status', 'queued').select('id')
      const claimedIds = new Set(((claimed ?? []) as Array<{ id: number }>).map(r => r.id))
      const mine = rows.filter(r => claimedIds.has(r.id))
      if (!mine.length) continue
      didWork = true
      if (c.status === 'queued') await db.from('admin_message_campaigns').update({ status: 'sending' }).eq('id', c.id).eq('status', 'queued')
      // City for email branding.
      const ids = Array.from(new Set(mine.map(r => r.dentist_id).filter(Boolean))) as string[]
      const cityById: Record<string, string | null> = {}
      if (ids.length) {
        const { data: ds } = await db.from('dentists').select('id, city').in('id', ids)
        for (const d of (ds ?? []) as Array<{ id: string; city: string | null }>) cityById[d.id] = d.city
      }
      // 10 at a time, then a short pause: ~10-20 a second, gentle on Meta's spam checks and Resend's rate limit.
      for (let i = 0; i < mine.length; i += 10) {
        const chunk = mine.slice(i, i + 10)
        const results = await Promise.all(chunk.map(r => sendOne(db, c, t, settings[t.id], r, r.dentist_id ? cityById[r.dentist_id] ?? null : null)))
        const now = new Date().toISOString()
        await Promise.all(chunk.map((r, j) => db.from('admin_message_recipients').update({
          status: results[j].status, provider_id: results[j].provider_id, error: results[j].error,
          sent_at: results[j].status === 'sent' ? now : null, updated_at: now,
        }).eq('id', r.id)))
        for (const x of results) { if (x.status === 'sent') sent++; else failed++ }
        await new Promise(res => setTimeout(res, 700))
      }
    }
    if (!didWork) break
  }
  return { sent, failed }
}

/** Counts per status for a list of campaigns (for the log). */
export async function campaignCounts(db: SupabaseClient, ids: string[]) {
  const out: Record<string, Record<string, Record<string, number>>> = {}
  if (!ids.length) return out
  for (let from = 0; from < 200000; from += 1000) {
    const { data, error } = await db.from('admin_message_recipients').select('campaign_id, channel, status')
      .in('campaign_id', ids).order('id').range(from, from + 999)
    if (error) break
    for (const r of (data ?? []) as Array<{ campaign_id: string; channel: string; status: string }>) {
      out[r.campaign_id] ??= {}
      out[r.campaign_id][r.channel] ??= {}
      out[r.campaign_id][r.channel][r.status] = (out[r.campaign_id][r.channel][r.status] ?? 0) + 1
    }
    if (!data || data.length < 1000) break
  }
  return out
}

/** Test sends: admin's own mobile → "91XXXXXXXXXX" (or null). */
export function toCleanPhoneForTest(phone: string): string | null {
  return toWhatsAppNumber(phone)
}
