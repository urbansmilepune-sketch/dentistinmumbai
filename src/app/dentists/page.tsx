import type { Metadata } from 'next'
import Link from 'next/link'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { getCityBySlug, cityBrandName, cityBrandTld, cityOrigin, NATIONAL_ORIGIN, CATCH_ALL_CITY, type CitySlug } from '@/config/cities'
import { consultantCitySlug, consultantPlaceFilter, CONSULTANT_NOTE, CONSULTANT_TAG } from '@/lib/consultant'
import { normalizeDrName } from '@/app/dentist/[slug]/profileTheme'
import FilterSidebar from './FilterSidebar'
import DentistCard from './DentistCard'
import DentistResults from './DentistResults'
import Pagination from './Pagination'
import SortSelect from './SortSelect'
import { haversineKm } from '@/lib/distance'
import { isOpenNowFromHours } from '@/lib/time'
import NationalDentistsDiscover from '@/components/national/NationalDentistsDiscover'
import { applyPatientVisibility } from '@/lib/patientVisibility'

// headers() forces dynamic rendering; ISR revalidate is therefore moot.
export const dynamic = 'force-dynamic'

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string>> }): Promise<Metadata> {
  const h = await headers()
  if (h.get('x-is-national') === '1') {
    return {
      title: { absolute: 'Discover Dentists | Dentist In India' },
      description: 'Browse verified State Dental Council-registered dentists across 13 Indian cities. Filter by specialty, city, experience.',
      alternates: { canonical: `${NATIONAL_ORIGIN}/dentists` },
    }
  }
  const params = await searchParams
  const city = getCityBySlug(h.get('x-city-slug'))
  const areaVals = params.area ? params.area.split(',').filter(Boolean) : []
  const area = areaVals[0] || ''
  const treatment = params.treatment?.split(',')[0] || ''
  const title = [treatment, area, `Dentists in ${city.cityName}`].filter(Boolean).join(' · ')

  // De-parameterisation (Section 4). The bare /dentists is the only indexable
  // version; any query param makes this a filtered/sorted/paged view that must
  // NOT index and self-canonicalises to /dentists so crawl equity consolidates
  // on the real page. The one exception: a single ?area=X that maps to a live
  // area page canonicalises to /area/X — the dedicated indexable page for that
  // intent. Patients still land on the filtered URL they followed; only the
  // canonical + robots tags change what crawlers do with it.
  const hasParams = Object.values(params).some(v => (typeof v === 'string' ? v !== '' : v != null))
  let canonical = `${cityOrigin(city)}/dentists`
  if (areaVals.length === 1) {
    const supabase = await createClient()
    const { data: areaRow } = await supabase
      .from('areas').select('slug').eq('slug', areaVals[0]).eq('city', city.citySlug).maybeSingle()
    if (areaRow) canonical = `${cityOrigin(city)}/area/${(areaRow as { slug: string }).slug}`
  }
  const indexable = !hasParams
  return {
    title,
    description: `Find verified dentists in ${city.cityName}${area ? ` in ${area}` : ''}${treatment ? ` for ${treatment}` : ''}. Compare fees, read reviews, book appointments.`,
    alternates: { canonical },
    robots: { index: indexable, follow: true, googleBot: { index: indexable, follow: true } },
  }
}

const PER_PAGE = 6

function parseCoord(v: string | undefined, range: number): number | null {
  if (!v) return null
  const n = Number(v)
  if (!Number.isFinite(n)) return null
  if (Math.abs(n) > range) return null
  return n
}

// A consultation_fee of 0 is the dataset's "unset" sentinel (most rows) and is
// indistinguishable to a patient from "not listed" — the card renders both as
// "Call for price". Treat 0 and NULL alike so lowest-fee sort ranks real prices
// first and sinks unpriced dentists to the bottom.
function realFee(v: unknown): number | null {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}

