
import type { Metadata } from 'next'
import { notFound, redirect, permanentRedirect } from 'next/navigation'
import Link from 'next/link'
import { headers } from 'next/headers'
import { getDentistProfileData, getCityAreas, resolveCurrentSlug, getAreaTreatmentCompleteCounts } from '@/lib/cache/public-pages'
import { getDentistPublishedArticles } from '@/lib/publicArticles'
import { topicLabel as articleTopicLabel } from '@/lib/articles'
import { getCityBySlug, cityOrigin, cityBrandName, servingCity } from '@/config/cities'
import SiteHeader from '@/components/SiteHeader'
import { whatsappLink } from '@/lib/phone'
import { buildMapsIframe } from '@/lib/maps'
import { getOpenStatus } from '@/lib/openStatus'
import { completionPct, isIndexableProfile } from '@/lib/profileCompletion'
import { getDentistOwner } from '@/lib/dentistSession'
import { isConsultant, consultantCitySlug } from '@/lib/consultant'
import ConsultantProfile, { consultantMetadata } from './ConsultantProfile'
import ViewTracker from './ViewTracker'
import TrackedLink from './TrackedLink'
import TrackedBookingLink from './TrackedBookingLink'
import ClinicContactButton from './ClinicContactButton'
import OtherAreas from './OtherAreas'
import FaqAccordion from '@/components/FaqAccordion'
import ProfileCover from './ProfileCover'
import AvatarLightbox from './AvatarLightbox'
import ProofStrip from './ProofStrip'
import OpenStatusBanner from './OpenStatusBanner'
import TrustPills from './TrustPills'
import TrustLines from './TrustLines'
import { getTrustFacts, trustLines } from '@/lib/trust/trustFacts'
import { isCouncilChecked, councilLabel } from '@/lib/verification'
import WhyChoose from './WhyChoose'
import TreatmentsList from './TreatmentsList'
import ReviewsSection from './ReviewsSection'
import { isHidden } from '@/lib/patientVisibility'
import LocationSection from './LocationSection'
import SimilarDentists from './SimilarDentists'
import StickyBookBar from './StickyBookBar'
import OwnerBanner, { type ChecklistItem } from './OwnerBanner'
import { NAVY, TEAL, TEAL_DARK, WHATSAPP, normalizeDrName } from './profileTheme'
import { ShieldCheckIcon, MapPinIcon, PhoneIcon, WhatsAppIcon, CalendarIcon } from './profileIcons'

// Reviews section + aggregateRating in JSON-LD. Switched on 4 Nov 2026 with
// review links (src/lib/reviewRequests.ts). Set false to hide reviews again.
const REVIEWS_ENABLED = true

interface Props { params: Promise<{ slug: string }> }

