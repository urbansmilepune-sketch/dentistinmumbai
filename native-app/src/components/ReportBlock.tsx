// Report a case or a reply, or block its author: the store rule that users
// can flag other people's posts inside the app. Uses the website's routes:
// POST /api/cases/[id]/report, /api/case-comments/[id]/report { reason },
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

export function reportOrBlock(opts: {
  kind: 'case' | 'comment'
  id: string
  author: { id: string; name: string }
  onBlocked?: () => void
}) {
  const what = opts.kind === 'case' ? 'case' : 'reply'
  showActions({
    title: opts.kind === 'case' ? 'This case' : `Reply by ${opts.author.name}`,
    options: [
      { text: `Report this ${what}`, onPress: () => pickReason(opts.kind, opts.id) },
      { text: `Block ${opts.author.name}`, destructive: true, onPress: () => block(opts.author, opts.onBlocked) },
    ],
  })
}

function pickReason(kind: 'case' | 'comment', id: string) {
  showActions({
    title: 'What is wrong?',
    message: 'Our team checks every report, usually within a day.',
    options: REASONS.map(reason => ({
      text: reason,
      onPress: async () => {
        try {
          await send(kind === 'case' ? `/api/cases/${id}/report` : `/api/case-comments/${id}/report`, { reason })
          Alert.alert('Thanks for reporting', 'Our team will review it.')
        } catch (e) { Alert.alert('Could not send the report', (e as Error).message) }
      },
    })),
  })
}

function block(author: { id: string; name: string }, onBlocked?: () => void) {
  Alert.alert(`Block ${author.name}?`, 'You won’t see their cases or replies, and they can’t reply to yours. You can unblock them later on the website under Account.', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Block', style: 'destructive', onPress: async () => {
        try { await send('/api/dentist-blocks', { dentistId: author.id }); onBlocked?.() }
        catch (e) { Alert.alert('Could not block', (e as Error).message) }
      },
    },
  ])
}
