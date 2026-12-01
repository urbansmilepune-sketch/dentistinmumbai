import Link from 'next/link'
import NationalShell from './NationalShell'
import { COMPANY } from '@/config/company'

// dentistinindia.in /contact. Names the company that runs the site, with
// its registered address, email and phone (Apple Developer org enrolment
// checks the website is tied to the organisation, Dec 2026).

const card = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 16, padding: '24px' } as const
const label = { fontSize: 12, color: '#64748B', fontWeight: 600, marginBottom: 4 } as const
const link = { fontSize: 16, fontWeight: 700, color: '#1D4ED8', textDecoration: 'none' } as const

export default function NationalContact() {
  return (
    <NationalShell badge="Contact">
      <section style={{ padding: '48px 16px 64px' }}>
        <div style={{ maxWidth: 680, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ textAlign: 'center', marginBottom: 8 }}>
            <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 32, color: '#0F1923', marginBottom: 8 }}>Contact us</h1>
            <p style={{ fontSize: 16, color: '#475569', lineHeight: 1.6 }}>
              DentistIn is operated by {COMPANY.legalName}. We&apos;re here to help dentists, patients and partners.
            </p>
          </div>

          <div style={card}>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 18, color: '#0F1923', marginBottom: 16 }}>{COMPANY.legalName}</h2>
            <div style={{ display: 'grid', gap: 16 }}>
              <div>
                <div style={label}>Registered office</div>
                <address style={{ fontStyle: 'normal', fontSize: 15, color: '#0F1923', lineHeight: 1.6 }}>
                  {COMPANY.addressLines.map(l => <div key={l}>{l}</div>)}
                </address>
              </div>
              <div>
                <div style={label}>Email</div>
                <a href={`mailto:${COMPANY.email}`} style={link}>{COMPANY.email}</a>
              </div>
              <div>
                <div style={label}>Phone</div>
                <a href={COMPANY.phoneHref} style={link}>{COMPANY.phoneDisplay}</a>
              </div>
            </div>
          </div>

          <div style={card}>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 18, color: '#0F1923', marginBottom: 8 }}>Dentists</h2>
            <p style={{ fontSize: 14, color: '#475569', lineHeight: 1.6, marginBottom: 12 }}>
              Want to list your clinic or claim your profile? It&apos;s free.
            </p>
            <Link href="/claim" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 18px', borderRadius: 8, background: '#1D4ED8', color: '#fff', fontSize: 14, fontWeight: 700, textDecoration: 'none' }}>
              Claim your profile
            </Link>
          </div>

          <p style={{ fontSize: 13, color: '#64748B', textAlign: 'center' }}>
            Read our <Link href="/privacy" style={{ color: '#1D4ED8' }}>Privacy Policy</Link> and <Link href="/terms" style={{ color: '#1D4ED8' }}>Terms of Use</Link>.
          </p>
        </div>
      </section>
    </NationalShell>
  )
}
