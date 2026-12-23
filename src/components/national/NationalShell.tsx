import Link from 'next/link'
import BrandLogo from './BrandLogo'
import AlertBell from './AlertBell'
import MessagesIcon from './MessagesIcon'
import { COMPANY, COMPANY_ADDRESS_ONE_LINE } from '@/config/company'

// Shared header + footer for the dentistinindia.in dentist network.
//
// v1 (Nov 2026): the national site is the dentists' own platform again,
// so the header carries the four network sections. It deliberately does
// not read auth (no per-render cookie read on every national page); the
// "For dentists" link goes to /claim, which handles signed-in and
// signed-out visitors itself.
//
// Booking never happens here: patient actions link out to the dentist's
// city site.

interface Props {
  /** Optional pill next to the logo naming the current section. */
  badge?: string
  /** Replaces the "For dentists" button on the right of the header (the
   *  home page puts "For patients" there when signed out, and "My clinic"
   *  plus the dentist's photo when signed in). */
  right?: React.ReactNode
  /** Hide the Cases / Events / Find an expert links (signed-out home). */
  hideNav?: boolean
  children: React.ReactNode
}

const BASE_NAV = [
  { href: '/cases', label: 'Cases' },
  { href: '/events', label: 'Events' },
  { href: '/products', label: 'Products' },
  { href: '/experts', label: 'Find an Expert' },
]
// "Consultants" (find a visiting consultant, 1 Dec 2026) shows once CONSULTANTS_ENABLED=true.
// "Jobs" (dentist jobs board, 4 Dec 2026) shows once JOBS_ENABLED=true.
// "Communities" (dentist-run communities, 6 Dec 2026) shows once COMMUNITIES_ENABLED=true.
const NAV = [
  ...BASE_NAV,
  ...(process.env.COMMUNITIES_ENABLED === 'true' ? [{ href: '/communities', label: 'Communities' }] : []),
  ...(process.env.JOBS_ENABLED === 'true' ? [{ href: '/jobs', label: 'Jobs' }] : []),
  ...(process.env.CONSULTANTS_ENABLED === 'true' ? [{ href: '/consultants', label: 'Consultants' }] : []),
]

const FOOTER_LINKS = [
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
  { href: '/child-safety', label: 'Child Safety' },
]

export default function NationalShell({ badge, right, hideNav, children }: Props) {
  return (
    <div style={{ background: '#F8FAFC', color: '#0F1923', fontFamily: 'var(--font-body)', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <nav data-site-header style={{ position: 'sticky', top: 0, zIndex: 50, background: '#fff', borderBottom: '1px solid #E2E8F0', padding: '10px 16px' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#0F1923', textDecoration: 'none', minHeight: 44 }}>
            <BrandLogo height={36} />
            {badge && (
              <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', background: '#EFF6FF', color: '#1D4ED8', borderRadius: 999, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                {badge}
              </span>
            )}
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
            {!hideNav && NAV.map(n => (
              <Link key={n.href} href={n.href} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 10px', fontSize: 14, fontWeight: 600, color: '#334155', textDecoration: 'none' }}>
                {n.label}
              </Link>
            ))}
            <MessagesIcon />
            <AlertBell />
            {right ?? (
              <Link href="/claim" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 40, padding: '0 14px', marginLeft: 4, borderRadius: 8, background: '#1D4ED8', color: '#fff', fontSize: 14, fontWeight: 700, textDecoration: 'none' }}>
                For Dentists
              </Link>
            )}
          </div>
        </div>
      </nav>

      <div style={{ flex: 1 }}>{children}</div>

      <footer style={{ background: '#0F1923', color: '#94A3B8', padding: '24px 16px', fontSize: 13 }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', display: 'flex', gap: 16, flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            {NAV.map(n => (
              <Link key={n.href} href={n.href} style={{ color: '#CBD5E1', textDecoration: 'none', fontWeight: 600 }}>{n.label}</Link>
            ))}
            <Link href="/cities" style={{ color: '#CBD5E1', textDecoration: 'none', fontWeight: 600 }}>All Cities</Link>
          </div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            {FOOTER_LINKS.map(n => (
              <Link key={n.href} href={n.href} style={{ color: '#CBD5E1', textDecoration: 'none' }}>{n.label}</Link>
            ))}
          </div>
        </div>
        {/* Who runs the site. Keeps the domain visibly tied to the company
            (Apple Developer org enrolment checks this). */}
        <div style={{ maxWidth: 1200, margin: '16px auto 0', paddingTop: 16, borderTop: '1px solid #1E293B', lineHeight: 1.7 }}>
          <div style={{ color: '#CBD5E1' }}>
            DentistIn is operated by <strong style={{ color: '#fff' }}>{COMPANY.legalName}</strong>
          </div>
          <div>{COMPANY_ADDRESS_ONE_LINE}</div>
          <div>
            <a href={`mailto:${COMPANY.email}`} style={{ color: '#CBD5E1' }}>{COMPANY.email}</a>
            {' · '}
            <a href={COMPANY.phoneHref} style={{ color: '#CBD5E1' }}>{COMPANY.phoneDisplay}</a>
          </div>
          <div style={{ marginTop: 6 }}>© {new Date().getFullYear()} {COMPANY.legalName}. Book appointments on your city&apos;s DentistIn site.</div>
        </div>
      </footer>
    </div>
  )
}
