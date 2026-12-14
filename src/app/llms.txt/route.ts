// /llms.txt (Dec 2026 SEO/AEO pass): a short plain-text map of each site for
// AI assistants (ChatGPT, Claude, Perplexity), per the llmstxt.org format.
// Host-aware like robots.ts and sitemap.ts: city sites list their treatment
// and area pages; dentistinindia.in describes the national dentist network.
// Opening cities (fewer than 5 dentists) are kept out of search, so they 404.
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import {
  getCityByDomain, cityOrigin, cityBrandName, cityBrandTld, isNationalHost,
  NATIONAL_ORIGIN, LIVE_CITY_CONFIGS,
} from '@/config/cities'
import { COMPANY, COMPANY_ADDRESS_ONE_LINE } from '@/config/company'
import { getOpeningState } from '@/lib/cityOpening'

export const dynamic = 'force-dynamic'

function textResponse(body: string) {
  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=86400, stale-while-revalidate=86400',
    },
  })
}

// These two domains 308 to dentistinmumbai.in (next.config.ts redirects),
// so they aren't separate sites to list.
const REDIRECTED_TO_MUMBAI = new Set(['dentistinthane.com', 'dentistinnavimumbai.in'])

const company = `Run by ${COMPANY.legalName}, ${COMPANY_ADDRESS_ONE_LINE}. Contact: ${COMPANY.email}, ${COMPANY.phoneDisplay}.`

export async function GET() {
  const h = await headers()
  const host = h.get('x-forwarded-host') || h.get('host')

  if (isNationalHost(host)) {
    const cities = LIVE_CITY_CONFIGS.filter(c => !REDIRECTED_TO_MUMBAI.has(c.domain)).map(c => `- [Dentists in ${c.cityName}](${cityOrigin(c)}): find and book a dentist in ${c.cityName}`).join('\n')
    return textResponse(`# DentistIn India

> DentistIn India (dentistinindia.in) is a professional network for dentists in India. Dentists share clinical cases, follow colleagues, ask for second opinions and find events, courses and jobs. Patients find and book a dentist on the city sites listed below. ${company}

## For dentists
- [Clinical cases](${NATIONAL_ORIGIN}/cases): cases shared by Indian dentists, with photos and treatment notes
- [Experts](${NATIONAL_ORIGIN}/experts): dentist profiles by specialty
- [Insights](${NATIONAL_ORIGIN}/insights): short clinical and practice insights from dentists
- [Articles](${NATIONAL_ORIGIN}/articles): articles written by dentists
- [Events and courses](${NATIONAL_ORIGIN}/events): dental CDE events, conferences and courses
- [Jobs](${NATIONAL_ORIGIN}/jobs): jobs for dentists and dental students

## About
- [About DentistIn India](${NATIONAL_ORIGIN}/about): who runs it and how dentists are checked
- [Contact](${NATIONAL_ORIGIN}/contact)

## City sites (for patients)
${cities}
`)
  }

  const city = getCityByDomain(host)
  const { inOpeningPhase } = await getOpeningState(city)
  if (inOpeningPhase) return new Response('Not found', { status: 404 })

  const origin = cityOrigin(city)
  const brand = `${cityBrandName(city)}${cityBrandTld(city)}`
  const supabase = await createClient()
  const [{ data: treatments }, { data: areas }] = await Promise.all([
    supabase.from('treatments').select('name, slug').order('sort_order'),
    supabase.from('areas').select('name, slug').eq('is_active', true).eq('city', city.citySlug).order('name').limit(200),
  ])
  const tList = (treatments || []).map(t => `- [${t.name} in ${city.cityName}](${origin}/treatment/${t.slug}): dentists offering ${t.name.toLowerCase()} and their published starting fees`).join('\n')
  const aList = (areas || []).map(a => `- [Dentists in ${a.name}](${origin}/area/${a.slug})`).join('\n')

  return textResponse(`# ${brand}

> ${brand} is a free directory of dentists in ${city.cityName}. Each dentist profile shows the clinic address, map, phone, timings, treatments with starting fees where the dentist has published them, and the State Dental Council registration number. Patients can book an appointment free. ${company}

## Main pages
- [All dentists in ${city.cityName}](${origin}/dentists)
- [About ${brand}](${origin}/about): who runs it and how dentists are checked
- [Contact](${origin}/contact)

## Treatments
${tList}

## Areas
${aList}

## Network
- [DentistIn India](${NATIONAL_ORIGIN}): the national network of dentists behind all DentistIn city sites
`)
}
