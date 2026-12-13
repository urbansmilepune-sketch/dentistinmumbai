import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import Avatar from '@/components/national/home/Avatar'
import VerifiedBadge from '@/components/national/VerifiedBadge'
import PostCard from '@/components/national/communities/PostCard'
import PostMenu from '@/components/national/communities/PostMenu'
import ReplyBox from '@/components/national/communities/ReplyBox'
import ReplyBody from '@/components/national/communities/ReplyBody'
import { c, timeAgo } from '@/components/national/communities/styles'
import { adminDb, getViewerDentist, isNationalRequest } from '@/lib/national'
import { communitiesEnabled, isManager, isMember, loadCommunity, loadPost, postWithReplies, roleIn } from '@/lib/communities'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Community Post | DentistIn India' }, robots: { index: false, follow: false } }

// /c/<slug>/p/<id>: one community post with its opinions (members only).
export default async function CommunityPostPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  if (!(await isNationalRequest()) || !communitiesEnabled()) notFound()
  const { slug, id } = await params
  const comm = await loadCommunity(slug)
  if (!comm || comm.status !== 'live') notFound()
  const raw = await loadPost(id)
  if (!raw || raw.community_id !== comm.id || raw.status === 'removed') notFound()
  const viewer = await getViewerDentist()
  if (!viewer) redirect(`/for-dentists/login?next=${encodeURIComponent(`/c/${slug}/p/${id}`)}`)
  const db = adminDb()
  const role = await roleIn(comm.id, viewer.id, db)
  if (!isMember(role)) redirect(`/c/${slug}`)
  if (raw.status === 'hidden' && !isManager(role) && raw.dentist_id !== viewer.id) notFound()
  const { post, replies } = await postWithReplies(raw, viewer.id, role, db)
  const isCase = post.kind === 'case' || post.kind === 'question'

  return (
    <NationalShell badge="Communities">
      <main style={{ maxWidth: 760, margin: '0 auto', padding: '16px 16px 64px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Link href={`/c/${comm.slug}`} style={{ color: '#1877F2', fontWeight: 700, fontSize: 14, textDecoration: 'none', minHeight: 36, display: 'inline-flex', alignItems: 'center' }}>← {comm.name}</Link>
        <PostCard post={post} slug={comm.slug} role={role} full />
        <h2 style={{ margin: '6px 0 0', ...c.section }}>{replies.length} {isCase ? `Opinion${replies.length === 1 ? '' : 's'}` : `Repl${replies.length === 1 ? 'y' : 'ies'}`}</h2>
        {isCase && post.mine && replies.some(r => !r.mine) && (
          <p style={{ margin: 0, ...c.muted }}>Tap Mark Helpful on the opinions that helped you. It shows on their profile.</p>
        )}
        {replies.map(r => {
          const actions = [
            ...(post.mine && !r.mine ? [r.helpful ? 'unhelpful' : 'helpful'] : []),
            ...(r.mine || isManager(role) ? ['delete'] : []),
            ...(!r.mine ? ['report'] : []),
          ] as Array<'helpful' | 'unhelpful' | 'delete' | 'report'>
          return (
            <div key={r.id} style={{ ...c.card, padding: 14, display: 'flex', flexDirection: 'column', gap: 8, borderColor: r.helpful ? '#86C5A4' : '#E2E8F0', opacity: r.hidden ? 0.7 : 1 }}>
              {r.hidden && <span style={c.tag('#FEE2E2', '#991B1B')}>Hidden after reports</span>}
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <Avatar name={r.author.name} photo={r.author.photo} size={34} />
                <div style={{ flex: 1, minWidth: 0, fontSize: 14 }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    {r.author.slug ? <Link href={`/professional/${r.author.slug}`} style={{ fontWeight: 700, color: '#0F1923', textDecoration: 'none' }}>{r.author.name}</Link> : <b>{r.author.name}</b>}
                    {r.author.verified && <VerifiedBadge size="sm" label="Verified" />}
                    {r.helpful && <span style={c.tag('#E8F6EF', '#0E6B44')}>Marked Helpful</span>}
                  </div>
                  <div style={{ fontSize: 12.5, color: '#64748B' }}>{[r.author.line, timeAgo(r.at)].filter(Boolean).join(' · ')}</div>
                </div>
                {post.mine && !r.mine && <PostMenu postId={post.id} replyId={r.id} actions={[r.helpful ? 'unhelpful' : 'helpful']} />}
                <PostMenu postId={post.id} replyId={r.id} actions={actions.filter(a => a !== 'helpful' && a !== 'unhelpful')} />
              </div>
              <ReplyBody key={`${r.id}:${r.body}`} replyId={r.id} body={r.body} mine={r.mine} edited={r.edited} />
            </div>
          )
        })}
        {!post.hidden && <ReplyBox postId={post.id} isCase={isCase} />}
      </main>
    </NationalShell>
  )
}
