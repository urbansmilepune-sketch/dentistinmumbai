import type { Metadata } from 'next'
import Link from 'next/link'
import { headers } from 'next/headers'
import { getCityBySlug, cityBrandName, cityBrandTld, cityOrigin } from '@/config/cities'
import { COMPANY, COMPANY_ADDRESS_ONE_LINE, legalSite } from '@/config/company'

async function resolveSite() {
  const h = await headers()
  const city = getCityBySlug(h.get('x-city-slug'))
  return legalSite(city, h.get('x-is-national') === '1', { name: cityBrandName(city), tld: cityBrandTld(city), origin: cityOrigin(city) })
}

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const site = await resolveSite()
  return {
    // Domain suffix comes from the root layout's title template.
    title: 'Terms of Use',
    description: `Terms of Use for ${site.domain} — rules governing your use of our dental directory platform.`,
    alternates: { canonical: `${site.origin}/terms` },
  }
}

function sectionsFor(cityName: string, domain: string) {
  return [
    { title: '1. Acceptance of Terms', content: `By accessing or using ${domain}, you agree to be bound by these Terms of Use. If you do not agree, please do not use the platform. These terms apply to all visitors, patients, and dental professionals using the platform.` },
    { title: '2. Platform Description', content: `${domain} is a dental directory and booking platform that connects patients with dental clinics in ${cityName}. We are not a healthcare provider. We do not provide medical advice. All clinical decisions are the responsibility of the treating dentist.` },
    { title: '3. Patient Responsibilities', content: 'As a patient using this platform, you agree to: provide accurate personal information when booking appointments; attend booked appointments or cancel with reasonable notice; not misuse the review system by submitting false or defamatory reviews; not contact dentists for non-dental purposes.' },
    { title: '4. Dentist Responsibilities', content: 'Dental professionals listed on our platform agree to: maintain valid State Dental Council registration at all times; provide accurate clinic information including fees, hours, and services; respond to patient enquiries in a timely and professional manner; not engage in misleading advertising or false claims on their profile.' },
    { title: '5. Appointments and Bookings', content: `Appointments made through ${domain} are requests that must be confirmed by the clinic. We are not responsible for missed, cancelled, or rescheduled appointments. Any disputes about appointments are between the patient and the clinic directly.` },
    { title: '6. Reviews and Content', content: 'Reviews submitted to our platform must be genuine patient experiences. We reserve the right to moderate, edit, or remove reviews that violate our community guidelines, contain false information, or are submitted in bad faith. Dentists may not submit reviews for their own clinics.' },
    { title: '7. Dentist Posts, Cases and Messages', content: 'Dentists who share cases, posts, replies, photos or messages, on the website or in the dentistIN app, agree not to post anything abusive, harassing, hateful, sexual, misleading or unlawful, and not to post anything that identifies a patient (face, name or phone number) without consent. We have zero tolerance for objectionable content or abusive users. Any dentist can report content or block another dentist from inside the app. We review reports within 24 hours, remove content that breaks these rules, and suspend or remove the accounts of dentists who post it.' },
    { title: '8. Intellectual Property', content: `All content on ${domain} including text, design, logos, and code is owned by ${COMPANY.legalName}. You may not reproduce, distribute, or create derivative works without explicit written permission.` },
    { title: '9. Limitation of Liability', content: `${domain} is provided "as is". We make no warranties about the accuracy, completeness, or availability of information. We are not liable for any damages arising from your use of the platform, including treatment outcomes, appointment failures, or data loss.` },
    { title: '10. Governing Law', content: 'These Terms are governed by the laws of India. Any disputes shall be subject to the exclusive jurisdiction of courts in Pune, Maharashtra.' },
    { title: '11. Changes to Terms', content: 'We reserve the right to update these Terms at any time. Continued use of the platform after changes constitutes acceptance. We will notify registered users of material changes by email.' },
  ]
}

export default async function TermsPage() {
  const site = await resolveSite()
  const SECTIONS = sectionsFor(site.area, site.domain)

  return (
    <>
      <header style={{ background: '#fff', borderBottom: '1px solid var(--border)', position: 'sticky', top: 0, zIndex: 100 }}>
        <nav className="container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 68 }}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, background: 'var(--blue)', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800, fontFamily: 'var(--font-heading)', fontSize: 18 }}>D</div>
            <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 17 }}>{site.brandName}<span style={{ color: 'var(--blue)' }}>{site.brandTld}</span></span>
          </Link>
        </nav>
      </header>

      <main style={{ background: 'var(--bg)', minHeight: '100vh', padding: '72px 20px' }}>
        <div className="container" style={{ maxWidth: 760 }}>
          <div style={{ marginBottom: 40 }}>
            <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(1.8rem, 4vw, 2.5rem)', marginBottom: 8 }}>Terms of Use</h1>
            <p style={{ color: 'var(--muted)', fontSize: 14 }}>Last updated: December 2026</p>
          </div>

          <div style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 16, padding: '48px' }}>
            {SECTIONS.map((section, i) => (
              <div key={i} style={{ marginBottom: 28 }}>
                <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 18, marginBottom: 10 }}>{section.title}</h2>
                <p style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.8 }}>{section.content}</p>
              </div>
            ))}
            <div style={{ marginTop: 8, paddingTop: 20, borderTop: '1px solid var(--border)', fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.8 }}>
              <strong>{COMPANY.legalName}</strong><br />
              {COMPANY_ADDRESS_ONE_LINE}<br />
              <a href={`mailto:${site.email}`} style={{ color: 'var(--blue)' }}>{site.email}</a>
              {site.national && <> · <a href={COMPANY.phoneHref} style={{ color: 'var(--blue)' }}>{COMPANY.phoneDisplay}</a></>}
            </div>
          </div>
        </div>
      </main>

      <footer style={{ background: '#0A1628', padding: '32px 20px', color: 'rgba(255,255,255,0.6)', textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 24, marginBottom: 8, flexWrap: 'wrap' }}>
          <Link href="/privacy" style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>Privacy Policy</Link>
          <Link href="/child-safety" style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>Child Safety</Link>
          <Link href="/contact" style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>Contact</Link>
        </div>
        <p style={{ fontSize: 13 }}>© {new Date().getFullYear()} DentistIn. All rights reserved.</p>
      </footer>
    </>
  )
}
