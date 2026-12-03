import type { Metadata } from 'next'
import Link from 'next/link'
import NationalShell from '@/components/national/NationalShell'
import { getViewerDentist, ui } from '@/lib/national'
import DeleteAccountForm from './DeleteAccountForm'

// "Delete my account" (1 Dec 2026). Google Play needs a public web page for
// this, and the app opens the same page from Me > Settings. Signed-out
// visitors see what gets deleted and how to sign in to do it.

export const metadata: Metadata = {
  title: 'Delete Your DentistIn Account',
  description: 'How to delete your DentistIn dentist account and what happens to your data.',
  robots: { index: false, follow: true },
}

const li: React.CSSProperties = { marginBottom: 6 }

export default async function DeleteAccountPage() {
  const viewer = await getViewerDentist()
  return (
    <NationalShell>
      <main style={{ maxWidth: 600, margin: '0 auto', padding: '32px 16px 64px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h1 style={{ ...ui.h1, fontSize: 26 }}>Delete Your DentistIn Account</h1>

        <div style={ui.card}>
          <h2 style={{ ...ui.h2, fontSize: 16, marginBottom: 8 }}>Deleted Straight Away</h2>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14.5, color: '#334155', lineHeight: 1.55 }}>
            <li style={li}>Your cases, with their photos and discussion</li>
            <li style={li}>Your comments, posts and replies on other dentists&apos; cases</li>
            <li style={li}>Your likes, saved cases, follows and blocks</li>
          </ul>
        </div>

        <div style={ui.card}>
          <h2 style={{ ...ui.h2, fontSize: 16, marginBottom: 8 }}>Your Clinic Records</h2>
          <p style={{ ...ui.sub, fontSize: 14.5 }}>
            Patient records, prescriptions and bills you created are clinical records your clinic must keep. Within 7 days our team will email you to export them, then close your clinic page, dashboard and login.
          </p>
        </div>

        {viewer ? (
          <DeleteAccountForm name={viewer.name} email={viewer.email} />
        ) : (
          <div style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ ...ui.sub, fontSize: 14.5 }}>Sign in with your DentistIn email to delete your account.</p>
            <Link href={`/for-dentists/login?next=${encodeURIComponent('/delete-account')}`} style={ui.btn}>Sign In to Continue</Link>
            <p style={{ fontSize: 13, color: '#64748B', margin: 0 }}>
              Can&apos;t sign in? <Link href="/contact" style={{ color: '#1D4ED8', fontWeight: 700 }}>Contact us</Link> from your registered email and we&apos;ll delete it for you.
            </p>
          </div>
        )}
      </main>
    </NationalShell>
  )
}
