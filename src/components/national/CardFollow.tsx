import FollowButton from './FollowButton'
import type { adminDb } from '@/lib/national'

// Follow button pinned to the top-right corner of a dentist card on
// /experts and /dentists (dentistinindia.in). The card itself stays one
// big link to the profile; this sits beside it (not inside it) so the
// button isn't a button nested in a link. The card's header row needs
// right padding (CARD_FOLLOW_SPACE) so a long name wraps before it.
// On the narrower /dentists cards it sits bottom-left under the stats
// instead, with bottom padding on the card.

export const CARD_FOLLOW_SPACE = 108
/** Extra room when the chat icon (private messages) sits beside Follow. */
export const CARD_MESSAGE_SPACE = 42

export default function CardFollow({ slug, isMe, signedIn, following, autoFollow, pos = { top: 16, right: 16 }, messageHref }: {
  slug: string
  isMe: boolean
  signedIn: boolean
  following: boolean
  autoFollow: boolean
  /** Where the button sits on the card (default: top-right). */
  pos?: { top?: number; right?: number; bottom?: number; left?: number }
  /** /messages/to/<slug>: shows a chat icon before Follow (signed-in dentists, messages on). */
  messageHref?: string | null
}) {
  return (
    <div style={{ position: 'absolute', ...pos, display: 'flex', alignItems: 'flex-start', gap: 8 }}>
      {!isMe && messageHref && (
        <a href={messageHref} aria-label="Message" title="Message"
          style={{ width: 34, height: 34, borderRadius: '50%', background: '#EFF6FF', color: '#1D4ED8', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></svg>
        </a>
      )}
      {isMe ? (
        <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 32, padding: '0 12px', borderRadius: 999, background: '#F1F5F9', color: '#475569', fontSize: 12, fontWeight: 700 }}>You</span>
      ) : (
        <FollowButton slug={slug} initialFollowing={following} compact stacked={pos.right !== undefined} signedIn={signedIn} autoFollow={autoFollow} />
      )}
    </div>
  )
}

/** The set of dentist ids the viewer follows, among `ids`. */
export async function followingIdsOf(db: ReturnType<typeof adminDb>, viewerId: string | null, ids: string[]): Promise<Set<string>> {
  if (!viewerId || ids.length === 0) return new Set()
  const out = new Set<string>()
  for (let i = 0; i < ids.length; i += 500) {
    const { data, error } = await db.from('dentist_follows').select('following_id').eq('follower_id', viewerId).in('following_id', ids.slice(i, i + 500))
    if (error) break
    for (const r of (data || []) as Array<{ following_id: string }>) out.add(r.following_id)
  }
  return out
}
