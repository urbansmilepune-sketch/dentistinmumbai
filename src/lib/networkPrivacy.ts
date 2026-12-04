// What Others See (4 Dec 2026): what other dentists see on a dentist's
// DentistIn profile (the app and dentistinindia.in/professional/<slug>).
// Stored in dentists.network_privacy (jsonb). Missing keys use DEFAULTS, so
// a dentist who never opened the screen gets the safe defaults: phone and
// fees hidden, everything else shown, every dentist can message.
//
// Name and Registration Checked are always shown. Patient city sites
// (dentistinpune.in etc.) never read this: patients still see phone, fees
// and timings so they can book.

export type MessageRule = 'all' | 'follow' | 'none'
export type NetworkPrivacy = {
  photo: boolean
  clinic: boolean
  experience: boolean
  phone: boolean
  fees: boolean
  timings: boolean
  cases: boolean
  posts: boolean
  counts: boolean
  message: MessageRule
}

export const PRIVACY_DEFAULTS: NetworkPrivacy = {
  photo: true, clinic: true, experience: true, phone: false, fees: false,
  timings: true, cases: true, posts: true, counts: true, message: 'all',
}

export const PRIVACY_SWITCHES = ['photo', 'clinic', 'experience', 'phone', 'fees', 'timings', 'cases', 'posts', 'counts'] as const
export type PrivacySwitch = typeof PRIVACY_SWITCHES[number]

export function readPrivacy(raw: unknown): NetworkPrivacy {
  const p: NetworkPrivacy = { ...PRIVACY_DEFAULTS }
  if (!raw || typeof raw !== 'object') return p
  const r = raw as Record<string, unknown>
  for (const k of PRIVACY_SWITCHES) if (typeof r[k] === 'boolean') p[k] = r[k] as boolean
  if (r.message === 'all' || r.message === 'follow' || r.message === 'none') p.message = r.message
  return p
}

/** The photo other dentists see: null when the dentist turned Profile Photo off. */
export function shownPhoto(d: { profile_photo?: string | null; network_privacy?: unknown } | null | undefined): string | null {
  if (!d?.profile_photo) return null
  return readPrivacy(d.network_privacy).photo ? d.profile_photo : null
}

/** Can `senderFollowedByRecipient` start a new chat under this rule? */
export function messageAllowed(rule: MessageRule, recipientFollowsSender: boolean): boolean {
  return rule === 'all' || (rule === 'follow' && recipientFollowsSender)
}

export const MESSAGE_RULE_NOTE: Record<MessageRule, string> = {
  all: '',
  follow: 'Only dentists they follow can message them.',
  none: 'This dentist isn’t taking new messages.',
}

const DAYS: Array<[string, string]> = [['mon', 'Mon'], ['tue', 'Tue'], ['wed', 'Wed'], ['thu', 'Thu'], ['fri', 'Fri'], ['sat', 'Sat'], ['sun', 'Sun']]
function t12(hhmm?: string): string {
  if (!hhmm) return ''
  const [h, m = '00'] = hhmm.split(':'); const n = parseInt(h, 10)
  if (!Number.isFinite(n)) return ''
  const mm = m !== '00' ? `:${m}` : ''
  return `${n % 12 === 0 ? 12 : n % 12}${mm} ${n >= 12 ? 'PM' : 'AM'}`
}

/** working_hours jsonb → short lines like "Mon to Sat, 9 AM to 9:30 PM" and "Sun closed". */
export function timingLines(wh: unknown): string[] {
  if (!wh || typeof wh !== 'object') return []
  const w = wh as Record<string, { is_open?: boolean; open_time?: string; close_time?: string } | undefined>
  const slot = (k: string) => {
    const d = w[k]
    if (!d?.is_open) return 'closed'
    const o = t12(d.open_time), c = t12(d.close_time)
    return o && c ? `${o} to ${c}` : 'open'
  }
  if (!DAYS.some(([k]) => w[k]?.is_open)) return []
  const groups: Array<{ from: string; to: string; slot: string }> = []
  for (const [k, label] of DAYS) {
    const s = slot(k), last = groups[groups.length - 1]
    if (last && last.slot === s) last.to = label
    else groups.push({ from: label, to: label, slot: s })
  }
  return groups.map(g => `${g.from === g.to ? g.from : `${g.from} to ${g.to}`}${g.slot === 'closed' ? ' closed' : g.slot === 'open' ? ' open' : `, ${g.slot}`}`).slice(0, 4)
}
