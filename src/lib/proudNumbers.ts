// Milestones part 3: numbers a dentist is proud of (6 Dec 2026), like
// "300 aligner cases" or "10 implants in one day". Shown to signed-in
// dentists only (never to patients or on city sites, because of Dental
// Council advertising rules), with no public status card.
// Self-Declared = the number they typed. Verified = we count the approved
// cases they posted on DentistIn in the matching specialty.
// Safe to import from client components (no server code here).

export interface ProudTreatment {
  key: string
  label: string
  /** Plural noun for the title: "300 implants placed". */
  noun: string
  /** Case specialty we can count for a Verified number; null = can't verify. */
  specialty: string | null
}

export const PROUD_TREATMENTS: ProudTreatment[] = [
  { key: 'implants', label: 'Implants', noun: 'implants placed', specialty: 'implants' },
  { key: 'aligners', label: 'Aligner Cases', noun: 'aligner cases', specialty: 'orthodontics' },
  { key: 'braces', label: 'Braces Cases', noun: 'braces cases', specialty: 'orthodontics' },
  { key: 'rct', label: 'Root Canals', noun: 'root canals', specialty: 'endodontics' },
  { key: 'full_mouth', label: 'Full Mouth Rehab', noun: 'full mouth rehab cases', specialty: 'full-mouth' },
  { key: 'smile', label: 'Smile Makeovers', noun: 'smile makeovers', specialty: 'cosmetic' },
  { key: 'crowns', label: 'Crowns And Bridges', noun: 'crowns and bridges', specialty: 'prosthodontics' },
  { key: 'dentures', label: 'Dentures', noun: 'dentures', specialty: 'prosthodontics' },
  { key: 'surgery', label: 'Surgical Extractions', noun: 'surgical extractions', specialty: 'oral-surgery' },
  { key: 'kids', label: 'Kids Treated', noun: 'kids treated', specialty: 'pediatric' },
  { key: 'other', label: 'Something Else', noun: '', specialty: null },
]

export type ProudPeriod = 'all' | 'year' | 'month' | 'day'
export const PROUD_PERIODS: Array<{ key: ProudPeriod; label: string }> = [
  { key: 'all', label: 'All Time' },
  { key: 'year', label: 'This Year' },
  { key: 'month', label: 'This Month' },
  { key: 'day', label: 'In One Day' },
]

export const PROUD_MAX = 100000
export const PROUD_OTHER_MAX = 40

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Title for the post, e.g. "300 aligner cases in 2026". Null if incomplete. */
export function proudTitle(key: string, n: number, period: ProudPeriod, on: string, other = ''): string | null {
  const t = PROUD_TREATMENTS.find(x => x.key === key)
  if (!t || !Number.isInteger(n) || n < 1 || n > PROUD_MAX) return null
  const noun = key === 'other' ? other.replace(/\s+/g, ' ').trim().slice(0, PROUD_OTHER_MAX) : t.noun
  if (!noun) return null
  const when = period === 'year' ? ` in ${on.slice(0, 4)}`
    : period === 'month' ? ` in ${MONTHS[Number(on.slice(5, 7)) - 1]} ${on.slice(0, 4)}`
    : period === 'day' ? ' in one day' : ''
  return `${n.toLocaleString('en-IN')} ${noun}${when}`
}

/** Title for a Verified number: what we counted on DentistIn. */
export function verifiedTitle(key: string, n: number, period: ProudPeriod, on: string): string | null {
  const t = PROUD_TREATMENTS.find(x => x.key === key)
  if (!t?.specialty || n < 1) return null
  const label = t.specialty === 'orthodontics' ? 'orthodontic' : t.specialty === 'full-mouth' ? 'full mouth rehab' : t.specialty === 'oral-surgery' ? 'oral surgery' : t.specialty === 'pediatric' ? 'kids dentistry' : t.specialty === 'endodontics' ? 'root canal' : t.specialty === 'cosmetic' ? 'smile makeover' : t.specialty === 'prosthodontics' ? 'prosthodontic' : 'implant'
  const when = period === 'year' ? ` in ${on.slice(0, 4)}` : period === 'month' ? ` in ${MONTHS[Number(on.slice(5, 7)) - 1]} ${on.slice(0, 4)}` : ''
  return `${n.toLocaleString('en-IN')} ${label} case${n === 1 ? '' : 's'} shared with colleagues${when}`
}

/** The big number at the start of a number milestone's title ("1,200 …" → "1,200"). */
export function leadingNumber(title: string): string | null {
  const m = title.match(/^([\d,]+)\s/)
  return m ? m[1] : null
}
