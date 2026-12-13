import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect, notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import BriefCard from '@/components/national/home/BriefCard'
import { getViewerDentist, isNationalRequest } from '@/lib/national'
import { loadDailyBrief } from '@/lib/dailyBrief'
import { touchNetworkSeen } from '@/lib/networkAlerts'

// dentistinindia.in/brief (6 Dec 2026): the daily 2-minute brief on its own
// page: one case, one tip, one question. The same card sits on top of the
// signed-in home; this page is what a morning alert will open.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: { absolute: 'Your 2-Minute Brief | DentistIn India' },
  robots: { index: false, follow: false },
}

export default async function BriefPage() {
  if (!(await isNationalRequest())) redirect('/api/auth/india-handoff?next=brief')
  const viewer = await getViewerDentist()
  if (!viewer) redirect('/for-dentists/login?next=%2Fbrief')
  if (!viewer.is_active) notFound()
  const brief = await loadDailyBrief({ id: viewer.id })
  await touchNetworkSeen(viewer.id)
  return (
    <NationalShell>
      <main style={{ maxWidth: 640, margin: '0 auto', padding: '20px 16px 64px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <BriefCard brief={brief} dentistId={viewer.id} full />
        <p style={{ margin: 0, fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 1.6 }}>
          A new brief is ready every morning. That&apos;s all for today.
        </p>
        <Link href="/" style={{ alignSelf: 'center', fontSize: 14, fontWeight: 700, color: '#1D4ED8', textDecoration: 'none' }}>Home</Link>
      </main>
    </NationalShell>
  )
}
