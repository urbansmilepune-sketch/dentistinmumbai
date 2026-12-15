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
    title: 'Privacy Policy',
    description: `Privacy Policy Policy for ${site.domain} — how we collect, use and protect your data.`,
    alternates: { canonical: `${site.origin}/privacy` },
  }
}

function sectionsFor(domain: string, email: string) {
  return [
    {
      title: '1. Information We Collect',
      content: `When you use ${domain}, we may collect: your name, phone number, and email address when you book an appointment or submit an enquiry; your search queries and browsing behaviour on our platform; device and browser information for analytics purposes. We do not collect payment information — all payments (if any) are processed by Razorpay directly.`,
    },
    {
      title: '2. How We Use Your Information',
      content: `We use your information to: connect you with dental clinics you enquire about; send appointment confirmation and reminder messages via SMS or email; improve our platform based on usage patterns; send you relevant updates if you have opted in. We do not sell your personal data to any third party.`,
    },
    {
      title: '3. Information Shared with Dentists',
      content: `When you book an appointment or send an enquiry, your name, phone number, and email are shared with the relevant dental clinic. This is necessary to fulfil your booking. The clinic is responsible for their own data handling practices.`,
    },
    {
      title: '4. Enquiries Kept by Clinics',
      content: `Clinics on ${domain} can keep a simple record of people who call, message, walk in or book online before they become patients (an "enquiry"): name, phone number, how you heard of the clinic, the treatment you asked about, and notes of calls. Only that clinic and the team members it allows can see it; it is never shared with other clinics. A website booking from a new number is added to that clinic's record automatically. You can ask the clinic to erase your enquiry at any time: the clinic owner can erase it in one step, which removes your name, number, email and notes for good. Enquiries that did not go ahead are erased automatically after two years.`,
    },
    {
      title: '5. Cookies',
      content: `We use cookies to maintain your session, remember your preferences, and collect anonymous analytics data via Google Analytics 4. You can disable cookies in your browser settings, though this may affect platform functionality.`,
    },
    {
      title: '6. Data Security',
      content: `Your data is stored securely on Supabase (PostgreSQL) hosted on AWS infrastructure in the Mumbai region. We use industry-standard encryption in transit (HTTPS) and at rest. Access to personal data is restricted to authorised personnel only.`,
    },
    {
      title: '7. Your Rights',
      content: `You have the right to: access the personal data we hold about you; request correction of incorrect data; request deletion of your data; opt out of marketing communications. To exercise any of these rights, contact us at ${email}.`,
    },
    {
      title: '8. Third-Party Services',
      content: `We use the following third-party services: Google Analytics (usage analytics), Supabase (database), Razorpay (payments), MSG91 (SMS), Resend (email). Each has their own privacy policy which governs their use of data.`,
    },
    {
      title: '9. Changes to This Policy',
      content: `We may update this Privacy Policy from time to time. We will notify registered users of significant changes by email. Continued use of the platform after changes constitutes acceptance of the updated policy.`,
    },
    {
      title: '10. Contact',
      content: `For any privacy-related questions, contact us at ${email}.`,
    },
  ]
}

export default async function PrivacyPage() {
  const site = await resolveSite()
  const SECTIONS = sectionsFor(site.domain, site.email)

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
            <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(1.8rem, 4vw, 2.5rem)', marginBottom: 8 }}>Privacy Policy</h1>
            <p style={{ color: 'var(--muted)', fontSize: 14 }}>Last updated: December 2026</p>
          </div>

          <div style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 16, padding: '48px' }}>
            <p style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.8, marginBottom: 32 }}>
              {site.domain} is operated by Dentaura Prime LLP (&quot;we&quot;, &quot;our&quot;, &quot;us&quot;). This Privacy Policy explains how we collect, use, and protect your personal information when you use our platform.
            </p>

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
          <Link href="/terms" style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>Terms of Use</Link>
          <Link href="/child-safety" style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>Child Safety</Link>
          <Link href="/contact" style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>Contact</Link>
        </div>
        <p style={{ fontSize: 13 }}>© {new Date().getFullYear()} DentistIn. All rights reserved.</p>
      </footer>
    </>
  )
}
