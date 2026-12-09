// /admin/sponsor-pack (9 Dec 2026): the Sponsor Audience numbers on a clean
// page, ready to "Save as PDF" and send to a brand. Admins only. Totals only.
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/adminAuth'
import { loadSponsor } from '@/lib/adminCeo'
import SponsorView from '../SponsorView'
import PrintButton from './PrintButton'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'dentistIN Audience For Sponsors', robots: { index: false, follow: false } }

export default async function SponsorPackPage() {
  const db = await requireAdmin()
  if (!db) redirect('/for-dentists/login')
  const data = await loadSponsor(db)
  return (
    <main style={{ maxWidth: 1100, margin: '0 auto', padding: '28px 24px 48px', fontFamily: 'var(--font-body)', color: '#0F172A', background: '#fff' }}>
      <style>{`@media print { .no-print { display: none !important } @page { margin: 12mm } body { -webkit-print-color-adjust: exact; print-color-adjust: exact } }`}</style>
      <div className="no-print" style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16 }}><PrintButton /></div>
      <SponsorView data={data} pack />
    </main>
  )
}
