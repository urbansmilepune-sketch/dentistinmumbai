import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import NationalShell from '@/components/national/NationalShell'
import { readPrivacy } from '@/lib/networkPrivacy'
import { ui } from '@/lib/national'
import PrivacyForm from './PrivacyForm'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'What Others See | DentistIn India',
  robots: { index: false, follow: false },
}

// What Others See on dentistinindia.in (4 Dec 2026). Same switches as Me ›
// What Others See in the app. Saved with POST /api/me/privacy.
export default async function PrivacyPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) redirect('/for-dentists/login?next=/professional/me/privacy')
  const { data: dentist } = await supabase.from('dentists').select('slug, account_type, network_privacy')
    .eq('email', user.email).order('created_at', { ascending: true }).limit(1).maybeSingle()
  if (!dentist) redirect('/for-dentists/register')

  return (
    <NationalShell badge="What Others See">
      <main style={{ maxWidth: 640, margin: '0 auto', padding: '32px 16px 64px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <header>
          <h1 style={{ ...ui.h1, margin: '0 0 6px' }}>What Others See</h1>
          <p style={{ fontSize: 14, color: '#475569', lineHeight: 1.6, margin: 0 }}>
            Choose what other dentists see on your profile here and in the DentistIn app. Your clinic page for patients is not affected: patients still see your phone, fees and timings so they can book.
          </p>
        </header>
        <PrivacyForm initial={readPrivacy(dentist.network_privacy)} student={dentist.account_type === 'student'} />
        <div><Link href={`/professional/${dentist.slug}`} style={ui.btnGhost}>See My Profile as Others Do</Link></div>
      </main>
    </NationalShell>
  )
}
