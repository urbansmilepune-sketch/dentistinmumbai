// Landing page after leaving (or failing to open) an admin-opened clinic panel.
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Clinic Panel Closed', robots: { index: false, follow: false } }

const TEXT: Record<string, string> = {
  time: 'Your 30 minutes ended, so the clinic panel was closed.',
  expired: 'This link has expired. Open the clinic panel again from Admin.',
  used: 'This link was already used. Open the clinic panel again from Admin.',
  nodentist: 'This dentist could not be found.',
  signin: 'Could not open the clinic panel. Please try again from Admin.',
}

export default async function Left({ searchParams }: { searchParams: Promise<{ why?: string }> }) {
  const { why } = await searchParams
  const msg = (why && TEXT[why]) || 'You have left the clinic panel. This window is signed out.'
  return (
    <main style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: 'Inter, system-ui, sans-serif' }}>
      <div style={{ maxWidth: 440, textAlign: 'center', background: '#fff', border: '1px solid #E2E8F0', borderRadius: 16, padding: 28 }}>
        <div style={{ fontSize: 20, fontWeight: 800, color: '#0F172A' }}>Clinic Panel Closed</div>
        <p style={{ color: '#475569', fontSize: 15, lineHeight: 1.5 }}>{msg}</p>
        <p style={{ color: '#64748B', fontSize: 13 }}>You can close this window.</p>
      </div>
    </main>
  )
}
