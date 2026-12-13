import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import MdsDaily from '@/components/national/mds/MdsDaily'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { getOrCreateInviteCode } from '@/lib/invites'
import { collegeRanking, loadDaily, mdsEnabled } from '@/lib/mdsDaily'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Daily MDS Question | dentistIN' }, robots: { index: false, follow: false } }

// /mds  Daily MDS Question (12 Dec 2026): today's question, streak, reminder
// and this week's college ranking.
export default async function MdsPage() {
  if (!(await isNationalRequest())) notFound()
  if (!mdsEnabled()) notFound()
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next="/mds" title="The Daily MDS Question is for dental students and dentists" />
  const [view, ranking, code] = await Promise.all([loadDaily(viewer.id), collegeRanking(), getOrCreateInviteCode(viewer.id).catch(() => null)])
  // Hidden until the app has 100 students (Ashish, 13 Dec 2026).
  if (!view.launch.launched) notFound()
  const inviteUrl = code ? `${NATIONAL_ORIGIN}/invite/${code}` : `${NATIONAL_ORIGIN}/join`
  return (
    <NationalShell badge="MDS">
      <main style={{ ...ui.page, maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <h1 style={{ ...ui.h1, marginBottom: 4 }}>Daily MDS Question</h1>
          <p style={{ ...ui.sub, margin: 0 }}>2 questions a day and a Weekly Case, prepared by dentistIN. Takes a minute.</p>
        </div>
        <MdsDaily initial={view} ranking={{ ready: ranking.ready, rows: ranking.rows }} inviteUrl={inviteUrl} />
      </main>
    </NationalShell>
  )
}
