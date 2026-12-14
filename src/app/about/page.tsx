import type { Metadata } from 'next'
import Link from 'next/link'
import { headers } from 'next/headers'
import { getCityBySlug, cityBrandName, cityBrandTld, cityOrigin, NATIONAL_ORIGIN } from '@/config/cities'
import NationalAbout from '@/components/national/NationalAbout'
import { COMPANY, COMPANY_ADDRESS_ONE_LINE, COMPANY_SOCIAL_LINKS } from '@/config/company'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const h = await headers()
  if (h.get('x-is-national') === '1') {
    const title = 'About Us | Dentist In India'
    const description = 'Dentist In India is a national dental network built by dental professionals — one verified platform for every Indian city, on a mission to make quality dental care accessible to every Indian.'
    const url = `${NATIONAL_ORIGIN}/about`
    return {
      title: { absolute: title }, description,
      alternates: { canonical: url },
      openGraph: { title, description, url, siteName: 'dentistinindia.in', type: 'website', locale: 'en_IN' },
      twitter: { card: 'summary', title, description },
    }
  }
  const city = getCityBySlug(h.get('x-city-slug'))
  const title = `About ${cityBrandName(city)}${cityBrandTld(city)}: who runs it and how we check dentists`
  const description = `${city.domain} is run by Dentaura Prime LLP, Pune. Every dentist's State Dental Council registration, clinic address and phone are checked before the profile goes live. Free for patients.`
  const url = `${cityOrigin(city)}/about`
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: city.domain, type: 'website', locale: 'en_IN' },
    twitter: { card: 'summary', title, description },
  }
}

export default async function AboutPage() {
  const h = await headers()
  // National parent gets the dedicated NationalAbout (mission, generic
  // "built by dental professionals" framing, platform-wide live stats).
  // The existing per-city copy below keeps shipping on dentistin[city].in
  // surfaces unchanged.
  if (h.get('x-is-national') === '1') {
    return <NationalAbout />
  }
  const city = getCityBySlug(h.get('x-city-slug'))
  const brand = `${cityBrandName(city)}${cityBrandTld(city)}`
  const origin = cityOrigin(city)

  return (
    <>
      <header style={{ background: '#fff', borderBottom: '1px solid var(--border)', position: 'sticky', top: 0, zIndex: 100 }}>
        <nav className="container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 68 }}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, background: 'var(--blue)', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800, fontFamily: 'var(--font-heading)', fontSize: 18 }}>D</div>
            <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 17 }}>{cityBrandName(city)}<span style={{ color: 'var(--blue)' }}>{cityBrandTld(city)}</span></span>
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Link href="/dentists" style={{ padding: '8px 16px', fontWeight: 500, fontSize: 14, color: 'var(--text-secondary)' }}>Find Dentists</Link>
            <Link href="/for-dentists" style={{ padding: '8px 16px', fontWeight: 500, fontSize: 14, color: 'var(--text-secondary)' }}>For Dentists</Link>
          </div>
        </nav>
      </header>

      <main style={{ background: 'var(--bg)', minHeight: '100vh' }}>
        {/* Who runs the site, as data for Google and AI assistants. Health
            sites are judged on who stands behind them (Dec 2026 SEO audit). */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Organization',
            name: brand,
            legalName: COMPANY.legalName,
            url: origin,
            email: `admin@${city.domain}`,
            telephone: COMPANY.phoneHref.replace('tel:', ''),
            address: {
              '@type': 'PostalAddress',
              streetAddress: COMPANY.street,
              addressLocality: COMPANY.locality,
              addressRegion: COMPANY.region,
              postalCode: COMPANY.postalCode,
              addressCountry: COMPANY.country,
            },
            areaServed: { '@type': 'City', name: city.cityName },
            parentOrganization: { '@type': 'Organization', name: 'DentistIn India', url: NATIONAL_ORIGIN, sameAs: COMPANY_SOCIAL_LINKS },
          }) }}
        />
        <section style={{ background: 'linear-gradient(135deg, #1877F2, #1877F2)', padding: '60px 20px' }}>
          <div className="container" style={{ textAlign: 'center' }}>
            <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(2rem, 4vw, 3rem)', color: '#fff', marginBottom: 16 }}>About {brand}</h1>
            <p style={{ color: 'rgba(255,255,255,0.85)', fontSize: 18, maxWidth: 560, margin: '0 auto' }}>
              A free dentist directory for {city.cityName}, run by {COMPANY.legalName}, Pune.
            </p>
          </div>
        </section>

        <section style={{ padding: '72px 20px' }}>
          <div className="container" style={{ maxWidth: 760 }}>
            <div style={{ background: '#fff', borderRadius: 16, border: '1px solid var(--border)', padding: '48px' }}>

              <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 24, marginBottom: 16 }}>What This Site Does</h2>
              <p style={{ fontSize: 16, color: 'var(--text-secondary)', lineHeight: 1.8, marginBottom: 32 }}>
                {city.domain} lists dentists in {city.cityName} by area and treatment, with their fees, timings, clinic address and registration number. You can book an appointment or WhatsApp the clinic for free. You pay the dentist at the clinic for treatment; we charge patients nothing.
              </p>

              <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 24, marginBottom: 16 }}>How We Check Dentists</h2>
              <ol style={{ fontSize: 16, color: 'var(--text-secondary)', lineHeight: 1.8, marginBottom: 32, paddingLeft: 22 }}>
                <li style={{ marginBottom: 8 }}>Every dentist gives us their State Dental Council registration number, and it is shown on their profile so you can check it yourself.</li>
                <li style={{ marginBottom: 8 }}>A dentist gets the Registration Verified tick only after we have checked that number with the council.</li>
                <li style={{ marginBottom: 8 }}>Each profile shows the clinic address, map location and phone, so you can reach the clinic directly.</li>
                <li style={{ marginBottom: 8 }}>Fees are the ones the dentist publishes. Your final cost is set by the dentist after a check-up.</li>
                <li>Profiles with too little information are kept out of Google until the dentist completes them.</li>
              </ol>

              <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 24, marginBottom: 16 }}>Who Runs It</h2>
              <p style={{ fontSize: 16, color: 'var(--text-secondary)', lineHeight: 1.8, marginBottom: 32 }}>
                {city.domain} is part of the DentistIn network of city sites and <a href={NATIONAL_ORIGIN} style={{ color: 'var(--blue)' }}>dentistinindia.in</a>, the network where dentists across India share cases. It is operated by {COMPANY.legalName}, a Pune company built with practising dentists.
              </p>

              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 32 }}>
                <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 24, marginBottom: 16 }}>Contact Us</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  <div><strong>{COMPANY.legalName}</strong></div>
                  <div>{COMPANY_ADDRESS_ONE_LINE}</div>
                  <div>📧 <a href={`mailto:admin@${city.domain}`} style={{ color: 'var(--blue)' }}>admin@{city.domain}</a></div>
                  <div>📞 <a href={COMPANY.phoneHref} style={{ color: 'var(--blue)' }}>{COMPANY.phoneDisplay}</a></div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer style={{ background: '#0A1628', padding: '32px 20px', color: 'rgba(255,255,255,0.6)', textAlign: 'center' }}>
        <p style={{ fontSize: 13 }}>© {new Date().getFullYear()} {COMPANY.legalName}. All rights reserved.</p>
      </footer>
    </>
  )
}
