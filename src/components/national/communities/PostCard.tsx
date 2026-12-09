import Link from 'next/link'
import ProtectedPhoto from '@/components/national/ProtectedPhoto'
import Avatar from '@/components/national/home/Avatar'
import VerifiedBadge from '@/components/national/VerifiedBadge'
import { isManager, isMember, type PostView, type Role } from '@/lib/communities'
import PollBox from './PollBox'
import PostMenu from './PostMenu'
import { c, eventWhen, timeAgo } from './styles'

// One post in a community feed, or the full post on its own page (full).
export default function PostCard({ post, slug, role, full }: { post: PostView; slug: string; role: Role | null; full?: boolean }) {
  const href = `/c/${slug}/p/${post.id}`
  const manager = isManager(role)
  const actions = [
    ...(post.mine && (post.kind === 'case' || post.kind === 'question') ? [post.solved ? 'unsolve' : 'solve'] : []),
    ...(manager && !post.hidden ? [post.pinned ? 'unpin' : 'pin'] : []),
    ...(manager && post.hidden ? ['restore'] : []),
    ...(post.mine || manager ? ['delete'] : []),
    ...(!post.mine && isMember(role) ? ['report'] : []),
  ] as Array<'solve' | 'unsolve' | 'pin' | 'unpin' | 'delete' | 'restore' | 'report'>
  const body = !full && post.body.length > 280 ? post.body.slice(0, 270).trimEnd() + '…' : post.body
  return (
    <article style={{ ...c.card, padding: 14, display: 'flex', flexDirection: 'column', gap: 10, opacity: post.hidden ? 0.7 : 1 }}>
      {post.hidden && <span style={c.tag('#FEE2E2', '#991B1B')}>Hidden after reports · only you and moderators see it</span>}
      {post.pinned && !post.hidden && <span style={c.tag('#E6F0F9', '#0B5A96')}>Pinned</span>}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <Avatar name={post.author.name} photo={post.author.photo} size={38} />
        <div style={{ flex: 1, minWidth: 0, fontSize: 14 }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            {post.author.slug ? <Link href={`/professional/${post.author.slug}`} style={{ fontWeight: 700, color: '#0F1923', textDecoration: 'none' }}>{post.author.name}</Link> : <b>{post.author.name}</b>}
            {post.author.verified && <VerifiedBadge size="sm" label="Verified" />}
          </div>
          <div style={{ fontSize: 12.5, color: '#64748B' }}>{[post.author.line, timeAgo(post.at), post.kindLabel].filter(Boolean).join(' · ')}</div>
        </div>
        <PostMenu postId={post.id} actions={actions} afterDelete={full ? `/c/${slug}` : undefined} />
      </div>

      {post.event && (
        <div style={{ background: '#E6F0F9', borderRadius: 10, padding: '10px 12px', fontSize: 14, color: '#0B3A61' }}>
          <b>{eventWhen(post.event.at)}</b>{post.event.place ? ` · ${post.event.place}` : ''}
        </div>
      )}
      {post.title && (full ? <h1 style={{ margin: 0, fontSize: 20, lineHeight: 1.3, color: '#0F1923' }}>{post.title}</h1>
        : <Link href={href} style={{ fontWeight: 700, fontSize: 16, color: '#0F1923', textDecoration: 'none', lineHeight: 1.35 }}>{post.title}</Link>)}
      <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.55, color: '#1E293B', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{body}</p>
      {post.photos.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(post.photos.length, 2)}, minmax(0, 1fr))`, gap: 6 }}>
          {post.photos.map((u, i) => (
            // Full size opens the copy with the dentistIN mark (9 Dec 2026).
            <a key={u} href={`/api/photo-mark?src=cpost:${post.id}:${i}`} target="_blank" rel="noopener noreferrer">
              <ProtectedPhoto src={u} alt="Case photo" loading="lazy" style={{ width: '100%', height: full ? 260 : 150, objectFit: 'cover', borderRadius: 8, background: '#1E293B' }} />
            </a>
          ))}
        </div>
      )}
      {post.poll && <PollBox postId={post.id} options={post.poll.options} counts={post.poll.counts} myVote={post.poll.myVote} canVote={isMember(role)} />}
      {(post.tags.length > 0 || post.solved) && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {post.solved && <span style={c.tag('#E8F6EF', '#0E6B44')}>Solved</span>}
          {post.tags.map(t => <Link key={t} href={`/c/${slug}?tab=library&tag=${encodeURIComponent(t)}`} style={{ ...c.tag('#F1F4F8', '#334155'), textDecoration: 'none' }}>#{t}</Link>)}
        </div>
      )}
      {!full && (
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', fontSize: 13, color: '#475569', borderTop: '1px solid #EEF1F5', paddingTop: 10, flexWrap: 'wrap' }}>
          <span>{post.replies} {post.kind === 'case' || post.kind === 'question' ? 'Opinion' : 'Repl'}{post.kind === 'case' || post.kind === 'question' ? (post.replies === 1 ? '' : 's') : (post.replies === 1 ? 'y' : 'ies')}</span>
          {post.helpful > 0 && <span>{post.helpful} Marked Helpful</span>}
          <Link href={href} style={{ marginLeft: 'auto', color: '#1877F2', fontWeight: 700, textDecoration: 'none', minHeight: 32, display: 'inline-flex', alignItems: 'center' }}>
            {post.kind === 'case' || post.kind === 'question' ? 'Give Opinion' : 'Reply'}
          </Link>
        </div>
      )}
    </article>
  )
}
