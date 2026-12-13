import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import NationalShell from '@/components/national/NationalShell'
import { readPrivacy } from '@/lib/networkPrivacy'
import { ui } from '@/lib/national'
import PrivacyForm from './PrivacyForm'
import BlockedList from '@/app/account/BlockedList'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { drName } from '@/lib/dentistName'
import { cityNameOf } from '@/lib/national'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: { absolute: 'What Others See | DentistIn India' },
  robots: { index: false, follow: false },
}

// What Others See on dentistinindia.in (4 Dec 2026). Same switches as Me ›
// What Others See in the app. Saved with POST /api/me/privacy.
export default async function PrivacyPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) redirect('/for-dentists/login?next=/professional/me/privacy')
  const { data: dentist } = await supabase.from('dentists').select('id, slug, account_type, network_privacy')
    .eq('email', user.email).order('created_at', { ascending: true }).limit(1).maybeSingle()
  if (!dentist) redirect('/for-dentists/register')
  const db = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const { data: blockRows, error: blockErr } = await db.from('dentist_blocks')
    .select('blocked_id, created_at, dentist:blocked_id(name, city)')
    .eq('blocker_id', dentist.id).order('created_at', { ascending: false }).limit(200)
  const blocked = (blockErr ? [] : (blockRows || []) as unknown as Array<{ blocked_id: string; dentist: { name?: string; city?: string } | null }>)
    .map(r => ({ id: r.blocked_id, name: drName(r.dentist?.name), city: cityNameOf(r.dentist?.city ?? null) }))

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
        <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: '12px 16px' }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: 0.4, margin: '2px 0 6px' }}>Blocked Dentists</div>
          <p style={{ fontSize: 12.5, color: '#64748B', margin: '0 0 8px' }}>You don&apos;t see their cases, posts or replies, and you can&apos;t message each other. They aren&apos;t told. To block someone, open their profile and press Block.</p>
          <BlockedList initial={blocked} />
        </section>
        <div><Link href={`/professional/${dentist.slug}`} style={ui.btnGhost}>See My Profile as Others Do</Link></div>
      </main>
    </NationalShell>
  )
}
