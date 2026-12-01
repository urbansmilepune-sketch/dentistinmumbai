import type { Metadata } from 'next'
import Link from 'next/link'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import { getViewerDentist, cityNameOf, ui } from '@/lib/national'
import BlockedList from './BlockedList'

// Account settings for the network and the store app's Me > Settings
// (1 Dec 2026): blocked dentists (unblock) and Delete my account.

export const metadata: Metadata = { title: 'Account settings', robots: { index: false, follow: false } }

export default async function AccountPage() {
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next="/account" title="Sign in to see your account" />

  const db = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const { data, error } = await db.from('dentist_blocks')
    .select('blocked_id, created_at, dentist:blocked_id(name, slug, city)')
    .eq('blocker_id', viewer.id).order('created_at', { ascending: false }).limit(200)
  const blocked = (error ? [] : (data || []) as any[]).map(r => ({
    id: r.blocked_id as string, name: (r.dentist?.name as string) || 'Dentist', city: cityNameOf(r.dentist?.city),
  }))

  return (
    <NationalShell>
      <main style={{ maxWidth: 600, margin: '0 auto', padding: '32px 16px 64px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h1 style={{ ...ui.h1, fontSize: 26 }}>Account settings</h1>
        <p style={{ ...ui.sub, marginTop: -6 }}>{viewer.name} · {viewer.email}</p>

        <section style={ui.card}>
          <h2 style={{ ...ui.h2, fontSize: 16, marginBottom: 6 }}>Blocked dentists</h2>
          <p style={{ ...ui.sub, fontSize: 13.5, marginBottom: 10 }}>You don&apos;t see their cases, posts or comments. They aren&apos;t told.</p>
          <BlockedList initial={blocked} />
        </section>

        <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 style={{ ...ui.h2, fontSize: 16, margin: 0 }}>Delete my account</h2>
          <p style={{ ...ui.sub, fontSize: 13.5 }}>Removes your network profile content and starts closing your clinic account.</p>
          <Link href="/delete-account" style={{ ...ui.btnGhost, color: '#B91C1C', borderColor: '#FECACA', alignSelf: 'flex-start' }}>Delete my account</Link>
        </section>
      </main>
    </NationalShell>
  )
}
