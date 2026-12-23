import type { Metadata } from 'next'
import Link from 'next/link'
import SignOutButton from './SignOutButton'

// Where the clinic dashboard sends a dentist whose profile is switched off
// (dentists.is_active = false, e.g. paused by the team). Until 23 Dec 2026 this
// route did not exist, so those dentists landed on a 404.

export const metadata: Metadata = {
  title: 'Your Profile Is Paused',
  robots: { index: false, follow: false },
}

export default function PendingPage() {
  return (
    <main style={{ minHeight: '100vh', background: '#F8FAFC', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, fontFamily: 'var(--font-body)' }}>
      <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 16, padding: '28px 24px', maxWidth: 420, width: '100%', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div aria-hidden="true" style={{ width: 56, height: 56, borderRadius: '50%', background: '#EAF2FE', color: '#1877F2', display: 'grid', placeItems: 'center', fontSize: 26, margin: '0 auto' }}>⏸</div>
        <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 22, color: '#0F172A', margin: 0 }}>Your Profile Is Paused</h1>
        <p style={{ fontSize: 15, color: '#475569', lineHeight: 1.6, margin: 0 }}>
          Your clinic profile is not active right now, so patients can&apos;t see it and the dashboard is closed.
          Contact our team and we&apos;ll help you switch it back on.
        </p>
        <Link href="/contact" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 48, borderRadius: 12, background: '#1877F2', color: '#fff', fontWeight: 700, fontSize: 15, textDecoration: 'none' }}>Contact Us</Link>
        <SignOutButton />
      </div>
    </main>
  )
}