// Orders two rows by real fee ascending, sinking 0/NULL (unset) fees last.
// Shared by the pure lowest-fee sort and the fee tiebreaker inside the
// distance sort, so both stay consistent.
function compareByFee(a: Record<string, unknown>, b: Record<string, unknown>): number {
  const fa = realFee(a.consultation_fee)
  const fb = realFee(b.consultation_fee)
  if (fa === null && fb === null) return 0
  if (fa === null) return 1
  if (fb === null) return -1
  return fa - fb
}

// Distance bucket (km) for the combined "nearest, then lowest fee" sort: two
// dentists whose distances round to the same band are ordered by fee, so a
// slightly-farther cheaper clinic can outrank a nearer pricier one within the
// same locality. Tunable — 1 km ≈ "same neighbourhood" in an Indian city.
const DISTANCE_BAND_KM = 1

export default async function DentistsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const h = await headers()
  // National parent gets the "Discover Dentists" professional grid; city
  // domains keep the existing patient-facing search-by-area page.
  if (h.get('x-is-national') === '1') {
    const p = await searchParams
    return <NationalDentistsDiscover searchParams={p} />
  }
  const params = await searchParams
  const supabase = await createClient()
  const city = getCityBySlug(h.get('x-city-slug'))
  const citySlug = city.citySlug

  // Parse filters
  const areaFilter = params.area ? params.area.split(',') : []
  const treatmentFilter = params.treatment ? params.treatment.split(',') : []
  const specialtyFilter = params.specialty ? params.specialty.split(',') : []
  const languageFilter = params.language ? params.language.split(',') : []
  const ratingFilter = params.rating || ''
  const feeFilter = params.fee || ''
  const genderFilter = params.gender || ''
  const emiFilter = params.emi === 'true'
  const openNowFilter = params.open === 'true'
  const verifiedFilter = params.verified === 'true'
  const sortBy = params.sort || 'relevance'
  const page = Math.max(1, parseInt(params.page || '1'))

  // GPS coordinates (user-supplied). When both are present, we switch to a
  // distance-sorted layout and fetch the whole filter result so we can sort
  // by Haversine in JS — Postgres doesn't have a stock great-circle function
  // without PostGIS, and the project's row counts (hundreds, not millions)
  // make this perfectly fine.
  const userLat = parseCoord(params.lat, 90)
  const userLng = parseCoord(params.lng, 180)
  const hasCoords = userLat !== null && userLng !== null

  // Fetch filter data. The areas.dentist_count column is a denormalised cache
  // that goes stale (every area was reading 0), so we compute the per-area
  // counts live from the active dentists in this city instead of trusting it.
  const [{ data: allAreasRaw }, { data: allTreatments }, { data: areaCountRows }] = await Promise.all([
    supabase.from('areas').select('id, name, slug, zone').eq('city', citySlug),
    supabase.from('treatments').select('name, slug').order('sort_order'),
    supabase.from('dentists').select('area_id').eq('is_active', true).eq('city', citySlug),
  ])

  const countByArea = new Map<string, number>()
  for (const row of areaCountRows || []) {
    if (row.area_id) countByArea.set(row.area_id, (countByArea.get(row.area_id) || 0) + 1)
  }
  // Same shape the rest of the page expects (name/slug/zone/dentist_count),
  // sorted by live count desc as the old DB-side .order() did.
  const allAreas = (allAreasRaw || [])
    .map(a => ({ name: a.name, slug: a.slug, zone: a.zone, dentist_count: countByArea.get(a.id) || 0 }))
    .sort((a, b) => b.dentist_count - a.dentist_count)

  // Build dentist query — we ask for lat/lng/specialties/languages too so we
  // can compute distance and apply array-overlap filters in memory if needed.
  let query = supabase
    .from('dentists')
    .select(`
      id, slug, name, clinic_name, qualifications, experience_years,
      gender, consultation_fee, emi_available, is_verified, tier,
      profile_photo, whatsapp, phone, working_hours,
      lat, lng, specialties, languages,
      avg_rating, review_count, hidden_fields,
      areas(name, slug),
      dentist_treatments(treatments(name, slug))
    `, { count: 'exact' })
    .eq('is_active', true)
    .eq('city', citySlug)

  // Area filter
  if (areaFilter.length > 0) {
    const { data: areaRows } = await supabase.from('areas').select('id').in('slug', areaFilter)
    const areaIds = areaRows?.map(a => a.id) || []
    if (areaIds.length > 0) query = query.in('area_id', areaIds)
  }

  // Treatment filter
  if (treatmentFilter.length > 0) {
    const { data: txRows } = await supabase.from('treatments').select('id').in('slug', treatmentFilter)
    const txIds = txRows?.map(t => t.id) || []
    if (txIds.length > 0) {
      // Scoped to this city's active dentists and paged: PostgREST silently
      // stops at 1000 rows, which would drop dentists from the results.
      const dtRows: { dentist_id: string }[] = []
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from('dentist_treatments')
          .select('dentist_id, dentists!inner(city, is_active)')
          .in('treatment_id', txIds)
          .eq('dentists.city', citySlug)
          .eq('dentists.is_active', true)
          .order('id', { ascending: true })
          .range(from, from + 999)
        if (error) { console.error('[dentists] treatment filter read failed', error); break }
        dtRows.push(...((data ?? []) as unknown as { dentist_id: string }[]))
        if ((data ?? []).length < 1000) break
      }
      const dentistIds = [...new Set(dtRows.map(d => d.dentist_id))]
      if (dentistIds.length > 0) query = query.in('id', dentistIds)
      else query = query.in('id', ['00000000-0000-0000-0000-000000000000']) // no results
    }
  }

  // Specialty filter — dentists.specialties is a text[]. .overlaps() means
  // "match any dentist whose array shares at least one element with ours".
  if (specialtyFilter.length > 0) {
    query = query.overlaps('specialties', specialtyFilter)
  }

  // Language filter — same pattern.
  if (languageFilter.length > 0) {
    query = query.overlaps('languages', languageFilter)
  }

  // Gender filter — case-insensitive so 'Female'/'female'/'FEMALE' all match,
  // regardless of how the dentist's stored value was cased. The filter values
  // ('male'/'female') contain no % or _ so ilike is an exact, case-fold match.
  if (genderFilter) query = query.ilike('gender', genderFilter)

  // Verified filter
  if (verifiedFilter) query = query.eq('is_verified', true)

  // EMI filter
  if (emiFilter) query = query.eq('emi_available', true)

  // Minimum rating filter. Dentists with NULL avg_rating (no reviews) won't
  // match — "no reviews" is not the same as "at least 4 stars".
  if (ratingFilter) {
    const minRating = parseFloat(ratingFilter)
    if (Number.isFinite(minRating)) query = query.gte('avg_rating', minRating)
  }

  // Fee filter — Indian dental consultation prices typically range ₹100–₹2000.
  // "under500" is > 0 (not >= 0): fee=0 is the unset sentinel, so an unpriced
  // dentist must not surface as a "cheap" one. NULL fees are excluded by every
  // bucket anyway (a NULL comparison is never true).
  if (feeFilter) {
    if (feeFilter === 'under500') query = query.gt('consultation_fee', 0).lt('consultation_fee', 500)
    else if (feeFilter === '500-2000') query = query.gte('consultation_fee', 500).lte('consultation_fee', 2000)
    else if (feeFilter === 'above2000') query = query.gt('consultation_fee', 2000)
  }

  // Lowest-fee sort must push 0/NULL (unset) fees to the bottom, which the
  // query builder can't express (no ORDER BY NULLIF(fee,0)). So we route it
  // through the same in-memory pass used for distance/openNow: fetch the full
  // filtered set, then sort and paginate below.
  const wantFeeSort = sortBy === 'fee_asc'
  // `feeAsc` gates the *pure* fee sort, which only applies with no coords. When
  // location is ALSO active the patient wants "nearest, then cheapest", so fee
  // becomes a tiebreaker inside the distance sort instead (see distance block).
  // Gating on `!hasCoords` here was the bug: it silently dropped fee ordering
  // whenever "Near Me" was on, leaving results in raw DB order.
  const feeAsc = !hasCoords && wantFeeSort

  // Sort — distance always wins when coords are present; the user's intent
  // ("show me closest") trumps any sticky sort dropdown choice.
  if (!hasCoords) {
    const tierOrder = { featured: 0, gold: 1, silver: 2, free: 3 }
    if (sortBy === 'fee_asc') query = query.order('consultation_fee', { ascending: true })
    else if (sortBy === 'fee_desc') query = query.order('consultation_fee', { ascending: false })
    else if (sortBy === 'experience') query = query.order('experience_years', { ascending: false })
    else query = query.order('rank_score', { ascending: false })
  } else {
    // For distance sort we still apply a default DB order so the network
    // payload is deterministic, but we paginate in memory below.
    query = query.order('tier').order('created_at', { ascending: false })
  }

  // DB-side pagination only when nothing forces an in-memory pass. Distance
  // sort and openNow (working_hours JSONB × IST time) both need the full
  // filter result set before we can slice into pages.
  if (!hasCoords && !openNowFilter && !feeAsc) {
    const from = (page - 1) * PER_PAGE
    query = query.range(from, from + PER_PAGE - 1)
  }

  const { data: rawDentists, count } = await query

  // No Clinic Yet dentists (9 Dec 2026, src/lib/consultant.ts): a separate
  // "Consultant Dentists" section after the clinic results, page 1 only, and
  // not when a filter needs a clinic (area, treatment, fee, rating, EMI, open
  // now, verified). Their `city` stays 'no-clinic', so the query above,
  // counts and fee lists never include them.
  const clinicOnlyFilter = areaFilter.length > 0 || treatmentFilter.length > 0 || !!feeFilter || !!ratingFilter || emiFilter || openNowFilter || verifiedFilter || languageFilter.length > 0 || hasCoords
  let consultants: Array<{ id: string; slug: string; name: string; qualifications: string | null; specialties: string[] | null; experience_years: number | null; profile_photo: string | null }> = []
  if (page === 1 && !clinicOnlyFilter && citySlug !== CATCH_ALL_CITY) {
    let cq = supabase.from('dentists')
      .select('id, slug, name, qualifications, specialties, experience_years, profile_photo, gender, student_place, hidden_fields')
      .eq('is_active', true).eq('account_type', 'no_clinic')
      .or(consultantPlaceFilter(citySlug as CitySlug))
      .order('rank_score', { ascending: false })
      .limit(24)
    if (specialtyFilter.length > 0) cq = cq.overlaps('specialties', specialtyFilter)
    if (genderFilter) cq = cq.ilike('gender', genderFilter)
    const { data: cRows, error: cErr } = await cq
    if (cErr) console.error('[dentists] consultant read failed', cErr.message)
    consultants = ((cRows || []) as any[]).map(r => applyPatientVisibility(r)).filter(r => consultantCitySlug(r.student_place) === citySlug && (!genderFilter || r.gender))
  }

  // Distance enrichment + in-memory sort/pagination when coords are present.
  type DentistRow = { id: string; lat: number | null; lng: number | null; [k: string]: unknown }
  // What patients see (18 Dec 2026). Gender-filter misses from hidden gender
  // are dropped here (counts can be off by those few).
  let dentists = (rawDentists ?? []).map(d => applyPatientVisibility(d)).filter((d: any) => !genderFilter || d.gender) as unknown as DentistRow[]
  let totalCount = count || 0
  let totalPages = Math.ceil(totalCount / PER_PAGE)
  // True only when coords were requested AND at least one result actually has
  // stored lat/lng to sort by. Drives the honest banner: with zero geocoded
  // dentists, distance sort is a no-op and we say so instead of claiming
  // "sorted by distance".
  let locationUsable = false

  if (hasCoords || openNowFilter || feeAsc) {
    let processed: DentistRow[] = dentists

    // Open-now is a JS-side filter: working_hours is JSONB keyed by
    // day-of-week and "open right now" depends on IST clock time, neither
    // of which the Supabase query builder can express ergonomically.
    if (openNowFilter) {
      processed = processed.filter(d => isOpenNowFromHours((d as any).working_hours))
    }

    if (hasCoords) {
      const lat = userLat as number
      const lng = userLng as number
      processed = processed.map(d => {
        const dl = typeof d.lat === 'number' ? d.lat : null
        const dg = typeof d.lng === 'number' ? d.lng : null
        const distance_km = (dl !== null && dg !== null) ? haversineKm(lat, lng, dl, dg) : null
        return { ...d, distance_km } as DentistRow
      })
      processed.sort((a, b) => {
        const ad = (a as any).distance_km as number | null
        const bd = (b as any).distance_km as number | null
        // Dentists without coords sink to the bottom. Within that (currently
        // large) group, honour a lowest-fee request so they aren't left in raw
        // DB order — this is the ordering that was silently lost before.
        if (ad === null && bd === null) return wantFeeSort ? compareByFee(a, b) : 0
        if (ad === null) return 1
        if (bd === null) return -1
        // "Nearest, then lowest fee": when both are active, group by distance
        // band so the cheaper clinic wins within the same locality; then fall
        // back to exact distance. Without a fee sort, pure nearest-first.
        if (wantFeeSort) {
          const bandDelta = Math.round(ad / DISTANCE_BAND_KM) - Math.round(bd / DISTANCE_BAND_KM)
          if (bandDelta !== 0) return bandDelta
          const feeDelta = compareByFee(a, b)
          if (feeDelta !== 0) return feeDelta
        }
        return ad - bd
      })
      locationUsable = processed.some(d => (d as any).distance_km !== null)
    }

    // Pure lowest-fee sort — real fees ascending, 0/NULL (unset) last. Only the
    // no-coords path reaches here; with coords, fee is folded into the distance
    // sort above as a tiebreaker.
    if (feeAsc) {
      processed = [...processed].sort(compareByFee)
    }

    totalCount = processed.length
    totalPages = Math.ceil(totalCount / PER_PAGE)
    const from = (page - 1) * PER_PAGE
    dentists = processed.slice(from, from + PER_PAGE)
  }

  // Active area names for display
  const activeAreaNames = (allAreas || []).filter(a => areaFilter.includes(a.slug)).map(a => a.name)

  // Active filter chips
  const chips: { label: string; removeKey: string; removeVal?: string }[] = []
  areaFilter.forEach(a => {
    const name = allAreas?.find(x => x.slug === a)?.name || a
    chips.push({ label: `📍 ${name}`, removeKey: 'area', removeVal: a })
  })
  treatmentFilter.forEach(t => {
    const name = allTreatments?.find(x => x.slug === t)?.name || t
    chips.push({ label: `🦷 ${name}`, removeKey: 'treatment', removeVal: t })
  })
  specialtyFilter.forEach(s => chips.push({ label: `⚕️ ${s}`, removeKey: 'specialty', removeVal: s }))
  languageFilter.forEach(l => chips.push({ label: `🗣️ ${l}`, removeKey: 'language', removeVal: l }))
  if (ratingFilter) chips.push({ label: `★ ${ratingFilter}+`, removeKey: 'rating' })
  if (feeFilter) {
    const labels: Record<string, string> = { under500: '< ₹500', '500-2000': '₹500–2,000', above2000: '₹2,000+' }
    chips.push({ label: `💰 ${labels[feeFilter] || feeFilter}`, removeKey: 'fee' })
  }
  if (genderFilter) chips.push({ label: `👤 ${genderFilter}`, removeKey: 'gender' })
  if (verifiedFilter) chips.push({ label: '✓ Verified', removeKey: 'verified' })
  if (emiFilter) chips.push({ label: 'EMI', removeKey: 'emi' })
  if (openNowFilter) chips.push({ label: '● Open Now', removeKey: 'open' })

  function buildUrl(overrides: Record<string, string | null>) {
    const p = new URLSearchParams(params as Record<string, string>)
    Object.entries(overrides).forEach(([k, v]) => {
      if (v === null) p.delete(k)
      else p.set(k, v)
    })
    // page=1 is the bare URL — never emit `&page=1` (Section 4). Any filter
    // change resets to page 1 by simply dropping the param.
    p.delete('page')
    const qs = p.toString()
    return qs ? `/dentists?${qs}` : '/dentists'
  }

  function removeChip(chip: typeof chips[0]) {
    if (chip.removeVal) {
      let vals: string[]
      if (chip.removeKey === 'area') vals = areaFilter
      else if (chip.removeKey === 'treatment') vals = treatmentFilter
      else if (chip.removeKey === 'specialty') vals = specialtyFilter
      else if (chip.removeKey === 'language') vals = languageFilter
      else vals = []
      const next = vals.filter(v => v !== chip.removeVal)
      return buildUrl({ [chip.removeKey]: next.length ? next.join(',') : null })
    }
    return buildUrl({ [chip.removeKey]: null })
  }

  function clearLocationUrl() {
    const p = new URLSearchParams(params as Record<string, string>)
    p.delete('lat')
    p.delete('lng')
    p.delete('page')
    const qs = p.toString()
    return qs ? `/dentists?${qs}` : '/dentists'
  }

  return (
    <>
      {/* NAV */}
      <header style={{ background: '#fff', borderBottom: '1px solid var(--border)', position: 'sticky', top: 0, zIndex: 100 }}>
        <nav className="container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 68 }}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, background: 'var(--blue)', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800, fontFamily: 'var(--font-heading)', fontSize: 18 }}>D</div>
            <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 17 }}>{cityBrandName(city)}<span style={{ color: 'var(--blue)' }}>{cityBrandTld(city)}</span></span>
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Link href="/dentists" className="nav-secondary-link" style={{ padding: '8px 16px', fontWeight: 600, fontSize: 14, color: 'var(--blue)' }}>Find Dentists</Link>
            <Link href="/for-dentists/register" className="nav-secondary-link" style={{ padding: '8px 16px', fontWeight: 500, fontSize: 14, color: 'var(--text-secondary)' }}>For Dentists</Link>
            <Link href="/for-dentists/register" className="nav-list-clinic btn btn-primary btn-sm">List Your Clinic</Link>
          </div>
        </nav>
      </header>

      <main className="listing-main" style={{ background: 'var(--bg)', minHeight: '100vh', padding: '32px 20px' }}>
        <div className="container">

          {hasCoords && locationUsable && (
            <div style={{ background: '#DCFCE7', border: '1px solid #BBF7D0', borderRadius: 12, padding: '12px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 14, color: '#166534', fontWeight: 600 }}>
                📍 Sorted by distance from your location
              </span>
              <Link href={clearLocationUrl()}
                style={{ fontSize: 13, color: '#166534', fontWeight: 600, textDecoration: 'underline' }}>
                Clear Location
              </Link>
            </div>
          )}

          {hasCoords && !locationUsable && (
            <div style={{ background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: 12, padding: '12px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 14, color: '#92400E', fontWeight: 600 }}>
                📍 Location data unavailable for most dentists — showing all dentists instead.
              </span>
              <Link href={clearLocationUrl()}
                style={{ fontSize: 13, color: '#92400E', fontWeight: 600, textDecoration: 'underline' }}>
                Clear Location
              </Link>
            </div>
          )}

          <div className="listing-layout" style={{ display: 'flex', gap: 28, alignItems: 'flex-start' }}>

            {/* Sidebar */}
            <FilterSidebar
              areas={(allAreas || []).map(a => ({ name: a.name, slug: a.slug, dentist_count: a.dentist_count || 0, zone: (a as any).zone ?? null }))}
              treatments={(allTreatments || []).map(t => ({ name: t.name, slug: t.slug }))}
              hasCoords={hasCoords}
              groupAreasByZone={city.citySlug === 'mumbai'}
              activeFilters={{
                areas: areaFilter,
                treatments: treatmentFilter,
                specialties: specialtyFilter,
                languages: languageFilter,
                rating: ratingFilter,
                fee: feeFilter,
                gender: genderFilter,
                emi: emiFilter,
                openNow: openNowFilter,
                verified: verifiedFilter,
              }}
            />

            {/* Results */}
            <div style={{ flex: 1, minWidth: 0 }}>

              {/* Top bar */}
              <div className="listing-topbar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
                <div>
                  <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 18, marginBottom: 2 }}>
                    {/* Never show patients "0 dentists" (locked UI rule). */}
                    {totalCount > 0 ? `${totalCount} Dentist${totalCount !== 1 ? 's' : ''} in ${city.cityName}` : `Dentists in ${city.cityName}`}
                    {activeAreaNames.length > 0 && <span style={{ color: 'var(--blue)' }}> · {activeAreaNames.join(', ')}</span>}
                  </h1>
                  <p style={{ fontSize: 13, color: 'var(--muted)' }}>
                    Page {page} of {totalPages || 1}
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {/* Sort — hidden when distance-sorted. The list/grid view
                      toggle moved into <DentistResults> as pure client state so
                      it no longer emits a crawlable ?view= URL (Section 4). */}
                  {!hasCoords && <SortSelect currentSort={sortBy} />}
                </div>
              </div>

              {/* Active filter chips */}
              {chips.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
                  {chips.map((chip, i) => (
                    <Link key={i} href={removeChip(chip)} style={{
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                      padding: '5px 12px', background: 'var(--blue-light)', color: 'var(--blue-dark)',
                      border: '1px solid #BFDBFE', borderRadius: 20, fontSize: 13, fontWeight: 500,
                    }}>
                      {chip.label} <span style={{ fontSize: 14 }}>✕</span>
                    </Link>
                  ))}
                  <Link href="/dentists" style={{
                    display: 'inline-flex', alignItems: 'center', gap: 4,
                    padding: '5px 12px', background: '#FEE2E2', color: '#991B1B',
                    border: '1px solid #FECACA', borderRadius: 20, fontSize: 13, fontWeight: 500,
                  }}>Clear All ✕</Link>
                </div>
              )}

              {/* Results */}
              {(dentists?.length || 0) === 0 ? (
                /* No results */
                <div style={{ textAlign: 'center', padding: '80px 20px', background: '#fff', borderRadius: 16, border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 56, marginBottom: 16 }}>🔍</div>
                  <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: 22, fontWeight: 700, marginBottom: 8 }}>No dentists match this search yet</h2>
                  <p style={{ color: 'var(--muted)', fontSize: 15, marginBottom: 28 }}>Try another treatment or area, or clear the filters.</p>
                  <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                    {/* Point at the dedicated, indexable /area/[slug] page
                        rather than a ?area= filtered view (Section 4). */}
                    {(allAreas || []).filter(a => a.dentist_count > 0).slice(0, 4).map(area => (
                      <Link key={area.slug} href={`/area/${area.slug}`} style={{
                        padding: '8px 20px', background: 'var(--blue-light)', color: 'var(--blue)',
                        border: '1px solid #BFDBFE', borderRadius: 20, fontSize: 13, fontWeight: 600,
                      }}>📍 {area.name}</Link>
                    ))}
                  </div>
                </div>
              ) : (
                <DentistResults
                  listCards={dentists?.map(d => <DentistCard key={d.id} dentist={d as any} view="list" />)}
                  gridCards={dentists?.map(d => <DentistCard key={d.id} dentist={d as any} view="grid" />)}
                />
              )}

              {/* Pagination */}
              <Pagination currentPage={page} totalPages={totalPages} />

              {consultants.length > 0 && (
                <section aria-labelledby="consultants-h" style={{ marginTop: 32 }}>
                  <h2 id="consultants-h" style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 16, marginBottom: 4 }}>Consultant Dentists in {city.cityName}</h2>
                  <p style={{ fontSize: 13, color: 'var(--muted)', margin: '0 0 12px' }}>{CONSULTANT_NOTE}</p>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
                    {consultants.map(c => {
                      const nm = normalizeDrName(c.name)
                      const lineBits = [c.qualifications, (c.specialties || [])[0], c.experience_years ? `${c.experience_years} yrs` : null].filter(Boolean)
                      return (
                        <div key={c.id} style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                            {c.profile_photo
                              ? <img src={c.profile_photo} alt={nm} width={52} height={52} style={{ width: 52, height: 52, borderRadius: '50%', objectFit: 'cover', flex: 'none' }} />
                              : <div aria-hidden="true" style={{ width: 52, height: 52, borderRadius: '50%', background: '#E2E8F0', flex: 'none' }} />}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                              <span style={{ fontWeight: 700, fontSize: 15 }}>{nm}</span>
                              {lineBits.length > 0 && <span style={{ fontSize: 12.5, color: '#475569' }}>{Array.from(new Set(lineBits)).join(' · ')}</span>}
                              <span style={{ alignSelf: 'flex-start', fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: '#FDE7D4', color: '#0F172A', border: '1px solid #EF8232' }}>{CONSULTANT_TAG}</span>
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <a href={`/api/consultant-enquiry/${encodeURIComponent(c.slug)}`} rel="nofollow" style={{ flex: 1, minHeight: 44, borderRadius: 10, background: '#1877F2', color: '#fff', fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>Send Enquiry</a>
                            <Link href={`/dentist/${c.slug}`} style={{ flex: 1, minHeight: 44, borderRadius: 10, border: '1.5px solid #1877F2', color: '#1877F2', fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', boxSizing: 'border-box' }}>View Profile</Link>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}

              {/* Browse by treatment — crawlable internal links to the flagship
                  /treatment/* hubs (Section 2). Distinct from the sidebar
                  treatment filter, which is a multi-select (not a link). */}
              {(allTreatments || []).length > 0 && (
                <div style={{ marginTop: 40 }}>
                  <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 16, marginBottom: 12 }}>Browse by Treatment</h2>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {(allTreatments || []).map(t => (
                      <Link key={t.slug} href={`/treatment/${t.slug}`} style={{
                        padding: '6px 14px', background: 'var(--blue-light)', color: 'var(--blue)',
                        border: '1px solid #BFDBFE', borderRadius: 20, fontSize: 13, fontWeight: 600,
                      }}>{t.name}</Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      <style>{`
        @media (max-width: 768px) {
          .nav-secondary-link { display: none !important; }
          .nav-list-clinic { display: none !important; }
          .listing-main { padding: 16px 0 96px !important; }
          /* align-items:stretch is the fix: the inline alignItems:'flex-start'
             (correct for the desktop sidebar+results row) survives into this
             mobile column layout, where flex-start sizes each child to its
             own content width instead of the container's — so the results
             column grew to its widest card (~469px) and pushed the cards,
             topbar and CTAs off the right edge. Same family as the
             tr-layout/area-layout fix. */
          .listing-layout { gap: 0 !important; flex-direction: column !important; align-items: stretch !important; }
          .listing-topbar { flex-direction: column !important; align-items: stretch !important; gap: 10px !important; }
          .listing-topbar > div:last-child { justify-content: space-between !important; flex-wrap: nowrap !important; overflow-x: auto !important; }
          .listing-topbar h1 { font-size: 16px !important; }
        }
      `}</style>
    </>
  )
}
