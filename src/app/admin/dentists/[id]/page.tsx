// /admin/dentists/<id> (9 Dec 2026): everything about one dentist in one
// place: what they entered, what is missing, which features they use, an
// activity timeline and 12 weeks of active days. Admins only.
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { requireAdmin, adminRole } from '@/lib/adminAuth'
import { loadDentist360 } from '@/lib/adminCeo'
import Dentist360View from './Dentist360View'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Dentist · dentistIN Admin', robots: { index: false, follow: false } }

export default async function AdminDentist360Page({ params }: { params: Promise<{ id: string }> }) {
  const db = await requireAdmin()
  if (!db) redirect('/for-dentists/login')
  const { id } = await params
  const data = /^[0-9a-f-]{36}$/i.test(id) ? await loadDentist360(db, id) : null
  if (!data) {
    return (
      <div style={{ padding: 40, fontFamily: 'var(--font-body)' }}>
        <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 8 }}>Dentist Not Found</h1>
        <a href="/admin" style={{ color: '#1877F2', fontWeight: 600 }}>← Back To Admin</a>
      </div>
    )
  }
  const canOpenPanel = (await adminRole()) === 'superadmin'
  return <Dentist360View data={data} canOpenPanel={canOpenPanel} />
}
