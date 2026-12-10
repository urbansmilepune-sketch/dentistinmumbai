// Patient view of a No Clinic Yet dentist on their city site (9 Dec 2026,
// approved mockup GJ73Uyk8M89v2nmkBnwBtC artboard 4). Marked "Consultant
// Dentist · No Own Clinic". No Book button, fees, map or hours: patients send
// an enquiry, which opens WhatsApp without printing the number on the page.

import type { Metadata } from 'next'
import Link from 'next/link'
import SiteHeader from '@/components/SiteHeader'
import { cityOrigin, cityBrandName, NATIONAL_ORIGIN, type CityConfig } from '@/config/cities'
import { CONSULTANT_TAG, isIndexableConsultant } from '@/lib/consultant'
import { isCouncilChecked, councilLabel } from '@/lib/verification'
import { normalizeDrName, NAVY } from './profileTheme'
import ViewTracker from './ViewTracker'

const BLUE = '#1877F2'
const ORANGE = '#EF8232'

export const consultantTagStyle: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', fontSize: 12, fontWeight: 700, padding: '3px 9px', borderRadius: 6,
  background: '#FDE7D4', color: NAVY, border: `1px solid ${ORANGE}`, whiteSpace: 'nowrap',
}

function about(d: any): string {
  return String(d.professional_bio || d.bio || '').trim()
}

export function consultantMetadata(d: any, city: CityConfig, slug: string): Metadata {
  const name = normalizeDrName(d.name)
  const title = `${name}, Consultant Dentist in ${city.cityName} | ${cityBrandName(city)}`
  const spec = (Array.isArray(d.specialties) && d.specialties[0]) || d.qualifications || 'Dentist'
  const description = `${name}, ${spec} in ${city.cityName}. Consultant dentist with no own clinic: sees patients at partner clinics. Send an enquiry to ask where and when.`
  const url = `${cityOrigin(city)}/dentist/${slug}`
  const indexable = isIndexableConsultant(d)
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: cityBrandName(city), locale: 'en_IN', type: 'profile', ...(d.profile_photo ? { images: [{ url: d.profile_photo }] } : {}) },
    robots: { index: indexable, follow: true, googleBot: { index: indexable, follow: true } },
  }
}

export default function ConsultantProfile({ dentist: d, city }: { dentist: any; city: CityConfig }) {
  const name = normalizeDrName(d.name)
  const specialties: string[] = Array.isArray(d.specialties) ? d.specialties.filter(Boolean) : []
  const line = [d.qualifications, d.experience_years ? `${d.experience_years} yrs experience` : null, city.cityName].filter(Boolean).join(' · ')
  const bio = about(d)
  const initials = String(d.name || '').replace(/^\s*dr\b\.?\s*/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w: string) => w[0]?.toUpperCase()).join('')
  const enquiry = `/api/consultant-enquiry/${encodeURIComponent(d.slug)}`
  const card: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 16, padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }

  return (
    <>
      <ViewTracker dentistId={d.id} />
      <SiteHeader city={city} />
      <main style={{ background: 'var(--bg)', minHeight: '100vh', color: NAVY }}>
        <div className="container" style={{ maxWidth: 720, margin: '0 auto', padding: '20px 16px 48px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <nav aria-label="Breadcrumb" style={{ fontSize: 13, color: '#64748B' }}>
            <Link href="/" style={{ color: '#64748B', textDecoration: 'none' }}>Home</Link> ›{' '}
            <Link href="/dentists" style={{ color: '#64748B', textDecoration: 'none' }}>Dentists in {city.cityName}</Link> › {name}
          </nav>

          <section style={card}>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              {d.profile_photo
                ? <img src={d.profile_photo} alt={name} width={88} height={88} style={{ width: 88, height: 88, borderRadius: '50%', objectFit: 'cover', flex: 'none' }} />
                : <div aria-hidden="true" style={{ width: 88, height: 88, borderRadius: '50%', background: '#E2E8F0', color: '#475569', fontWeight: 800, fontSize: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{initials || 'Dr'}</div>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                <h1 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 24 }}>{name}</h1>
                {line && <span style={{ fontSize: 14, color: '#475569' }}>{line}</span>}
                <span style={consultantTagStyle}>{CONSULTANT_TAG}</span>
              </div>
            </div>
            <p style={{ margin: 0, background: '#F1F5F9', borderRadius: 10, padding: '12px 14px', fontSize: 14, lineHeight: 1.6 }}>
              {name} does not run an own clinic. They treat patients at other clinics as a visiting consultant. Send an enquiry and they will tell you where and when.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14 }}>
              {d.mci_number && (
                <span><b>Registration:</b> {d.mci_number}{isCouncilChecked(d) ? ` (checked with the ${councilLabel(d)})` : ''}</span>
              )}
              {specialties.length > 0 && <span><b>Specialty:</b> {specialties.join(', ')}</span>}
              {d.college && <span><b>Studied At:</b> {d.college}{d.graduation_year ? `, ${d.graduation_year}` : ''}</span>}
            </div>
            <a href={enquiry} rel="nofollow" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 48, borderRadius: 12, background: BLUE, color: '#fff', fontWeight: 800, fontSize: 15, textDecoration: 'none' }}>
              Send Enquiry
            </a>
            <span style={{ fontSize: 12.5, color: '#64748B', textAlign: 'center' }}>Opens WhatsApp with a ready message. No online booking: this dentist has no own clinic.</span>
          </section>

          {bio && (
            <section style={card}>
              <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 18 }}>About</h2>
              <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.7, whiteSpace: 'pre-line' }}>{bio}</p>
            </section>
          )}

          <section style={{ ...card, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 14 }}>Looking for a clinic you can book today?</span>
            <Link href="/dentists" style={{ fontSize: 14, fontWeight: 700, color: BLUE, textDecoration: 'none' }}>See Dentists in {city.cityName} →</Link>
          </section>
          <a href={`${NATIONAL_ORIGIN}/professional/${d.slug}`} style={{ fontSize: 13, color: '#64748B', textAlign: 'center' }}>Cases and professional profile on dentistinindia.in</a>
        </div>
      </main>
    </>
  )
}
