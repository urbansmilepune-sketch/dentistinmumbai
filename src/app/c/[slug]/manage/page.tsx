import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import CommunityForm from '@/components/national/communities/CommunityForm'
import ManagePanel from '@/components/national/communities/ManagePanel'
import { c } from '@/components/national/communities/styles'
import { adminDb, getViewerDentist, isNationalRequest } from '@/lib/national'
import {
  COMMUNITY_KINDS, DEFAULT_RULES, PRIVACY_OPTIONS, communitiesEnabled, inviteStats, inviteUrl, isManager, loadCommunity, loadMembers, openReports, roleIn,
} from '@/lib/communities'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Manage Community | DentistIn India' }, robots: { index: false, follow: false } }

// /c/<slug>/manage: admin and moderators (6 Dec 2026, mockup screen 6).
export default async function ManageCommunityPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ new?: string }> }) {
  if (!(await isNationalRequest()) || !communitiesEnabled()) notFound()
  const { slug } = await params
  const sp = await searchParams
  const comm = await loadCommunity(slug)
  if (!comm || comm.status !== 'live') notFound()
  const viewer = await getViewerDentist()
  if (!viewer) redirect(`/for-dentists/login?next=${encodeURIComponent(`/c/${slug}/manage`)}`)
  const db = adminDb()
  const role = await roleIn(comm.id, viewer.id, db)
  if (!isManager(role)) redirect(`/c/${slug}`)
  const [stats, pending, reports, members] = await Promise.all([
    inviteStats(comm, db), loadMembers(comm.id, ['pending'], db), openReports(comm.id, db), loadMembers(comm.id, ['admin', 'moderator', 'member'], db),
  ])

  return (
    <NationalShell badge="Communities">
      <main style={{ maxWidth: 700, margin: '0 auto', padding: '16px 16px 64px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Link href={`/c/${comm.slug}`} style={{ color: '#1877F2', fontWeight: 700, fontSize: 14, textDecoration: 'none', minHeight: 36, display: 'inline-flex', alignItems: 'center' }}>← {comm.name}</Link>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: '#0F1923', fontFamily: 'var(--font-heading)' }}>Manage Community</h1>
          <p style={{ margin: '4px 0 0', ...c.muted }}>You are {role === 'admin' ? 'the admin' : 'a moderator'} · {comm.member_count} member{comm.member_count === 1 ? '' : 's'}</p>
        </div>
        {sp.new === '1' && (
          <p role="status" style={{ margin: 0, background: '#E8F6EF', color: '#14532D', borderRadius: 12, padding: '12px 14px', fontSize: 14.5, lineHeight: 1.5 }}>
            <b>{comm.name} is ready.</b> Share the invite link in your WhatsApp group so members can move over. Then post the first case or question so they find something inside.
          </p>
        )}
        <ManagePanel
          communityId={comm.id} name={comm.name} slug={comm.slug} inviteLink={inviteUrl(comm)} stats={stats}
          pending={pending} reports={reports} members={members} myRole={role!} meId={viewer.id}
        />
        {role === 'admin' && (
          <details style={{ ...c.card }}>
            <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: 16, minHeight: 32 }}>Edit Details And Rules</summary>
            <div style={{ marginTop: 14 }}>
              <CommunityForm
                kinds={COMMUNITY_KINDS.map(k => ({ slug: k.slug, label: k.label }))}
                privacy={PRIVACY_OPTIONS.map(p => ({ slug: p.slug, label: p.label, line: p.line }))}
                city={comm.city} defaultRules={DEFAULT_RULES} communityId={comm.id}
                initial={{ name: comm.name, about: comm.about || '', rules: comm.rules || '', kind: comm.kind, privacy: comm.privacy, college: comm.college || '' }}
              />
            </div>
          </details>
        )}
      </main>
    </NationalShell>
  )
}
