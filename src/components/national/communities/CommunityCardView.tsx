import Link from 'next/link'
import type { CommunityCard } from '@/lib/communities'
import CommunityTile from './CommunityTile'
import JoinButton from './JoinButton'
import { BLUE, c } from './styles'

// One community in a list: my communities (with unread count) or a suggestion (with Join).
export default function CommunityCardView({ card, signedIn }: { card: CommunityCard; signedIn: boolean }) {
  const member = card.role && card.role !== 'pending'
  const line = [
    `${card.members.toLocaleString('en-IN')} member${card.members === 1 ? '' : 's'}`,
    card.privacyLabel,
    card.place,
    card.friends ? `${card.friends} you follow ${card.friends === 1 ? 'is' : 'are'} in it` : null,
  ].filter(Boolean).join(' · ')
  return (
    <div style={{ ...c.card, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Link href={`/c/${card.slug}`} style={{ display: 'flex', gap: 12, alignItems: 'center', color: '#0F1923', textDecoration: 'none' }}>
        <CommunityTile name={card.name} initials={card.initials} />
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontWeight: 700, fontSize: 15.5 }}>{card.name}</span>
          <span style={{ fontSize: 13, color: '#475569' }}>{card.kindLabel} · {line}</span>
        </span>
        {member && card.unread > 0 && (
          <span aria-label={`${card.unread} new`} style={{ background: BLUE, color: '#fff', fontSize: 12, fontWeight: 800, borderRadius: 999, padding: '3px 9px' }}>{card.unread}</span>
        )}
        {card.role === 'pending' && <span style={c.tag('#FEF3C7', '#92400E')}>Request Sent</span>}
      </Link>
      {!card.role && (
        signedIn
          ? <JoinButton communityId={card.id} slug={card.slug} privacy={card.privacy} full />
          : <Link href={`/for-dentists/login?next=${encodeURIComponent(`/c/${card.slug}`)}`} style={{ ...c.btnGhost, width: '100%', boxSizing: 'border-box' }}>Sign In To Join</Link>
      )}
    </div>
  )
}
