// Report a case or a reply, or block its author: the store rule that users
// can flag other people's posts inside the app. Uses the website's routes:
// POST /api/cases/[id]/report, /api/case-comments/[id]/report { reason },
// /api/network-posts/[id]/report { reason, replyId? } (text posts, 22 Dec 2026),
// POST /api/dentist-blocks { dentistId }. Reports go to Admin > Reports.
import { Alert } from 'react-native'
import { showActions } from './ActionSheet'
import { send } from '../lib/api'

const REASONS = [
  'Patient can be identified (face, name or phone)',
  'Spam or advertising',
  'Rude or abusive',
  'Wrong or harmful advice',
  'Something else',
]

type Kind = 'case' | 'comment' | 'post' | 'post-reply'

export function reportOrBlock(opts: {
  kind: Kind
  id: string
  /** For a post reply: the post it belongs to. */
  postId?: string
  author: { id: string; name: string }
  onBlocked?: () => void
}) {
  const what = opts.kind === 'case' ? 'case' : opts.kind === 'post' ? 'post' : 'reply'
  const url = opts.kind === 'case' ? `/api/cases/${opts.id}/report`
    : opts.kind === 'comment' ? `/api/case-comments/${opts.id}/report`
    : opts.kind === 'post' ? `/api/network-posts/${opts.id}/report`
    : `/api/network-posts/${opts.postId}/report`
  const extra: Record<string, string> = opts.kind === 'post-reply' ? { replyId: opts.id } : {}
  showActions({
    title: opts.kind === 'case' ? 'This case' : opts.kind === 'post' ? 'This post' : `Reply by ${opts.author.name}`,
    options: [
      { text: `Report this ${what}`, onPress: () => pickReason(url, extra) },
      { text: `Block ${opts.author.name}`, destructive: true, onPress: () => block(opts.author, opts.onBlocked) },
    ],
  })
}

function pickReason(url: string, extra: Record<string, string>) {
  showActions({
    title: 'What is wrong?',
    message: 'Our team checks every report, usually within a day.',
    options: REASONS.map(reason => ({
      text: reason,
      onPress: async () => {
        try {
          await send(url, { reason, ...extra })
          Alert.alert('Thanks for reporting', 'Our team will review it.')
        } catch (e) { Alert.alert('Could not send the report', (e as Error).message) }
      },
    })),
  })
}

function block(author: { id: string; name: string }, onBlocked?: () => void) {
  Alert.alert(`Block ${author.name}?`, 'You won’t see their cases or replies, and they can’t reply to yours. You can unblock them later in Me › What Others See.', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Block', style: 'destructive', onPress: async () => {
        try { await send('/api/dentist-blocks', { dentistId: author.id }); onBlocked?.() }
        catch (e) { Alert.alert('Could not block', (e as Error).message) }
      },
    },
  ])
}
