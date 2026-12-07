import type { Metadata } from 'next'
import { getClinicOwner } from '@/lib/dentistSession'
import { loadLeafletClinic, loadSavedLeaflets, logoDataUri } from '@/lib/leafletsServer'
import LeafletsClient from './LeafletsClient'

// Dashboard > Patient Leaflets (6 Dec 2026, features dentists will love):
// standard aftercare sheets with the clinic's name, logo and phone, ready to
// send on WhatsApp or print. See src/lib/leaflets.ts.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Patient Leaflets', robots: { index: false, follow: false } }

export default async function LeafletsPage() {
  const owner = await getClinicOwner()
  if (!owner) return <p style={{ color: 'var(--muted)', fontSize: 14 }}>Please sign in again.</p>
  const [clinic, { saved, enabled }] = await Promise.all([loadLeafletClinic(owner.id), loadSavedLeaflets(owner.id)])
  const logo = await logoDataUri(clinic?.logo ?? null)
  return (
    <div style={{ maxWidth: 980, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 24, margin: '0 0 4px' }}>Patient Leaflets</h1>
        <p style={{ margin: 0, fontSize: 14, color: '#475569', lineHeight: 1.55 }}>
          Aftercare sheets with your clinic name, logo and phone, in 8 languages. Send one on WhatsApp after treatment as a picture or PDF, or print it. Edit any sheet so it matches how you practise.
        </p>
      </div>
      <LeafletsClient saved={saved} canSave={enabled} clinic={{ name: clinic?.name || 'Your Clinic', doctor: clinic?.doctor ?? null, phone: clinic?.phone ?? null, address: clinic?.address ?? null, logo }} />
    </div>
  )
}
