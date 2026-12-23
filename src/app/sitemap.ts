import { MetadataRoute } from 'next'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { getCityByDomain, cityOrigin, isNationalHost, NATIONAL_ORIGIN, CATCH_ALL_CITY, citySlugsServedBy } from '@/config/cities'
import { getCityAreaDentistCounts, getAreaTreatmentCompleteCounts } from '@/lib/cache/public-pages'
import { isIndexableProfile } from '@/lib/profileCompletion'
import { consultantCitySlug, consultantPlaceFilter, isIndexableConsultant } from '@/lib/consultant'
import { getCityArticles } from '@/lib/publicArticles'
import { getOpeningState } from '@/lib/cityOpening'
import { SPECIALTIES } from '@/lib/dentalSpecialties'
import { caseSlug } from '@/lib/caseSlug'
import { adminDb } from '@/lib/national'
import { isIndexableNationalProfile } from '@/lib/expertProfile'
import { isIndexableCase } from '@/lib/caseSummary'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const h = await headers()
  const host = h.get('x-forwarded-host') || h.get('host')
  const supabase = await createClient()

  // National parent. Lists only dentistinindia.in URLs: a sitemap may only
  // contain URLs on its own host, and the city-domain homes we used to list
  // here made Search Console report "URL not allowed" for each one. The city
  // sites are still linked from /cities and the footer as normal links, and
  // each city domain serves its own /sitemap.xml.
  if (isNationalHost(host)) {
    const now = new Date()
    const nationalPages: MetadataRoute.Sitemap = [
      { url: NATIONAL_ORIGIN,                       changeFrequency: 'daily',   priority: 1.0 },
      { url: `${NATIONAL_ORIGIN}/cities`,           changeFrequency: 'weekly',  priority: 0.9 },
      // /cases is the public case library again (indexable since 26 Nov
      // 2026); approved cases are also listed below by their readable slug.
      { url: `${NATIONAL_ORIGIN}/cases`,            changeFrequency: 'daily',   priority: 0.9 },
      { url: `${NATIONAL_ORIGIN}/insights`,         changeFrequency: 'daily',   priority: 0.9 },
      { url: `${NATIONAL_ORIGIN}/dental-tourism`,   changeFrequency: 'monthly', priority: 0.85 },
      { url: `${NATIONAL_ORIGIN}/for-dentists`,     changeFrequency: 'weekly',  priority: 0.85 },
      { url: `${NATIONAL_ORIGIN}/about`,            changeFrequency: 'monthly', priority: 0.6 },
      { url: `${NATIONAL_ORIGIN}/events`,           changeFrequency: 'daily',   priority: 0.85 },
      { url: `${NATIONAL_ORIGIN}/events?k=course`,  changeFrequency: 'daily',   priority: 0.8 },
      ...SPECIALTIES.map(s => ({ url: `${NATIONAL_ORIGIN}/experts?t=${s.slug}`, changeFrequency: 'weekly' as const, priority: 0.8 })),
    ]
    // Approved case + professional-profile URLs — fetched via the
    // user-bound client; case_photos RLS doesn't gate the cases.id read.
    // Approved cases only (their public summary is indexable since
    // 26 Nov 2026); pending, rejected and drafts never appear. Service role
    // so the dentist city join isn't hidden by RLS; only approved rows read.
    const { data: approvedCases, error: casesErr } = await adminDb()
      .from('cases')
      .select('id, title, description, specialty, created_at, dentist_id, dentists!dentist_id(city)')
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(1000)
    if (casesErr) console.error('[sitemap] approved cases query failed', casesErr)
    const casesByDentist = new Map<string, number>()
    for (const c of (approvedCases || []) as any[]) casesByDentist.set(c.dentist_id, (casesByDentist.get(c.dentist_id) || 0) + 1)
    const { data: activeDentists } = await supabase.from('dentists').select('id, slug, city, bio, professional_bio').eq('is_active', true).limit(5000)
    // Students' profiles are noindex (3 Dec 2026): leave them out. Profiles
    // with no About and no approved case are noindex too (13 Dec 2026), so
    // the sitemap lists only the ones the page itself lets Google index.
    const profilePages: MetadataRoute.Sitemap = (activeDentists || [])
      .filter((d: any) => d.city !== 'student' && d.city !== 'no-clinic')
      .filter((d: any) => isIndexableNationalProfile(d, casesByDentist.get(d.id) || 0))
      .map((d: any) => ({
        url: `${NATIONAL_ORIGIN}/professional/${d.slug}`,
        changeFrequency: 'weekly' as const,
        priority: 0.7,
      }))
    // Only cases whose public summary is long enough to be indexed (the
    // case page uses the same isIndexableCase rule).
    const casePages: MetadataRoute.Sitemap = (approvedCases || []).filter((c: any) => isIndexableCase(c.description)).map((c: any) => ({
      url: `${NATIONAL_ORIGIN}/cases/${caseSlug({ id: c.id, title: c.title, city: c.dentists?.city })}`,
      lastModified: c.created_at ? new Date(c.created_at) : undefined,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    }))
    // Dentist jobs board (4 Dec 2026): /jobs and each open job (closed jobs drop out).
    let jobPages: MetadataRoute.Sitemap = []
    if (process.env.JOBS_ENABLED === 'true') {
      const { data: openJobs } = await adminDb().from('jobs').select('slug, city, updated_at')
        .eq('status', 'open').gt('expires_at', now.toISOString()).order('created_at', { ascending: false }).limit(1000)
      // City job pages are indexable when the city has open jobs (jobs/page.tsx).
      const jobCities = new Set(((openJobs || []) as Array<{ city?: string }>).map(j => j.city).filter((c): c is string => !!c))
      jobPages = [
        { url: `${NATIONAL_ORIGIN}/jobs`, changeFrequency: 'daily', priority: 0.85 },
        ...Array.from(jobCities).map(c => ({ url: `${NATIONAL_ORIGIN}/jobs?city=${encodeURIComponent(c)}`, changeFrequency: 'daily' as const, priority: 0.75 })),
        ...((openJobs || []) as Array<{ slug: string; updated_at: string }>).map(j => ({
          url: `${NATIONAL_ORIGIN}/jobs/${j.slug}`, lastModified: new Date(j.updated_at), changeFrequency: 'daily' as const, priority: 0.7,
        })),
      ]
    }
    // Case library by specialty, once a specialty has 2+ indexable cases
    // (/cases?s=<slug> is self-canonical in cases/page.tsx).
    const perSpecialty = new Map<string, number>()
    for (const c of (approvedCases || []) as any[]) if (c.specialty && isIndexableCase(c.description)) perSpecialty.set(c.specialty, (perSpecialty.get(c.specialty) || 0) + 1)
    const caseSpecialtyPages: MetadataRoute.Sitemap = SPECIALTIES.filter(s => (perSpecialty.get(s.slug) || 0) >= 2).map(s => ({
      url: `${NATIONAL_ORIGIN}/cases?s=${s.slug}`, changeFrequency: 'weekly' as const, priority: 0.75,
    }))
    return [...nationalPages, ...caseSpecialtyPages, ...profilePages, ...casePages, ...jobPages]
  }

  const city = getCityByDomain(host)
  const BASE = cityOrigin(city)

  // Opening city still below the dentist minimum: nothing to advertise yet.
  if ((await getOpeningState(city)).inOpeningPhase) return []

  // Each city's sitemap lists only its own areas + dentists. Dentist profile
  // pages use a city-scoped query so we don't leak Mumbai dentists into the
  // Pune sitemap (or vice versa).
  //
  // Density gate (Section 1 + 3): the sitemap must NEVER advertise a URL that
  // the route would redirect or noindex. It emits an area URL when the area
  // has ≥1 active dentist, an area×treatment URL only when it clears the ≥3-
  // complete-profile bar that page uses (shared helpers, so route and sitemap
  // can't drift), and a dentist profile only when isIndexableProfile passes.
  // Area×treatment is queried dynamically from live counts — never statically
  // enumerated.
  const [{ data: areas, error: areasErr }, { data: dentists }, { data: treatments }, areaLiveCounts, atCompleteCounts, cityArticles] = await Promise.all([
    // No updated_at / created_at column on `areas` — selecting one 42703s, and
    // PostgREST returns data: null for the whole query, which silently emptied
    // BOTH areaPages and areaTreatmentPages from every city sitemap. Select
    // only columns that exist and leave lastModified out (no real date).
    supabase.from('areas').select('id, slug').eq('is_active', true).eq('city', city.citySlug),
    supabase
      .from('dentists')
      .select('slug, created_at, profile_photo, cover_photo, bio, whatsapp, maps_embed')
      .eq('is_active', true)
      // Includes cities this site shows pages for (Thane, Navi Mumbai on Mumbai).
      .in('city', citySlugsServedBy(city)),
    supabase.from('treatments').select('id, slug'),
    getCityAreaDentistCounts(city.citySlug),
    getAreaTreatmentCompleteCounts(city.citySlug),
    // Published dentist articles (admin-approved). Their canonical is the
    // city-domain page under the dentist's profile.
    getCityArticles(city.citySlug).catch(() => []),
  ])

  // A failed areas read drops the entire programmatic layer from the sitemap
  // while every other section still renders, so it looks like a healthy
  // sitemap. Make it loud rather than letting it fail open again.
  if (areasErr) {
    console.error('[sitemap] areas query failed — area and area×treatment URLs omitted', areasErr)
  }

  const staticPages: MetadataRoute.Sitemap = [
    { url: BASE, changeFrequency: 'daily', priority: 1.0 },
    { url: `${BASE}/dentists`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${BASE}/for-dentists`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${BASE}/about`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${BASE}/contact`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${BASE}/articles`, changeFrequency: 'daily', priority: 0.7 },
  ]

  // Every area with at least one active dentist — the same rule the area
  // page indexes under. Empty areas redirect to /dentists and are omitted.
  const areaPages: MetadataRoute.Sitemap = (areas || [])
    .filter(area => (areaLiveCounts[String(area.id)] ?? 0) >= 1)
    .map(area => ({
      url: `${BASE}/area/${area.slug}`,
      changeFrequency: 'daily' as const,
      priority: 0.85,
    }))

  // Dynamic, not a static matrix: emit an area×treatment URL only when ≥3
  // complete-profile dentists in that area offer that treatment — the exact
  // rule the route indexes under.
  const areaTreatmentPages: MetadataRoute.Sitemap = (areas || []).flatMap(area =>
    (treatments || [])
      .filter(t => (atCompleteCounts[`${area.id}:${t.id}`] ?? 0) >= 3)
      .map(t => ({
        url: `${BASE}/area/${area.slug}/${t.slug}`,
        changeFrequency: 'weekly' as const,
        priority: 0.75,
      }))
  )

  // Treatment hubs are flagship pages — always listed so the crawler finds
  // them (Section 2). No updated_at column on treatments, so lastmod is left out (a fake "now" teaches Google to ignore it).
  const treatmentPages: MetadataRoute.Sitemap = (treatments || []).map(t => ({
    url: `${BASE}/treatment/${t.slug}`,
    changeFrequency: 'weekly' as const,
    priority: 0.8,
  }))

  // Only profiles that pass isIndexableProfile — matches the noindex gate on the profile
  // route so we never advertise a noindexed profile. lastmod is created_at
  // (dentists has no updated_at column yet; a maintained updated_at would give
  // a truer freshness signal — noted as a follow-up).
  const dentistPages: MetadataRoute.Sitemap = (dentists || [])
    .filter(d => isIndexableProfile({
      profile_photo: (d as any).profile_photo,
      cover_photo: (d as any).cover_photo,
      bio: (d as any).bio,
      whatsapp: (d as any).whatsapp,
      maps_embed: (d as any).maps_embed,
    }))
    .map(d => ({
      url: `${BASE}/dentist/${d.slug}`,
      lastModified: d.created_at ? new Date(d.created_at) : undefined,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }))

  // No Clinic Yet dentists shown on this city site as consultants (9 Dec
  // 2026): listed once Photo and About You are done, same gate as the page.
  const consultantPages: MetadataRoute.Sitemap = []
  if (city.citySlug !== CATCH_ALL_CITY) {
    const { data: cRows } = await supabase.from('dentists')
      .select('slug, created_at, profile_photo, bio, professional_bio, student_place')
      .eq('is_active', true).eq('account_type', 'no_clinic')
      .or(consultantPlaceFilter(city.citySlug))
      .limit(2000)
    for (const c of (cRows || []) as any[]) {
      if (consultantCitySlug(c.student_place) !== city.citySlug || !isIndexableConsultant(c)) continue
      consultantPages.push({ url: `${BASE}/dentist/${c.slug}`, lastModified: c.created_at ? new Date(c.created_at) : undefined, changeFrequency: 'weekly' as const, priority: 0.5 })
    }
  }

  const articlePages: MetadataRoute.Sitemap = cityArticles
    .filter(a => a.slug && a.dentist.slug)
    .map(a => ({
      url: `${BASE}/dentist/${a.dentist.slug}/articles/${a.slug}`,
      lastModified: a.published_at ? new Date(a.published_at) : undefined,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    }))

  // Cluster landing pages — currently just Pune's Pimpri-Chinchwad (PCMC)
  // umbrella at /pcmc, which only exists on the Pune domain.
  const clusterPages: MetadataRoute.Sitemap = city.citySlug === 'pune'
    ? [{ url: `${BASE}/pcmc`, changeFrequency: 'daily' as const, priority: 0.85 }]
    : []

  // Booking pages (/book/[slug]) are intentionally excluded: they're
  // transactional forms with no unique SEO content, and listing them just
  // wastes crawl budget. They're also Disallowed in robots.ts.
  return [
    ...staticPages,
    ...clusterPages,
    ...areaPages,
    ...treatmentPages,
    ...areaTreatmentPages,
    ...dentistPages,
    ...consultantPages,
    ...articlePages,
  ]
}
