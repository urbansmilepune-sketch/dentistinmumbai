import type { Metadata } from 'next'
import Link from 'next/link'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getCityBySlug, getCityByDomain, cityOrigin, cityBrandName } from '@/config/cities'
import SiteHeader from '@/components/SiteHeader'
import LocalFeeGuide from '@/app/area/[slug]/LocalFeeGuide'
import PcmcDentistList, { type PcmcDentist } from './PcmcDentistList'
import PcmcHeroButtons from './PcmcHeroButtons'
import { TREATMENT_GUIDES, fairOrder } from '@/lib/treatmentGuides'
import AreaFAQAccordion from '@/app/area/[slug]/AreaFAQAccordion'
import { isOpenNowFromHours } from '@/lib/time'
import { NAVY, TEAL } from '@/app/dentist/[slug]/profileTheme'
import { applyPatientVisibility } from '@/lib/patientVisibility'

// PCMC (Pimpri-Chinchwad Municipal Corporation) umbrella landing page. NOT an
// `areas` row — it aggregates the constituent PCMC sub-locality areas into one
// SEO-targeted cluster page ("best dentist pimpri-chinchwad", ~6,400 GSC
// impressions at position 34, Nov 2026). Pune-only: served on dentistinpune.in
// and guarded to 404 on every other city domain (the route exists on all of
// them since it's a static path).
//
// Every number and most of the text below is built from the live dentist rows
// (treatment fees, per-area lines, FAQ answers), so the page carries content no
// other page has.
export const dynamic = 'force-dynamic'

// Core PCMC areas by id (verified live). IDs are stable across slug renames.
const PCMC_AREAS = [
  { slug: 'wakad',                   name: 'Wakad',     id: 'e6e610b7-fbe5-497e-9b63-e1b538621c31' },
  { slug: 'chinchwad',               name: 'Chinchwad', id: 'f223e687-f342-4b5d-9b51-db3612edf670' },
  { slug: 'ravet',                   name: 'Ravet',     id: '3868b920-4ba8-4253-8183-56dd428ddaed' },
  { slug: 'pimpri',                  name: 'Pimpri',    id: 'e1f4a081-66ff-4028-abe7-cdea0b748c00' },
  { slug: 'akurdi-pimpri-chinchwad', name: 'Akurdi',    id: 'deb69720-1a06-44c7-937a-0da59a07003d' },
  { slug: 'punawale',                name: 'Punawale',  id: '96a7aadb-88a8-4e4c-9983-c1ebe1e5c62c' },
  { slug: 'moshi',                   name: 'Moshi',     id: '1688a248-ae78-47c6-8510-662fe45bcbe1' },
  { slug: 'bhosari',                 name: 'Bhosari',   id: 'd433a2a6-aff0-4979-b0c6-c42fccd55fda' },
] as const

// More PCMC localities (Ashish OK, 6 Nov 2026). Their area ids weren't checked
// from here, so they are matched by name against Pune's areas table at request
// time; a locality with no matching row is simply skipped. Hinjewadi is left
// out on purpose: it is mostly under PMRDA, not PCMC.
const EXTRA_PCMC_NAMES = ['nigdi', 'pimple saudagar', 'thergaon', 'sangvi', 'new sangvi', 'chikhali', 'kalewadi']

type PcmcArea = { id: string; slug: string; name: string }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, ' ').trim()

async function getPcmcAreas(supabase: Awaited<ReturnType<typeof createClient>>): Promise<PcmcArea[]> {
  const fixed: PcmcArea[] = PCMC_AREAS.map(a => ({ id: a.id, slug: a.slug, name: a.name }))
  const { data, error } = await supabase.from('areas').select('id, slug, name').eq('city', 'pune')
  if (error) {
    console.error('[pcmc] areas lookup failed', error.message)
    return fixed
  }
  const fixedIds = new Set(fixed.map(a => a.id))
  const extras = ((data || []) as PcmcArea[])
    .filter(a => !fixedIds.has(String(a.id)) && EXTRA_PCMC_NAMES.includes(norm(a.name)))
    .map(a => ({ id: String(a.id), slug: a.slug, name: a.name }))
  return [...fixed, ...extras]
}

