import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import { getViewerDentist, ui } from '@/lib/national'
import TagSettingsForm from './TagSettingsForm'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: { absolute: 'Tag Settings | dentistIN' },
  robots: { index: false, follow: false },
}

// Settings › Tags (Tag Colleagues, 9 Dec 2026, approved mockup screen 4).
// Same settings as the app's Tag Settings screen; data from /api/tags/settings.
export default async function TagSettingsPage() {
  const viewer = await getViewerDentist()
  if (!viewer) redirect('/for-dentists/login?next=/professional/me/tags')
  return (
    <NationalShell badge="Tags">
      <main style={{ maxWidth: 640, margin: '0 auto', padding: '32px 16px 64px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <header>
          <h1 style={{ ...ui.h1, margin: '0 0 6px' }}>Tag Settings</h1>
          <p style={{ fontSize: 14, color: '#475569', lineHeight: 1.6, margin: 0 }}>
            Colleagues can tag you in a case or post, or @mention you in a reply. You get an alert, and tagged cases show on your profile under Tagged. You decide who can tag you.
          </p>
        </header>
        <TagSettingsForm profileHref={`/professional/${viewer.slug}#tagged`} />
      </main>
    </NationalShell>
  )
}
