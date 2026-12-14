/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped (no generated DB types in this repo) */
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import { adminDb, getViewerDentist, isMissingColumnError, isNationalRequest, ui } from '@/lib/national'
import { consultantsEnabled } from '@/lib/consultants'
import SetupForm from './SetupForm'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: { absolute: 'My consultant profile | Dentist In India' },
  robots: { index: false, follow: false },
}

// Consultant setup (screen 7 of the approved mockup). Works before
// CONSULTANTS_ENABLED so the Pune pilot consultants can list their days first.
export default async function SetupPage() {
  if (!(await isNationalRequest())) notFound()
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next="/consultants/setup" title="Listing your visit days is for dentists" />

  const db = adminDb()
  const [prof, days, areas, fees] = await Promise.all([
    db.from('consultant_profiles').select('*').eq('dentist_id', viewer.id).maybeSingle(),
    db.from('consultant_visit_days').select('*').eq('consultant_id', viewer.id).order('weekday'),
    viewer.city
      ? db.from('areas').select('id, name').eq('city', viewer.city).eq('is_active', true).order('name').limit(500)
      : Promise.resolve({ data: [] as Array<{ id: string; name: string }>, error: null }),
    db.from('consultant_fees').select('name, fee_type, amount, unit').eq('consultant_id', viewer.id).order('sort'),
  ])
  if (isMissingColumnError(prof.error)) {
    return (
      <NationalShell badge="Consultants">
        <main style={{ ...ui.page, maxWidth: 640 }}><div style={ui.card}><p style={{ ...ui.sub, margin: 0 }}>Consultant listing opens soon.</p></div></main>
      </NationalShell>
    )
  }
  const p = prof.data as Record<string, any> | null

  return (
    <NationalShell badge="Consultants">
      <main style={{ ...ui.page, maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <h1 style={ui.h1}>My Consultant Profile</h1>
          <p style={ui.sub}>Do you visit other clinics as an endodontist, implantologist, orthodontist or oral surgeon? List the days and areas once. GP dentists near you can then request a visit, and you answer on WhatsApp with one tap.</p>
        </div>
        {!viewer.is_verified && (
          <div style={{ background: '#FFF7E6', color: '#78350F', borderRadius: 12, padding: 14, fontSize: 14 }}>
            GPs see your listing once DentistIn has checked your State Dental Council registration number. Add it to your profile if you haven&apos;t; we usually check within a day.
          </div>
        )}
        {p && consultantsEnabled() && (
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 14 }}>
            <Link href={`/consultants/${viewer.slug}`} style={{ color: '#1D4ED8', fontWeight: 700 }}>How GPs See You ›</Link>
            <Link href="/consultants/requests" style={{ color: '#1D4ED8', fontWeight: 700 }}>My Requests ›</Link>
          </div>
        )}
        <SetupForm
          areas={((areas.data || []) as Array<{ id: string; name: string }>)}
          initial={{
            specialties: p?.specialties || [],
            takes_referrals: p ? p.takes_referrals !== false : true,
            paused: !!p?.paused,
            note: p?.note || '',
            days: ((days.data || []) as Array<Record<string, any>>).map(d => ({ weekday: d.weekday, area_id: d.area_id, area_name: d.area_name, start_time: d.start_time, end_time: d.end_time })),
            fees: (fees.error ? [] : (fees.data || []) as Array<Record<string, any>>).map(f => ({ name: f.name, type: f.fee_type === 'percent' ? 'percent' as const : 'fixed' as const, amount: f.amount ?? null, unit: f.unit || 'per tooth' })),
            visit_charge: typeof p?.visit_charge === 'number' && p.visit_charge > 0 ? p.visit_charge : null,
            open_to_negotiation: p?.open_to_negotiation !== false,
            active: p?.active !== false,
          }}
          saved={!!p}
        />
      </main>
    </NationalShell>
  )
}