// Pune is authoritative for this page's brand/URL (it's a Pune-only cluster);
// the request-header check below governs whether we render at all.
const PUNE = getCityBySlug('pune')
const PCMC_LABEL = 'Pimpri-Chinchwad (PCMC)'

const DENTIST_SELECT = `
  id, slug, name, clinic_name, qualifications, experience_years,
  gender, consultation_fee, emi_available, is_verified, verified_at, tier,
  profile_photo, whatsapp, phone, working_hours, lat, lng,
  avg_rating, review_count, area_id, hidden_fields,
  areas(name, slug),
  dentist_treatments(fee_from, fee_to, treatments(name, slug))
`

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export async function generateMetadata(): Promise<Metadata> {
  const supabase = await createClient()
  const areas = await getPcmcAreas(supabase)
  const { count } = await supabase
    .from('dentists')
    .select('id', { count: 'exact', head: true })
    .in('area_id', areas.map(a => a.id))
    .eq('is_active', true)
    .eq('city', 'pune')
  const n = count || 0
  const top = areas.slice(0, 4).map(a => a.name).join(', ')
  return {
    // No brand suffix here: the root layout's title template appends the domain.
    title: n > 0
      ? `Best Dentists in Pimpri-Chinchwad (PCMC): ${n} Verified, Compare Fees`
      : 'Best Dentists in Pimpri-Chinchwad (PCMC): Compare Fees',
    description: `${n > 0 ? `${n} verified dentists` : 'Verified dentists'} across ${top} and ${Math.max(areas.length - 4, 0)} more PCMC areas. Compare fees, Sunday hours and EMI, then book or WhatsApp free.`,
    alternates: { canonical: `${cityOrigin(PUNE)}/pcmc` },
  }
}

type Row = {
  id: string
  name: string
  gender?: string | null
  consultation_fee?: number | null
  emi_available?: boolean | null
  working_hours?: { sun?: { is_open?: boolean } | null } | null
  area_id?: string | null
  dentist_treatments?: { fee_from: number | null; fee_to: number | null; treatments: { name: string; slug: string } | null }[]
}