// Cloudinary URLs are stored as the raw upload secure_url. Injecting
// f_auto,q_auto here asks Cloudinary to serve WebP/AVIF at an optimised
// quality at delivery time, which removes the soft/blurred look the cover
// had on retina + wide desktop displays (the browser was upscaling and
// then re-decoding a baseline JPEG).
function cloudinaryDeliveryUrl(url: string | null | undefined, transforms = 'f_auto,q_auto'): string | null {
  if (!url) return null
  if (!url.includes('/image/upload/')) return url
  if (url.includes('/upload/f_auto') || url.includes('/upload/q_auto')) return url
  return url.replace('/image/upload/', `/image/upload/${transforms}/`)
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const h = await headers()
  const city = getCityBySlug(h.get('x-city-slug'))
  // Reuses the cached dentist row — same key the page fetch hits below.
  const cached = await getDentistProfileData(slug)
  const d = cached?.dentist as any
  if (!d) return {}
  // No Clinic Yet dentist: consultant page (9 Dec 2026). Indexed only once
  // Photo and About You are done; no booking words.
  if (isConsultant(d)) return consultantMetadata(d, city, slug)

  // Index gate: only a near-empty profile (under 40%, i.e. fewer than two of
  // the five essentials) is noindexed. Shared with the sitemap via
  // isIndexableProfile so the two can't drift.
  // Raw values, before the dentist's hide choices, so hiding the photo or map
  // never noindexes the profile (18 Dec 2026).
  const indexable = isIndexableProfile(cached?.indexSignals ?? {
    profile_photo: d.profile_photo,
    cover_photo: d.cover_photo,
    bio: d.bio,
    whatsapp: d.whatsapp,
    maps_embed: d.maps_embed,
  })

  const brand = cityBrandName(city)
  const areaName = (d.areas as any)?.name || city.cityName
  const clinicLabel = d.clinic_name || 'Dental Clinic'
  const experienceSegment = d.experience_years ? ` ${d.experience_years} years experience.` : ''
  const qualifications = d.qualifications || 'BDS'
  // Some dentists store the "Dr." honorific in their name ("Dr. Sweety",
  // "Dr.Amir", "Dr veena"), others store the bare name. Strip a leading
  // "dr"/"dr." before re-adding a single prefix so titles/metadata never
  // read "Dr. Dr. ...". The \b word boundary is what makes this safe: it
  // only fires when "dr" is followed by a dot, space, or end — so a real
  // name like "Drishti" is left untouched instead of becoming "Dr. ishti".
  // Same transform the FAQ section uses; applied at display time so all
  // affected profiles are fixed without touching the DB.
  const bareName = String(d.name || '').replace(/^\s*dr\b\.?\s*/i, '').trim()
  const drName = `Dr. ${bareName}`
  // Lead with name + "Dentist in <area>" so the area survives Google's ~60
  // character cut; clinic name goes last. `absolute` skips the layout's
  // "| <domain>" suffix, which used to stack on top of the brand here.
  const place = areaName === city.cityName ? city.cityName : `${areaName}, ${city.cityName}`
  const title = `${drName}, Dentist in ${place} | ${clinicLabel}`
  // Plain facts only (3 Dec 2026, quiet credibility): review count from
  // real visits and the registration check, when true. No "best", no score.
  const reviewCount = (cached?.approvedReviews || []).length
  const factBits = [
    reviewCount > 0 ? `${reviewCount} patient ${reviewCount === 1 ? 'review' : 'reviews'}` : null,
    isCouncilChecked(d) ? 'Registration Checked' : null,
  ].filter(Boolean)
  const factSegment = factBits.length ? ` ${factBits.join(' · ')}.` : ''
  const description = `Book appointment with ${drName} at ${clinicLabel} in ${areaName}, ${city.cityName}. ${qualifications}.${experienceSegment}${factSegment} Online booking available.`
  const url = `${cityOrigin(city)}/dentist/${slug}`
  const ogImage = d.profile_photo || undefined

  return {
    title: { absolute: title },
    description,
    keywords: `Dr ${bareName}, ${d.clinic_name || ''}, dentist ${areaName}, dental clinic ${city.cityName}, book dentist online`,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: brand,
      locale: 'en_IN',
      type: 'profile',
      ...(ogImage ? { images: [{ url: ogImage }] } : {}),
    },
    twitter: {
      card: ogImage ? 'summary_large_image' : 'summary',
      title,
      description,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
    robots: { index: indexable, follow: true, googleBot: { index: indexable, follow: true } },
  }
}

const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
const DAY_LABELS: Record<string, string> = {
  mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday',
  fri: 'Friday', sat: 'Saturday', sun: 'Sunday',
}
// Schema.org openingHours uses two-letter day codes.
const DAY_SCHEMA: Record<string, string> = {
  mon: 'Mo', tue: 'Tu', wed: 'We', thu: 'Th', fri: 'Fr', sat: 'Sa', sun: 'Su',
}

