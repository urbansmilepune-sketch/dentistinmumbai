import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import { adminDb, getViewerDentist, ui } from '@/lib/national'
import { STATE_COUNCILS } from '@/lib/verification'
import { CITY_CONFIGS, type CitySlug } from '@/config/cities'
import SwitchForm from './SwitchForm'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: { absolute: 'Switch to Practising | DentistIn India' },
  robots: { index: false, follow: false },
}

// /professional/me/switch — a dental student becomes a registered dentist,
// with or without a clinic, or a no-clinic dentist adds their clinic
// (3 Dec 2026). Followers, cases and comments stay; a clinic goes live on
// its city site or dentistin.in.
export default async function SwitchPage() {
  const viewer = await getViewerDentist()
  if (!viewer) redirect('/for-dentists/login?next=/professional/me/switch')
  if (!viewer.student && !viewer.noClinic) {
    return (
      <NationalShell>
        <main style={{ ...ui.page, maxWidth: 560 }}>
          <h1 style={ui.h1}>You&apos;re Already Practising</h1>
          <p style={ui.sub}>Your profile is a practising dentist profile.</p>
          <p style={{ marginTop: 16 }}><Link href={`/professional/${viewer.slug}`} style={ui.btn}>My Profile</Link></p>
        </main>
      </NationalShell>
    )
  }
  const { data: me } = await adminDb().from('dentists').select('student_course, student_place').eq('id', viewer.id).maybeSingle()
  const cities = (Object.entries(CITY_CONFIGS) as Array<[CitySlug, { cityName: string; catchAll?: boolean }]>)
    .filter(([, c]) => !c.catchAll)
    .map(([slug, c]) => ({ slug, name: c.cityName }))
    .sort((a, b) => a.name.localeCompare(b.name))

  return (
    <NationalShell>
      <main style={{ ...ui.page, maxWidth: 600 }}>
        <h1 style={ui.h1}>{viewer.noClinic ? 'Add Your Clinic' : 'Switch to Practising'}</h1>
        <p style={{ ...ui.sub, marginBottom: 20 }}>
          {viewer.noClinic
            ? 'Add the clinic you practise at and patients can find and book you on your city site. Your followers, cases and comments stay with you.'
            : 'Congratulations! Add your registration, and your clinic if you have one. Your followers, cases and comments stay with you.'}
        </p>
        <SwitchForm councils={[...STATE_COUNCILS]} cities={cities} slug={viewer.slug} addClinicOnly={viewer.noClinic}
          mds={(me as { student_course?: string } | null)?.student_course === 'MDS'}
          placeHint={(me as { student_place?: string } | null)?.student_place || ''} />
      </main>
    </NationalShell>
  )
}