export default async function PcmcPage() {
  const h = await headers()
  // Pune-only guard. Prefer the proxy-set slug; fall back to the host so a
  // dropped header on the Pune domain doesn't wrongly 404.
  const headerCity = getCityBySlug(h.get('x-city-slug'))
  const hostCity = getCityByDomain(h.get('x-forwarded-host') || h.get('host'))
  if (headerCity.citySlug !== 'pune' && hostCity.citySlug !== 'pune') notFound()

  const origin = cityOrigin(PUNE)
  const supabase = await createClient()
  const pcmcAreas = await getPcmcAreas(supabase)
  const { data: dentistsRaw, error } = await supabase
    .from('dentists')
    .select(DENTIST_SELECT)
    .in('area_id', pcmcAreas.map(a => a.id))
    .eq('is_active', true)
    .eq('city', 'pune')
    .order('rank_score', { ascending: false })
    .limit(500)
  if (error) console.error('[pcmc] dentists query failed', error.message)

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const list = (dentistsRaw || []).map(d => applyPatientVisibility(d)) as any[]
  const rows = list as Row[]
  const totalCount = list.length

  // Consultation fee stats (0/NULL excluded as the "unset" sentinel).
  const fees = rows.map(d => d.consultation_fee).filter((f): f is number => typeof f === 'number' && f > 0)
  const pricedCount = fees.length
  const avgFee = pricedCount ? Math.round(fees.reduce((s, f) => s + f, 0) / pricedCount) : null
  const lowestFee = pricedCount ? Math.min(...fees) : null
  const highestFee = pricedCount ? Math.max(...fees) : null
  const openNowCount = list.filter(d => isOpenNowFromHours(d.working_hours)).length
  const sundayCount = rows.filter(d => d.working_hours?.sun?.is_open).length
  const emiCount = rows.filter(d => d.emi_available).length

  // Per-area facts, derived from the fetched set (it already IS every active
  // dentist in these areas).
  const subAreasRaw = pcmcAreas.map(a => {
    const inArea = rows.filter(d => String(d.area_id) === a.id)
    const f = inArea.map(d => d.consultation_fee).filter((x): x is number => typeof x === 'number' && x > 0)
    return {
      ...a,
      count: inArea.length,
      sunday: inArea.filter(d => d.working_hours?.sun?.is_open).length,
      emi: inArea.filter(d => d.emi_available).length,
      female: inArea.filter(d => String(d.gender || '').toLowerCase() === 'female').length,
      minFee: f.length ? Math.min(...f) : null,
    }
  }).filter(a => a.count > 0)
  // Two `areas` rows can share a name (Pimple Saudagar, Dec 2026): show one
  // entry with both counts, linking to the row with more dentists.
  const byName = new Map<string, (typeof subAreasRaw)[number]>()
  for (const a of subAreasRaw.sort((x, y) => y.count - x.count)) {
    const k = norm(a.name)
    const cur = byName.get(k)
    if (!cur) { byName.set(k, { ...a }); continue }
    cur.count += a.count; cur.sunday += a.sunday; cur.emi += a.emi; cur.female += a.female
    cur.minFee = cur.minFee === null ? a.minFee : a.minFee === null ? cur.minFee : Math.min(cur.minFee, a.minFee)
  }
  const subAreas = [...byName.values()].sort((x, y) => y.count - x.count)

  // Treatment fees across PCMC: dentists offering each treatment and the
  // published fee range.
  const tMap = new Map<string, { name: string; slug: string; offering: number; feeCount: number; min: number; max: number }>()
  for (const d of rows) {
    for (const dt of d.dentist_treatments || []) {
      const t = dt.treatments
      if (!t?.slug) continue
      const cur = tMap.get(t.slug) ?? { name: t.name, slug: t.slug, offering: 0, feeCount: 0, min: Infinity, max: 0 }
      cur.offering++
      // A fee under the treatment's believable floor (e.g. ₹400 for braces)
      // is a consultation charge typed into the wrong box: leave it out.
      const floor = TREATMENT_GUIDES[t.slug]?.floor ?? 1
      if (typeof dt.fee_from === 'number' && dt.fee_from >= floor) {
        cur.feeCount++
        cur.min = Math.min(cur.min, dt.fee_from)
        cur.max = Math.max(cur.max, typeof dt.fee_to === 'number' && dt.fee_to > 0 ? dt.fee_to : dt.fee_from)
      }
      tMap.set(t.slug, cur)
    }
  }
  const treatmentRows = [...tMap.values()].sort((a, b) => b.offering - a.offering).slice(0, 8)
  const rct = tMap.get('root-canal')
  const feeText = (t: { feeCount: number; min: number; max: number }) =>
    t.feeCount === 0 ? 'Ask clinic' : t.max > t.min ? `${inr(t.min)} – ${inr(t.max)}` : `From ${inr(t.min)}`

  const areaNames = subAreas.map(a => a.name)
  const areaListText = areaNames.length > 1 ? `${areaNames.slice(0, -1).join(', ')} and ${areaNames[areaNames.length - 1]}` : areaNames.join('')

  // Fair order: fee publishers first, then a daily shuffle (same for every
  // visitor that day). Nobody, team accounts included, is pinned on top.
  const ordered = fairOrder(list.map(d => ({ ...d, _feeFrom: typeof d.consultation_fee === 'number' && d.consultation_fee > 0 ? d.consultation_fee : null })))
  const isMds = (q: unknown) => /\bMDS\b/i.test(String(q || ''))
  const mdsCount = list.filter(d => isMds(d.qualifications)).length

  // Only what the card and the filters read, so the page stays light.
  const slim: PcmcDentist[] = ordered.map(d => ({
    id: d.id, slug: d.slug, name: d.name, clinic_name: d.clinic_name, qualifications: d.qualifications,
    experience_years: d.experience_years, gender: d.gender, consultation_fee: d.consultation_fee,
    emi_available: d.emi_available, is_verified: d.is_verified, verified_at: d.verified_at ?? null,
    profile_photo: d.profile_photo, working_hours: d.working_hours, areas: d.areas,
    avg_rating: d.avg_rating, review_count: d.review_count,
    _open: isOpenNowFromHours(d.working_hours),
    _sunday: !!d.working_hours?.sun?.is_open,
    _mds: isMds(d.qualifications),
    _lat: typeof d.lat === 'number' ? d.lat : null,
    _lng: typeof d.lng === 'number' ? d.lng : null,
  }))

  // "Most charge ₹X–₹Y": the middle half of published consultation fees.
  const sortedFees = [...fees].sort((a, b) => a - b)
  const q = (p: number) => sortedFees[Math.min(sortedFees.length - 1, Math.floor(p * (sortedFees.length - 1)))]
  const typicalLow = sortedFees.length >= 4 ? q(0.25) : null
  const typicalHigh = sortedFees.length >= 4 ? q(0.75) : null

  const topAreaNames = subAreas.slice(0, 4).map(a => a.name)
  const moreAreas = Math.max(subAreas.length - 4, 0)
  const updated = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })

  // PCMC localities with no dentist listed yet: invite dentists there.
  const listedNames = new Set(subAreas.map(a => norm(a.name)))
  const emptyLocalities = ['Nigdi', 'Thergaon', 'Kalewadi', 'Tathawade', 'Pimple Gurav', 'Sangvi', 'Chikhali'].filter(n => !listedNames.has(norm(n)))
  const joinList = (xs: string[]) => xs.length > 1 ? `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}` : xs.join('')

  const faqs = [
    {
      q: 'Which dentist near me in PCMC is open now?',
      a: openNowCount > 0
        ? `${openNowCount} of ${totalCount} PCMC dentists on this page were open when it loaded. Tap "Find Dentists Near Me" and turn on "Open Now" to see the closest open clinic first.`
        : `Tap "Find Dentists Near Me" to see the closest of ${totalCount} PCMC dentists, then check each clinic's timings on its profile.`,
    },
    {
      q: 'Is any dentist open on Sunday in Pimpri-Chinchwad?',
      a: sundayCount > 0
        ? `Yes, ${plural(sundayCount, 'clinic lists', 'clinics list')} Sunday hours in Pimpri-Chinchwad${subAreas.find(a => a.sunday > 0) ? `, including in ${subAreas.filter(a => a.sunday > 0).slice(0, 3).map(a => a.name).join(', ')}` : ''}. Use the "Open Sunday" filter.`
        : 'None of the PCMC clinics listed here shows Sunday hours yet. Check each profile for the latest timings.',
    },
    {
      q: 'How much does a dentist consultation cost in PCMC?',
      a: avgFee !== null && lowestFee !== null && highestFee !== null
        ? `Published consultation fees in Pimpri-Chinchwad range from ${inr(lowestFee)} to ${inr(highestFee)}${typicalLow !== null && typicalHigh !== null ? `, most often ${inr(typicalLow)} to ${inr(typicalHigh)}` : ''}, with an average of ${inr(avgFee)} across ${plural(pricedCount, 'dentist', 'dentists')} who list a fee.`
        : 'Most PCMC clinics confirm the consultation fee when you book. Ask the clinic before your visit.',
    },
    {
      q: 'How much does a root canal cost in Pimpri-Chinchwad?',
      a: rct && rct.feeCount > 0
        ? `${plural(rct.offering, 'PCMC dentist offers', 'PCMC dentists offer')} root canal treatment; those who publish a fee charge ${rct.max > rct.min ? `${inr(rct.min)} to ${inr(rct.max)}` : `from ${inr(rct.min)}`} per tooth. A crown is usually extra.`
        : 'Root canal treatment in Pune usually costs ₹3,000 to ₹8,000 per tooth, plus a crown. Ask PCMC clinics for a written estimate.',
    },
    {
      q: 'Who is the best braces or implant specialist in PCMC?',
      a: mdsCount > 0
        ? `${plural(mdsCount, 'PCMC dentist holds', 'PCMC dentists hold')} an MDS (specialist degree). Use the "MDS Specialist" filter, then compare experience, fees and reviews on each profile.`
        : 'Compare each dentist\'s qualifications, experience and fees on their profile before you book.',
    },
    {
      q: 'Can I pay for dental treatment in EMI in Pimpri-Chinchwad?',
      a: emiCount > 0
        ? `${plural(emiCount, 'PCMC dentist offers', 'PCMC dentists offer')} EMI. Ask the clinic for the terms before treatment starts.`
        : 'No PCMC dentist on this page lists EMI yet. Ask the clinic directly; many arrange it for larger treatments.',
    },
    {
      q: 'Is booking through dentistIN free?',
      a: 'Yes. Booking is free for patients. You pay only the clinic, at the clinic.',
    },
  ]

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: origin },
      { '@type': 'ListItem', position: 2, name: 'Dentists', item: `${origin}/dentists` },
      { '@type': 'ListItem', position: 3, name: PCMC_LABEL, item: `${origin}/pcmc` },
    ],
  }
  const collectionSchema = {
    // A list page, not a clinic: CollectionPage + ItemList of the profiles
    // shown (Dec 2026 SEO pass; MedicalBusiness here misdescribed the page).
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `Dentists in ${PCMC_LABEL}`,
    url: `${origin}/pcmc`,
    about: { '@type': 'Place', name: 'Pimpri-Chinchwad, Pune' },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: slim.length,
      itemListElement: slim.slice(0, 20).map((d, i) => ({
        '@type': 'ListItem', position: i + 1, name: d.name, url: `${origin}/dentist/${d.slug}`,
      })),
    },
  }
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  }

  const stats = [
    { value: String(totalCount), label: totalCount === 1 ? 'dentist' : 'dentists', color: NAVY },
    { value: String(openNowCount), label: 'open now', color: '#15803D' },
    ...(avgFee !== null ? [{ value: inr(avgFee), label: 'avg consult', color: NAVY }] : []),
    ...(mdsCount > 0 ? [{ value: String(mdsCount), label: 'MDS specialists', color: NAVY }] : []),
  ]

  const h2 = { fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 20, color: NAVY, marginBottom: 12 } as const
  const card = { background: '#fff', border: '1px solid var(--border)', borderRadius: 16, padding: 'clamp(18px, 4vw, 28px)' } as const

  return (
    <div className="pcmc-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />

      <SiteHeader city={PUNE} />

      {/* HERO: answer first (approved mockup, 23 Dec 2026) */}
      <section style={{ background: '#F1F6FE', padding: '20px 16px 24px', borderBottom: '1px solid #E2E8F0' }}>
        <div className="container" style={{ maxWidth: 860 }}>
          <nav aria-label="Breadcrumb" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--muted)', marginBottom: 10, flexWrap: 'wrap' }}>
            <Link href="/" style={{ color: TEAL }}>{PUNE.cityName}</Link>
            <span>›</span>
            <Link href="/dentists" style={{ color: TEAL }}>Dentists</Link>
            <span>›</span>
            <span style={{ color: NAVY, fontWeight: 600 }}>Pimpri-Chinchwad</span>
          </nav>

          <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(1.6rem, 5vw, 2.4rem)', color: NAVY, margin: '0 0 10px', lineHeight: 1.2 }}>
            Best Dentists in Pimpri-Chinchwad (PCMC)
          </h1>
          <p style={{ color: '#1E293B', fontSize: 15.5, lineHeight: 1.6, margin: '0 0 8px', maxWidth: 720 }}>
            {totalCount > 0 ? (
              <>
                <strong>{totalCount} verified dentists</strong> across {topAreaNames.join(', ')}{moreAreas > 0 ? ` and ${plural(moreAreas, 'more area', 'more areas')}` : ''}.
                {typicalLow !== null && typicalHigh !== null && avgFee !== null && (
                  <> Most charge <strong>{typicalLow !== typicalHigh ? `${inr(typicalLow)}–${inr(typicalHigh)}` : inr(typicalLow)}</strong> to consult (average {inr(avgFee)}).</>
                )}
                {sundayCount > 0 && <> {plural(sundayCount, 'clinic opens', 'clinics open')} on Sunday{emiCount > 0 ? `, ${emiCount} offer EMI` : ''}.</>}
              </>
            ) : 'Verified dentists across PCMC. Compare and book free.'}
          </p>
          <p style={{ fontSize: 12.5, color: 'var(--muted)', margin: '0 0 16px' }}>
            Updated {updated} · No dentist pays to rank higher
          </p>
          {totalCount > 0 && <PcmcHeroButtons openCount={openNowCount} />}
        </div>
      </section>

      {/* Quick facts */}
      {totalCount > 0 && (
        <section aria-label="Quick facts" style={{ background: '#fff', borderBottom: '1px solid #E2E8F0' }}>
          <div className="container" style={{ maxWidth: 860, display: 'grid', gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))`, gap: 6, padding: '14px 16px' }}>
            {stats.map(s => (
              <div key={s.label} style={{ textAlign: 'center' }}>
                <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 19, color: s.color }}>{s.value}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>{s.label}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      <main style={{ background: 'var(--bg)', padding: '22px 16px 48px' }}>
        <div className="container" style={{ maxWidth: 860 }}>

          {/* Dentist list */}
          <h2 id="pcmc-dentists" style={{ ...h2, scrollMarginTop: 80 }}>Dentists in Pimpri-Chinchwad</h2>
          {slim.length === 0 ? (
            <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 16, padding: '40px 24px', textAlign: 'center' }}>
              <p style={{ fontFamily: 'var(--font-heading)', fontSize: 19, fontWeight: 800, color: NAVY, marginBottom: 8 }}>
                We&apos;re adding dentists in Pimpri-Chinchwad soon
              </p>
              <Link href="/dentists" className="btn btn-primary">Browse all {PUNE.cityName} dentists</Link>
            </div>
          ) : (
            <>
              <PcmcDentistList dentists={slim} />
              <div style={{ marginTop: 16, background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12, padding: '12px 14px', fontSize: 13.5, lineHeight: 1.55, color: 'var(--text-secondary)' }}>
                <strong style={{ color: NAVY }}>How we order this list:</strong> clinics that publish their fee come first, then the order changes every day so each clinic gets a fair turn. If you share your location, the closest come first. No clinic can pay to be first, and our own team&apos;s clinics are never pinned on top.
              </div>
            </>
          )}

          {/* Areas */}
          <div style={{ marginTop: 32 }}>
            <h2 style={h2}>Areas in PCMC</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {subAreas.map(a => (
                <Link key={a.slug} href={`/area/${a.slug}`} style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 40,
                  padding: '8px 14px', background: '#fff', color: NAVY,
                  border: '1px solid #CBD5E1', borderRadius: 999, fontSize: 13.5, fontWeight: 600,
                }}>
                  {a.name}
                  <span style={{ color: 'var(--muted)', fontWeight: 500 }}>{a.count}</span>
                </Link>
              ))}
            </div>
            {emptyLocalities.length > 0 && (
              <p style={{ fontSize: 13.5, lineHeight: 1.55, color: 'var(--text-secondary)', margin: '12px 0 0' }}>
                No dentist listed yet in {joinList(emptyLocalities)}.{' '}
                <Link href="/for-dentists/register" style={{ color: TEAL, fontWeight: 700 }}>Know a dentist there? Invite them to list free</Link>
              </p>
            )}
          </div>

          {/* Treatment fees across PCMC */}
          {treatmentRows.length > 0 && (
            <div style={{ marginTop: 32 }}>
              <h2 style={{ ...h2, marginBottom: 4 }}>Treatment Costs in PCMC</h2>
              <p style={{ fontSize: 13, color: 'var(--muted)', margin: '0 0 12px' }}>
                Starting fees PCMC dentists publish. Tap a treatment to compare dentists.
              </p>
              <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, overflow: 'hidden' }}>
                {treatmentRows.map((t, i) => (
                  <Link key={t.slug} href={`/treatment/${t.slug}`} style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12,
                    padding: '12px 14px', borderTop: i ? '1px solid #F1F5F9' : 'none', color: NAVY,
                  }}>
                    <span style={{ fontSize: 14.5, fontWeight: 600 }}>
                      {t.name}
                      <span style={{ display: 'block', fontSize: 12, fontWeight: 400, color: 'var(--muted)' }}>{plural(t.offering, 'dentist', 'dentists')}</span>
                    </span>
                    <span style={{ fontSize: 14.5, fontWeight: t.feeCount ? 700 : 500, whiteSpace: 'nowrap', color: t.feeCount ? NAVY : 'var(--muted)' }}>
                      {feeText(t)} <span style={{ color: TEAL }} aria-hidden="true">›</span>
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Live consultation fee guide across the cluster */}
          <div style={{ marginTop: 32 }}>
            <LocalFeeGuide
              areaName={PCMC_LABEL}
              totalCount={totalCount}
              pricedCount={pricedCount}
              avgFee={avgFee}
              minFee={lowestFee}
              maxFee={highestFee}
            />
          </div>

          {/* Area by area: one line of live facts per locality */}
          {subAreas.length > 0 && (
            <div style={{ ...card, marginTop: 32 }}>
              <h2 style={h2}>Dentists in Each PCMC Area</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {subAreas.map(a => {
                  const bits: string[] = []
                  if (a.sunday > 0) bits.push(`${a.sunday} open on Sunday`)
                  if (a.minFee !== null) bits.push(`consultation from ${inr(a.minFee)}`)
                  if (a.emi > 0) bits.push(`${a.emi} offer EMI`)
                  if (a.female > 0) bits.push(plural(a.female, 'woman dentist', 'women dentists'))
                  return (
                    <p key={a.slug} style={{ fontSize: 14.5, color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
                      <Link href={`/area/${a.slug}`} style={{ color: TEAL, fontWeight: 700 }}>Dentists in {a.name}</Link>: {plural(a.count, 'dentist', 'dentists')}{bits.length ? `, ${bits.slice(0, 3).join(', ')}` : ''}.
                    </p>
                  )
                })}
              </div>
            </div>
          )}

          {/* FAQ */}
          <div style={{ marginTop: 32 }}>
            <h2 style={h2}>Questions Patients Ask</h2>
            <AreaFAQAccordion items={faqs} />
          </div>

          {/* Every profile, linked (the interactive list renders 10 at a time) */}
          {slim.length > 0 && (
            <details style={{ ...card, marginTop: 32 }}>
              <summary style={{ cursor: 'pointer', fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 17, color: NAVY }}>
                All {slim.length} Dentists in PCMC (A–Z)
              </summary>
              <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0 0', display: 'grid', gap: 6 }}>
                {[...slim].sort((a, b) => a.name.localeCompare(b.name)).map(d => (
                  <li key={d.id} style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text-secondary)' }}>
                    <Link href={`/dentist/${d.slug}`} style={{ color: TEAL, fontWeight: 600 }}>{d.name}</Link>
                    {d.clinic_name ? `, ${d.clinic_name.trim()}` : ''}{d.areas?.name ? ` · ${d.areas.name}` : ''}
                  </li>
                ))}
              </ul>
            </details>
          )}

          {/* SEO content */}
          <div style={{ ...card, marginTop: 32 }}>
            <h2 style={h2}>Finding a Dentist in Pimpri-Chinchwad (PCMC)</h2>
            <p style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.8, margin: 0 }}>
              Pimpri-Chinchwad is Pune&apos;s twin city{areaListText ? `, spanning ${areaListText}` : ''}. Whether you need a
              routine check-up, a family dental clinic, braces or dental implants in PCMC, this page brings every
              verified {cityBrandName(PUNE)} listing across the PCMC belt into one place so you can compare fees and
              reviews before you book.
            </p>
          </div>

          {/* For dentists */}
          <div style={{ marginTop: 32, background: NAVY, color: '#fff', borderRadius: 16, padding: '18px 18px 20px' }}>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 17, margin: '0 0 6px', color: '#fff' }}>Are you a dentist in PCMC?</h2>
            <p style={{ fontSize: 14, color: '#CBD5E1', lineHeight: 1.55, margin: '0 0 14px' }}>
              Get found by patients searching in {topAreaNames.slice(0, 2).join(', ') || 'Wakad, Chinchwad'} and nearby. Free, takes 5 minutes.
            </p>
            <Link href="/for-dentists/register" style={{ display: 'inline-flex', alignItems: 'center', height: 46, padding: '0 18px', background: '#EF8232', color: NAVY, borderRadius: 10, fontWeight: 700, fontSize: 15 }}>
              List Your Clinic Free
            </Link>
          </div>
        </div>
      </main>

      <footer style={{ background: '#0A1628', padding: '32px 20px', color: 'rgba(255,255,255,0.7)', textAlign: 'center' }}>
        <p style={{ fontSize: 13 }}>© {new Date().getFullYear()} {PUNE.domain}</p>
      </footer>
    </div>
  )
}
