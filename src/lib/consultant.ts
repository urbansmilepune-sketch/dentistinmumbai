// No Clinic Yet dentists on patient city sites (Ashish, 9 Dec 2026, approved
// mockup GJ73Uyk8M89v2nmkBnwBtC artboard 4). Reverses the 3 Dec "network only"
// rule for no-clinic dentists. Students stay off patient sites.
//
// The database trigger still pins their `city` to 'no-clinic', so nothing that
// filters on city (homepage, area and treatment pages, fee lists, counts,
// booking) picks them up by accident. They are added on purpose in two places
// only:
//   - the city /dentists list: a "Consultant Dentists" section after the
//     clinic results (page 1, no filters that need a clinic);
//   - their own /dentist/<slug> page on that city site, in consultant mode
//     (tag, Send Enquiry; no Book button, fees, map or hours).
// Their city site is the town they typed at sign-up (dentists.student_place),
// when it names a city that has a site. Other towns: dentistinindia.in only.

import { CITY_CONFIGS, CATCH_ALL_CITY, type CitySlug } from '@/config/cities'

export const CONSULTANT_TAG = 'Consultant Dentist · No Own Clinic'
export const CONSULTANT_NOTE = 'Sees patients at partner clinics as a visiting consultant. No online booking.'

// Other spellings people type for a city that has a site.
const ALIASES: Partial<Record<CitySlug, string[]>> = {
  bangalore: ['bengaluru', 'banglore', 'bangaluru'],
  mumbai: ['bombay'],
  mysore: ['mysuru'],
  mangalore: ['mangaluru'],
  gurugram: ['gurgaon'],
  thiruvananthapuram: ['trivandrum'],
  sambhajinagar: ['aurangabad', 'chhatrapati sambhajinagar'],
  kolkata: ['calcutta'],
  chennai: ['madras'],
  visakhapatnam: ['vizag'],
  kochi: ['cochin', 'ernakulam'],
  vadodara: ['baroda'],
  kozhikode: ['calicut'],
  tiruchirappalli: ['tiruchi'],
  navimumbai: ['navi mumbai'],
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()

function namesFor(slug: CitySlug): string[] {
  return [norm(CITY_CONFIGS[slug].cityName), slug, ...(ALIASES[slug] || [])].map(norm)
}

/** City site slug for a typed town ("Bangalore", "Bengaluru, Karnataka"), or null. */
export function consultantCitySlug(place: string | null | undefined): CitySlug | null {
  if (!place) return null
  const first = norm(place.split(/[,(/]/)[0] || '')
  if (!first) return null
  for (const slug of Object.keys(CITY_CONFIGS) as CitySlug[]) {
    if (slug === CATCH_ALL_CITY) continue
    if (namesFor(slug).includes(first)) return slug
  }
  return null
}

/** A no-clinic dentist who shows on a patient city site. */
export function isConsultant(d: { account_type?: string | null } | null | undefined): boolean {
  return d?.account_type === 'no_clinic'
}

/**
 * PostgREST or() filter that finds no-clinic rows whose student_place may be
 * this city. Prefix match, so callers must re-check with consultantCitySlug.
 */
export function consultantPlaceFilter(slug: CitySlug): string {
  const names = [CITY_CONFIGS[slug].cityName, ...(ALIASES[slug] || [])]
  return names.map(n => `student_place.ilike.${JSON.stringify(`${n}*`)}`).join(',')
}

/** Google indexes a consultant's page only once Photo and About You are done. */
export function isIndexableConsultant(d: { profile_photo?: string | null; bio?: string | null; professional_bio?: string | null }): boolean {
  const about = [d.bio, d.professional_bio].some(b => !!(b && b.trim().length >= 50))
  return !!d.profile_photo && about
}