export default async function DentistProfilePage({ params }: Props) {
  const { slug } = await params
  const h = await headers()
  const city = getCityBySlug(h.get('x-city-slug'))
  const origin = cityOrigin(city)

  // Dentist row + reviews + locations + similar dentists come from the Data
  // Cache (60s TTL). Reviews are fetched server-side with status='approved'
  // so pending/rejected text never ships over the wire to anonymous visitors.
  // Multi-location support: dentists with zero clinic_locations rows fall
  // back to the dentist row's single address/working_hours fields — no
  // backfill of legacy data.
  const cached = await getDentistProfileData(slug)
  if (!cached) {
    // Slug no longer resolves. Before 404-ing, check whether it's a retired
    // slug (name/clinic change) that a live dentist still owns via
    // previous_slugs → 308 permanent-redirect to their current URL so the
    // crawl equity on the old indexed URL transfers instead of dying. This
    // runs entirely in the route, NOT the city-slug proxy — proxy.ts is
    // untouched. permanentRedirect() throws, so it terminates render here.
    const current = await resolveCurrentSlug(slug)
    if (current && current !== slug) permanentRedirect(`/dentist/${current}`)
    notFound()
  }
  const dentist = cached.dentist as any
  // No Clinic Yet dentist (9 Dec 2026): shown only on the city site of the
  // town they typed, as a consultant with no own clinic. Elsewhere 404; the
  // wrong city site sends the visitor to the right one.
  if (isConsultant(dentist)) {
    const cSlug = consultantCitySlug(dentist.student_place)
    if (!cSlug) notFound()
    const home = servingCity(getCityBySlug(cSlug))
    if (home.domain !== city.domain) redirect(`https://${home.domain}/dentist/${slug}`)
    return <ConsultantProfile dentist={dentist} city={city} />
  }
  const approvedReviews = cached.approvedReviews
  const locations = cached.locations
  const similarDentists = cached.similarDentists

  // Cross-city URLs always resolve to the dentist's own city domain. A
  // Pune dentist linked from dentistinmumbai.in/dentist/<slug> would
  // otherwise render under the Mumbai brand (wrong header, wrong logo,
  // wrong "All Dentists" link) and split SEO between two hosts. 308 keeps
  // the slug, swaps the origin.
  const dentistCityConfig = servingCity(getCityBySlug(dentist.city))
  if (dentistCityConfig.domain !== city.domain) {
    redirect(`https://${dentistCityConfig.domain}/dentist/${slug}`)
  }

  // Owner view: is the logged-in dentist looking at their OWN profile? This
  // is the only check that exposes the owner banner — getDentistOwner()
  // returns null for anonymous visitors and for any other logged-in dentist,
  // so the banner can never leak to patients/public.
  const owner = await getDentistOwner()
  const isOwner = !!owner && owner.id === dentist.id

  const openStatus = getOpenStatus(dentist.working_hours)
  // Normalised wa.me link — handles raw, '+91…', '91…' and trunk-prefix
  // numbers, returns null when the column is unusable so we can skip
  // rendering the button entirely. Falls back to the regular phone number
  // when the dedicated whatsapp column is empty.
  const waPrefill = `Hi ${dentist.name}, I found you on ${city.domain} and would like to book an appointment.`
  // Hidden WhatsApp button (18 Dec 2026): no fallback to the phone number.
  const waUrl = isHidden(dentist, 'whatsapp') ? null : whatsappLink(dentist.whatsapp || dentist.phone, waPrefill)
  const avgRating = approvedReviews.length > 0
    ? (approvedReviews.reduce((sum: number, r: any) => sum + r.rating, 0) / approvedReviews.length).toFixed(1) : null

  const areaName = (dentist.areas as any)?.name || city.cityName
  const areaSlug = (dentist.areas as any)?.slug as string | undefined
  // Other areas in the SAME city for the footer block (links to /area/[slug]).
  // Keyed on the dentist's own city so it stays correct even when the request
  // host's city slug differs (thane/navimumbai → mumbai domain).
  const [cityAreas, atCompleteCounts] = await Promise.all([
    getCityAreas(dentist.city),
    getAreaTreatmentCompleteCounts(dentist.city),
  ])
  // Published patient-education articles this dentist has written — surfaced in
  // an "Articles by [Name]" section further down. Service-role scoped read (no
  // public RLS policy on dentist_articles); returns [] when there are none.
  const publishedArticles = await getDentistPublishedArticles(dentist.id)
  const treatments = (dentist.dentist_treatments || []) as any[]
  // "<Treatment> in <area>" links for the treatments this dentist offers.
  // Only pages that pass the same ≥3 gate the area×treatment route and the
  // sitemap use, so we never link into a 307 back to the area page.
  type LinkedTreatment = { id: number | string; name: string; slug: string | null }
  const areaTreatmentLinks: { href: string; label: string }[] = areaSlug && dentist.area_id
    ? (treatments.map(dt => dt.treatments) as (LinkedTreatment | null)[])
        .filter((t): t is LinkedTreatment => !!t?.slug && (atCompleteCounts[`${dentist.area_id}:${t.id}`] ?? 0) >= 3)
        .map(t => ({ href: `/area/${areaSlug}/${t.slug}`, label: `${t.name} in ${areaName}` }))
    : []
  const gallery = (dentist.gallery_photos || []) as any[]
  const galleryPhotos = gallery
    .map((p: any) => ({ url: cloudinaryDeliveryUrl(p.url) || p.url, caption: p.caption }))
    .filter((p: { url: string | null }) => !!p.url) as { url: string; caption?: string | null }[]

  const whyChoose = (Array.isArray(dentist.why_choose_us) ? dentist.why_choose_us as string[] : [])
    .map(s => (s || '').trim())
    .filter(Boolean)

  // Permissive map rendering on the public profile. The dashboard's stricter
  // classifyMapsInput() is meant to keep dentists from saving an iframe whose
  // src doesn't match /maps/embed?, but it also caused old saved iframes (the
  // legacy ?output=embed form, hand-rolled variants, etc.) to disappear from
  // public profiles where they had been rendering fine for months. Here we
  // let any iframe through as long as it points at google.com/maps.
  const rawMaps = (dentist.maps_embed ?? '').trim()
  let mapsHtml = ''
  if (rawMaps) {
    if (rawMaps.includes('<iframe') && rawMaps.includes('google.com/maps')) {
      mapsHtml = rawMaps
    } else {
      mapsHtml = buildMapsIframe(rawMaps, dentist.clinic_name)
    }
  }

  // JSON-LD hasMap must be a URL, not an <iframe> blob. maps_embed can hold
  // either a full iframe (pull out its src) or a bare URL (use as-is); anything
  // else (empty/null/unrecognised) is omitted so we never emit malformed schema.
  const mapsUrl = rawMaps.startsWith('<iframe')
    ? (rawMaps.match(/src="([^"]+)"/)?.[1] ?? null)
    : rawMaps.startsWith('http')
      ? rawMaps
      : null

  const directionsUrl = dentist.address
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dentist.address)}`
    : null

  // Single normalised, title-cased display name used everywhere on the page
  // (H1, reviews, closed nudge) AND in the FAQ / JSON-LD text below, so the
  // dentist never reads as "Dr. veena" in one place and "Dr. Veena" in
  // another. Strips a baked-in "Dr"/"Dr." honorific first.
  const drName = normalizeDrName(dentist.name)

  // openingHours derived from the dentist's actual working_hours (JSONB keyed
  // by day → { is_open, open_time, close_time }). One schema string per open
  // day, e.g. "Mo 09:00-20:00". Omitted entirely when no hours are set — we
  // don't fabricate a generic "Mo-Sa 09:00-20:00" the clinic never confirmed.
  const openingHoursSchema = DAY_KEYS
    .map(d => {
      const dh = dentist.working_hours?.[d]
      return dh?.is_open && dh.open_time && dh.close_time
        ? `${DAY_SCHEMA[d]} ${dh.open_time}-${dh.close_time}`
        : null
    })
    .filter((s): s is string => s !== null)

  // Dentist is a Schema.org subtype of MedicalBusiness → LocalBusiness, so
  // this satisfies both rich-snippet eligibility and Google's local pack
  // requirements. image enables the dentist's photo to surface in the
  // knowledge-panel / search-result thumbnail.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': ['Dentist', 'Physician'],
    // Prefer the clinic name (the LocalBusiness identity); fall back to the
    // normalised "Dr. <name>" so the schema name never duplicates the prefix.
    name: dentist.clinic_name || drName,
    medicalSpecialty: 'Dentistry',
    description: dentist.bio || `Dental clinic in ${areaName}`,
    ...(dentist.profile_photo ? { image: dentist.profile_photo } : {}),
    url: `${origin}/dentist/${slug}`,
    ...(dentist.phone && { telephone: dentist.phone }),
    address: {
      '@type': 'PostalAddress',
      ...(dentist.address ? { streetAddress: dentist.address } : {}),
      addressLocality: areaName,
      addressRegion: city.cityName,
      addressCountry: 'IN',
    },
    areaServed: { '@type': 'City', name: city.cityName },
    ...(dentist.lat != null && dentist.lng != null
      ? { geo: { '@type': 'GeoCoordinates', latitude: dentist.lat, longitude: dentist.lng } }
      : {}),
    ...(openingHoursSchema.length > 0 ? { openingHours: openingHoursSchema } : {}),
    // priceRange only when a real fee is set (0/NULL is the "unset" sentinel);
    // no fabricated "₹500-₹2000" for clinics that haven't published a fee.
    ...(dentist.consultation_fee ? { priceRange: `₹${dentist.consultation_fee}` } : {}),
    ...(mapsUrl ? { hasMap: mapsUrl } : {}),
    // aggregateRating must reflect the reviews actually visible on the page
    // (Google policy), so it's bound to approvedReviews — not the denormalised
    // dentist.avg_rating / review_count columns, which can drift.
    ...(REVIEWS_ENABLED && avgRating && approvedReviews.length > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: Number(avgRating),
            reviewCount: approvedReviews.length,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
  }

  // Auto-generated FAQ. Built from whatever profile fields the dentist has
  // filled in — every dentist gets the booking-CTA question, the rest are
  // gated on the underlying field being non-empty so we don't ship an
  // answer like "Dr. X speaks " with a trailing nothing. The same items
  // feed the FAQPage JSON-LD below for rich-result eligibility.
  const clinicLabel = dentist.clinic_name || 'the clinic'
  const explicitArea = (dentist.areas as any)?.name as string | undefined
  const treatmentNames: string[] = treatments
    .map((dt: any) => dt.treatments?.name)
    .filter((n: unknown): n is string => typeof n === 'string' && n.length > 0)
  const openDays = DAY_KEYS.filter(d => dentist.working_hours?.[d]?.is_open)

  const faqItems: { q: string; a: string }[] = []

  if (explicitArea) {
    faqItems.push({
      q: `Which area does ${drName} practice in?`,
      a: `${drName} practices at ${clinicLabel} in ${explicitArea}, ${city.cityName}.`,
    })
  }
  if (treatmentNames.length > 0) {
    faqItems.push({
      q: `What treatments does ${drName} offer?`,
      a: `${drName} offers ${treatmentNames.join(', ')}. You can book any of these treatments online.`,
    })
  }
  if (Array.isArray(dentist.specialties) && dentist.specialties.length > 0) {
    faqItems.push({
      q: `What is ${drName}'s specialization?`,
      a: `${drName} specialises in ${(dentist.specialties as string[]).join(', ')}.`,
    })
  }
  if (dentist.qualifications && String(dentist.qualifications).trim()) {
    faqItems.push({
      q: `What are ${drName}'s qualifications?`,
      a: `${drName} holds ${dentist.qualifications}.${dentist.mci_number ? ` State Dental Council Registration: ${dentist.mci_number}.` : ''}`,
    })
  }
  if (dentist.address && String(dentist.address).trim()) {
    faqItems.push({
      q: `Where is ${drName}'s clinic located?`,
      a: `${clinicLabel} is located at ${dentist.address}${explicitArea ? `, ${explicitArea}, ${city.cityName}` : `, ${city.cityName}`}.`,
    })
  }
  if (typeof dentist.experience_years === 'number' && dentist.experience_years > 0) {
    faqItems.push({
      q: `How many years of experience does ${drName} have?`,
      a: `${drName} has ${dentist.experience_years} years of clinical experience in dentistry.`,
    })
  }
  // Booking question is unconditional — slug + clinic name are guaranteed
  // on every active dentist row, and this is the SEO-targeted "how do I
  // contact this dentist" question that Google likes to surface as a
  // rich snippet.
  {
    const channels: string[] = [`book online at ${origin}/book/${dentist.slug}`]
    if (dentist.phone) channels.push(`call the clinic at ${dentist.phone}`)
    if (waUrl) channels.push('message on WhatsApp')
    faqItems.push({
      q: `How can I book an appointment with ${drName}?`,
      a: `To book an appointment with ${drName} at ${clinicLabel}, ${channels.join(', or ')}.`,
    })
  }
  if (dentist.consultation_fee) {
    faqItems.push({
      q: `What is ${drName}'s consultation fee?`,
      a: `${drName}'s consultation fee is ₹${dentist.consultation_fee}. Individual treatment fees vary by procedure — see the Treatments & Fees section above.`,
    })
  }
  if (openDays.length > 0) {
    const timingLines = DAY_KEYS.map(d => {
      const dh = dentist.working_hours?.[d]
      if (!dh?.is_open) return `${DAY_LABELS[d]}: Closed`
      return `${DAY_LABELS[d]}: ${dh.open_time}–${dh.close_time}`
    })
    faqItems.push({
      q: `What are ${drName}'s clinic timings?`,
      a: timingLines.join('. ') + '.',
    })
  }
  if (Array.isArray(dentist.languages) && dentist.languages.length > 0) {
    faqItems.push({
      q: `What languages does ${drName} speak?`,
      a: `${drName} speaks ${(dentist.languages as string[]).join(', ')}.`,
    })
  }

  // Schema.org FAQPage — Google requires the FAQ to be visible on the page
  // (which it is, in the accordion below) and the questions must match the
  // visible text. The same array drives both, so they never drift.
  const faqJsonLd = faqItems.length > 0
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqItems.map(({ q, a }) => ({
          '@type': 'Question',
          name: q,
          acceptedAnswer: { '@type': 'Answer', text: a },
        })),
      }
    : null

  // Breadcrumb: Home › Dentists in <area> › Dr. X. Same trail is rendered
  // visibly at the top of the page (Google requires the two to match). Links
  // the profile — where most of our search clicks land — back to its area page.
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: origin },
      ...(areaSlug
        ? [{ '@type': 'ListItem', position: 2, name: `Dentists in ${areaName}`, item: `${origin}/area/${areaSlug}` }]
        : [{ '@type': 'ListItem', position: 2, name: 'Dentists', item: `${origin}/dentists` }]),
      { '@type': 'ListItem', position: 3, name: drName, item: `${origin}/dentist/${slug}` },
    ],
  }

  // Owner-only checklist of high-impact missing items. Curated, NOT a
  // breakdown of completionPct — only items actually missing are listed.
  const checklist: ChecklistItem[] = []
  if (isOwner) {
    if (!dentist.profile_photo) checklist.push({ label: 'Add Your Photo', href: '/for-dentists/dashboard/profile', impact: '3× more profile views' })
    if (gallery.length === 0) checklist.push({ label: 'Add Clinic Photos', href: '/for-dentists/dashboard/photos', impact: '2× more bookings' })
    if (!dentist.maps_embed) checklist.push({ label: 'Add Location on Map', href: '/for-dentists/dashboard/locations' })
    if (openDays.length === 0) checklist.push({ label: 'Set Working Hours', href: '/for-dentists/dashboard/hours' })
  }
  const ownerCompletion = isOwner
    ? completionPct({
        profile_photo: dentist.profile_photo,
        cover_photo: dentist.cover_photo,
        bio: dentist.bio,
        whatsapp: dentist.whatsapp,
        maps_embed: dentist.maps_embed,
      })
    : 0

  const topSpecialty = (Array.isArray(dentist.specialties) && dentist.specialties[0]) || null
  // Registration tick only after a real council check (verified_at), never
  // from is_verified alone, which also means "approved to be listed".
  const councilChecked = isCouncilChecked(dentist)
  const trustFacts = await getTrustFacts(dentist.id).catch(() => ({ casesShared: 0, consultantClinics: 0, consultantSpecialty: null }))
  const genderWord = String(dentist.gender || '').toLowerCase()
  const lines = trustLines({
    councilChecked,
    council: councilLabel(dentist),
    facts: trustFacts,
    pronoun: genderWord === 'male' ? 'his' : genderWord === 'female' ? 'her' : 'their',
  })
  const hasTrustPills = !!dentist.emi_available
    || (Array.isArray(dentist.languages) && dentist.languages.filter((l: string) => l && l.trim()).length > 0)
    || ['male', 'female'].includes(String(dentist.gender || '').toLowerCase())

  const closedNudge = openStatus.state === 'closed' && areaSlug
    ? { drName, areaSlug, areaName }
    : null

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {faqJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <ViewTracker dentistId={dentist.id} />

      {/* ─── OWNER VIEW (owner-only; never reaches patients) ─────────────── */}
      {isOwner && <OwnerBanner completionPct={ownerCompletion} checklist={checklist} />}

      {/* NAV — shared across all public pages */}
      <SiteHeader city={city} />

      <main className="profile-main" style={{ background: 'var(--bg)', minHeight: '100vh' }}>
        <nav aria-label="Breadcrumb" style={{ background: '#fff', borderBottom: '1px solid #E2E8F0' }}>
          <div className="container" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', padding: '8px 16px', fontSize: 13, color: '#64748B', minWidth: 0 }}>
            <Link href="/" style={{ color: '#64748B' }}>Home</Link>
            <span aria-hidden>›</span>
            {areaSlug
              ? <Link href={`/area/${areaSlug}`} style={{ color: '#64748B' }}>Dentists in {areaName}</Link>
              : <Link href="/dentists" style={{ color: '#64748B' }}>Dentists</Link>}
            <span aria-hidden>›</span>
            <span style={{ color: NAVY, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0, maxWidth: '100%' }}>{drName}</span>
          </div>
        </nav>
        {/* ─── SECTION 1: COVER + PHOTOS ───────────────────────────────── */}
        <ProfileCover photos={galleryPhotos} coverPhoto={cloudinaryDeliveryUrl(dentist.cover_photo)} clinicName={dentist.clinic_name || drName} />

        <div className="container">
          {/* ─── SECTION 2: IDENTITY (overlaps cover) ──────────────────── */}
          <div className="profile-identity">
            <AvatarLightbox photo={cloudinaryDeliveryUrl(dentist.profile_photo)} name={dentist.name} />

            <div className="profile-identity-info">
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 22, color: NAVY, lineHeight: 1.2 }}>{drName}</h1>
                {councilChecked && (
                  <span title={`Registration checked, ${councilLabel(dentist)}`} style={{ display: 'inline-flex', alignItems: 'center' }}>
                    <ShieldCheckIcon size={20} color={TEAL} />
                  </span>
                )}
              </div>
              {(dentist.qualifications || dentist.experience_years) && (
                <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 4 }}>
                  {[dentist.qualifications, dentist.experience_years ? `${dentist.experience_years} years experience` : null].filter(Boolean).join(' · ')}
                </p>
              )}
              <p style={{ fontSize: 13.5, color: 'var(--muted)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'inherit' }}>
                <MapPinIcon size={14} color="var(--muted)" style={{ flexShrink: 0 }} />
                {[dentist.clinic_name, areaName ? `${areaName}, ${city.cityName}` : city.cityName].filter(Boolean).join(' · ')}
              </p>
              <TrustLines lines={lines} />
            </div>

            {/* Desktop CTA cluster — mobile uses the sticky bottom bar. */}
            <div className="profile-hero-cta-desktop">
              {waUrl && (
                <TrackedLink dentistId={dentist.id} eventType="whatsapp_click" href={waUrl} target="_blank" rel="noopener noreferrer"
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '12px 20px', background: WHATSAPP, color: '#fff', borderRadius: 10, fontWeight: 700, fontSize: 14, textDecoration: 'none' }}>
                  <WhatsAppIcon size={18} color="#fff" /> WhatsApp
                </TrackedLink>
              )}
              {dentist.phone && (
                <TrackedLink dentistId={dentist.id} eventType="call_click" href={`tel:${dentist.phone}`}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '11px 20px', background: '#fff', color: NAVY, border: `2px solid ${NAVY}`, borderRadius: 10, fontWeight: 700, fontSize: 14, textDecoration: 'none' }}>
                  <PhoneIcon size={18} color={NAVY} /> Call Clinic
                </TrackedLink>
              )}
              <TrackedBookingLink dentistId={dentist.id} href={`/book/${dentist.slug}`}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '12px 20px', background: TEAL, color: '#fff', borderRadius: 10, fontWeight: 700, fontSize: 14, textDecoration: 'none' }}>
                <CalendarIcon size={18} color="#fff" /> Book Appointment
              </TrackedBookingLink>
            </div>
          </div>

          {/* ─── SECTIONS 3–5: PROOF / OPEN / TRUST ────────────────────── */}
          <div className="profile-intro-stack">
            <ProofStrip
              avgRating={avgRating}
              reviewCount={approvedReviews.length}
              experienceYears={typeof dentist.experience_years === 'number' ? dentist.experience_years : null}
              topSpecialty={topSpecialty}
              qualifications={dentist.qualifications || null}
            />
            {openStatus.state !== 'none' && <OpenStatusBanner status={openStatus} />}
            {hasTrustPills && (
              <TrustPills
                emiAvailable={!!dentist.emi_available}
                languages={Array.isArray(dentist.languages) ? dentist.languages : []}
                gender={dentist.gender || null}
              />
            )}
          </div>
        </div>

        <div className="container profile-sections">
          {/* ─── SECTION 6: LOCATION ───────────────────────────────────── */}
          <section id="location" className="profile-section">
            <h2 className="profile-section-title">Find the Clinic</h2>
            <LocationSection
              mapsHtml={mapsHtml}
              address={dentist.address || null}
              directionsUrl={directionsUrl}
              workingHours={dentist.working_hours}
              locations={locations as any}
            />
          </section>

          {/* ─── SECTION 7: WHY CHOOSE ─────────────────────────────────── */}
          {whyChoose.length > 0 && (
            <section id="why-choose" className="profile-section">
              <h2 className="profile-section-title">Why choose {drName}?</h2>
              <WhyChoose items={whyChoose} />
            </section>
          )}

          {/* About — the dentist's own words. Hidden when empty so an
              unmaintained profile never shows an empty header. (Kept from the
              previous design; not in the new numbered structure but it's
              genuine trust content and hides cleanly when absent.) */}
          {dentist.bio && String(dentist.bio).trim() && (
            <section id="about" className="profile-section">
              <h2 className="profile-section-title">About</h2>
              <div style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 14, padding: '20px 24px' }}>
                <p style={{ fontSize: 15, lineHeight: 1.8, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{dentist.bio}</p>
              </div>
            </section>
          )}

          {/* ─── SECTION 8: TREATMENTS & FEES ──────────────────────────── */}
          {treatments.length > 0 && (
            <section id="treatments" className="profile-section">
              <h2 className="profile-section-title">Treatments &amp; fees</h2>
              <TreatmentsList treatments={treatments} dentistId={dentist.id} slug={dentist.slug} />
              {areaTreatmentLinks.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <p style={{ fontSize: 13, color: '#64748B', marginBottom: 8 }}>Compare Other Dentists Nearby</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {areaTreatmentLinks.map(l => (
                      <Link key={l.href} href={l.href} style={{ display: 'inline-block', padding: '8px 12px', background: '#fff', border: '1px solid var(--border)', borderRadius: 999, fontSize: 13, fontWeight: 600, color: NAVY, textDecoration: 'none' }}>{l.label}</Link>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* ─── ARTICLES BY THIS DENTIST ──────────────────────────────── */}
          {publishedArticles.length > 0 && (
            <section id="articles" className="profile-section">
              <h2 className="profile-section-title">Articles by {drName}</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {publishedArticles.map(a => (
                  <Link
                    key={a.slug}
                    href={`/dentist/${dentist.slug}/articles/${a.slug}`}
                    style={{ display: 'block', background: '#fff', border: '1px solid var(--border)', borderRadius: 14, padding: '16px 18px', textDecoration: 'none' }}
                  >
                    <span style={{ display: 'block', fontSize: 11, color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4 }}>{articleTopicLabel(a.topic_type)}</span>
                    <span style={{ display: 'block', fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 16, color: NAVY }}>{a.title}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* ─── SECTION 9: REVIEWS ────────────────────────────────────── */}
          {REVIEWS_ENABLED && (
            <section id="reviews" className="profile-section">
              <h2 className="profile-section-title">Patient Reviews</h2>
              <ReviewsSection
                reviews={approvedReviews as any}
                avgRating={avgRating}
                drName={drName}
                dentistId={dentist.id}
                dentistName={dentist.name}
              />
            </section>
          )}

          {/* ─── FAQ (preserved; feeds FAQPage JSON-LD above) ──────────── */}
          {faqItems.length > 0 && (
            <section id="faq" className="profile-section">
              <h2 className="profile-section-title">Frequently Asked Questions</h2>
              <FaqAccordion items={faqItems} />
            </section>
          )}

          {/* ─── SECTION 10: MORE DENTISTS IN {AREA} ───────────────────── */}
          {similarDentists.length > 0 && (
            <section id="similar" className="profile-section">
              <h2 className="profile-section-title">More dentists in {areaName}</h2>
              <SimilarDentists dentists={similarDentists as any} />
            </section>
          )}
        </div>
      </main>

      {/* ─── SECTION 11: STICKY BOOK BAR (+ closed nudge above it) ──────── */}
      <StickyBookBar dentistId={dentist.id} slug={dentist.slug} waUrl={waUrl} phone={dentist.phone ?? null} closedNudge={closedNudge} />

      {/* Floating clinic-contact button — public-profile-only, talks to the
          dentist (not platform support). Hidden on mobile because the sticky
          action bar already covers WhatsApp/Call/Book. */}
      <ClinicContactButton
        dentistId={dentist.id}
        clinicName={dentist.clinic_name ?? 'this clinic'}
        whatsappUrl={waUrl}
        phone={dentist.phone ?? null}
      />

      <OtherAreas areas={cityAreas} cityName={dentistCityConfig.cityName} currentAreaSlug={areaSlug} />

      <footer style={{ background: '#0A1628', padding: '24px 20px', color: 'rgba(255,255,255,0.6)', textAlign: 'center', marginTop: 40 }}>
        <p style={{ fontSize: 13 }}>© {new Date().getFullYear()} DentistIn. All rights reserved.</p>
      </footer>

      <style>{`
        html { scroll-behavior: smooth; }
        @keyframes profilePulse { 0% { transform: scale(1); opacity: 0.7; } 70%, 100% { transform: scale(2.4); opacity: 0; } }

        .profile-main { padding-bottom: 40px; }

        /* Cover heights — mobile-first */
        .profile-cover-wrap { height: 190px; }
        .profile-cover-empty { height: 150px; }
        .profile-cover-collage { display: grid; width: 100%; height: 100%; gap: 3px; }
        .profile-cover-single { grid-template-columns: 1fr; }
        .profile-cover-two { grid-template-columns: 1fr 1fr; }
        .profile-cover-grid { grid-template-columns: 2fr 1fr; grid-template-rows: 1fr 1fr; }
        .profile-cover-grid .profile-cover-hero { grid-row: 1 / 3; }

        /* Identity card overlapping the cover */
        .profile-identity {
          position: relative;
          margin-top: -32px;
          background: #fff;
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 16px;
          display: flex;
          gap: 16px;
          align-items: flex-start;
          box-shadow: 0 4px 18px rgba(15,23,42,0.06);
        }
        .profile-avatar {
          width: 72px; height: 72px; flex-shrink: 0;
          border-radius: 16px;
          border: 3px solid #fff;
          margin-top: -36px;
          overflow: hidden;
          display: flex; align-items: center; justify-content: center;
          box-shadow: 0 4px 12px rgba(15,23,42,0.14);
        }
        .profile-identity-info { flex: 1; min-width: 0; }
        .profile-hero-cta-desktop { display: none; flex-direction: column; gap: 10px; min-width: 190px; }

        .profile-intro-stack { display: flex; flex-direction: column; gap: 12px; margin-top: 14px; }

        .profile-sections { padding-bottom: 24px; }
        .profile-section {
          padding: 28px 0;
          border-top: 1px solid var(--border);
          scroll-margin-top: 80px;
        }
        .profile-section:first-child { border-top: none; }
        .profile-section-title {
          font-family: var(--font-heading);
          font-weight: 800;
          font-size: 20px;
          margin-bottom: 14px;
          color: ${NAVY};
        }

        .profile-treatment-row {
          display: flex; align-items: center; justify-content: space-between;
          padding: 14px 18px;
          background: #fff; border: 1px solid var(--border); border-radius: 12px;
          text-decoration: none; color: var(--text);
          transition: border-color 0.15s, box-shadow 0.15s, transform 0.15s;
          gap: 12px;
        }
        .profile-treatment-row:hover {
          border-color: ${TEAL};
          box-shadow: 0 2px 8px rgba(24,119,242,0.12);
          transform: translateY(-1px);
        }
        .profile-treatment-cta {
          font-size: 13px; font-weight: 700; color: ${TEAL_DARK};
          opacity: 0; transition: opacity 0.15s; white-space: nowrap;
        }
        .profile-treatment-row:hover .profile-treatment-cta { opacity: 1; }

        .profile-map-frame iframe { width: 100%; height: 100%; border: 0; display: block; }

        /* Desktop */
        @media (min-width: 769px) {
          .profile-cover-wrap { height: 280px; }
          .profile-cover-empty { height: 220px; }
          .profile-identity { padding: 20px 24px; align-items: center; }
          .profile-avatar { width: 84px; height: 84px; }
          .profile-hero-cta-desktop { display: flex; }
          .profile-section-title { font-size: 22px; }
        }
        @media (max-width: 768px) {
          .profile-main { padding-bottom: calc(92px + env(safe-area-inset-bottom, 0px)); }
          .profile-identity-info { text-align: center; }
          .profile-identity {
            flex-direction: column; align-items: center; text-align: center;
          }
          .profile-avatar { margin-top: -52px; align-self: center; }
          .profile-identity-info p { justify-content: center; }
          .profile-treatment-cta { opacity: 0.7; }
        }
      `}</style>
    </>
  )
}
