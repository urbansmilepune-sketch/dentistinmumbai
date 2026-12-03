// Quiet trust lines for patient-facing profiles (3 Dec 2026).
//
// Small, true facts shown under a dentist's name on the city site:
//   - registration checked (from dentists.verified_at, see verification.ts)
//   - shares cases with other dentists (approved cases on dentistinindia.in)
//   - visits N clinics as a consultant (accepted consultant requests)
// A line shows only when it is true. Nothing ever shows "0" or "not
// verified". Counts only; no case content or clinic names leave the server.
//
// Uses the service client because cases and consultant tables are not
// readable by the anonymous client. Every query fails soft (missing table
// before its SQL runs, network error) and the line is simply left out.
import { unstable_cache } from 'next/cache'
import { adminDb } from '@/lib/national'

export interface TrustFacts {
  casesShared: number
  consultantClinics: number
  consultantSpecialty: string | null
}

const SPECIALTY_WORD: Record<string, string> = {
  endodontics: 'root canal',
  implants: 'implant',
  orthodontics: 'braces',
  'oral-surgery': 'oral surgery',
  periodontics: 'gum',
  pediatric: "children's dentistry",
}

async function loadTrustFacts(dentistId: string): Promise<TrustFacts> {
  const facts: TrustFacts = { casesShared: 0, consultantClinics: 0, consultantSpecialty: null }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return facts
  const db = adminDb()
  const [cases, links, profile] = await Promise.all([
    db.from('cases').select('id', { count: 'exact', head: true }).eq('dentist_id', dentistId).eq('status', 'approved'),
    db.from('consultant_links').select('gp_id', { count: 'exact', head: true }).eq('consultant_id', dentistId).gt('visits', 0),
    db.from('consultant_profiles').select('specialties, paused').eq('dentist_id', dentistId).maybeSingle(),
  ]).catch(() => [null, null, null] as const)
  if (cases && !cases.error) facts.casesShared = cases.count ?? 0
  if (links && !links.error) facts.consultantClinics = links.count ?? 0
  const p = profile && !profile.error ? (profile.data as { specialties?: string[]; paused?: boolean } | null) : null
  if (p && Array.isArray(p.specialties) && p.specialties.length > 0) {
    facts.consultantSpecialty = SPECIALTY_WORD[p.specialties[0]] || null
  }
  return facts
}

export const getTrustFacts = unstable_cache(
  async (dentistId: string) => loadTrustFacts(dentistId),
  ['dentist-trust-facts'],
  { revalidate: 3600, tags: ['dentist-profile'] },
)

export interface TrustLine { key: string; text: string }

/** Lines in display order. Empty array = show nothing. */
export function trustLines(p: {
  councilChecked: boolean
  council: string
  facts: TrustFacts
  pronoun: 'his' | 'her' | 'their'
}): TrustLine[] {
  const out: TrustLine[] = []
  if (p.councilChecked) out.push({ key: 'reg', text: `Registration checked, ${p.council}` })
  if (p.facts.casesShared > 0) out.push({ key: 'cases', text: `Shares ${p.pronoun} cases with other dentists` })
  const n = p.facts.consultantClinics
  if (n > 0) {
    const what = p.facts.consultantSpecialty ? `${p.facts.consultantSpecialty} consultant` : 'consultant'
    out.push({ key: 'consultant', text: `Visits ${n} ${n === 1 ? 'clinic' : 'clinics'} as a ${what}` })
  }
  return out
}
