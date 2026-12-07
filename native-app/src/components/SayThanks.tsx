// "Say Thanks" on a colleague's reply (7 Dec 2026, same as the website's
// SayThanks): one tap sends a thank-you; it can't be taken back. The
// colleague gets an alert, and thanks show on their profile.
import { useState } from 'react'
import { Alert, Pressable, Text } from 'react-native'
import { tap } from './ui'
import { send } from '../lib/api'
import { C } from '../lib/theme'

export function SayThanks({ commentId, replyId, thanked, style }: { commentId?: string; replyId?: string; thanked?: boolean; style?: object }) {
  const [done, setDone] = useState(!!thanked)
  const [busy, setBusy] = useState(false)
  if (done) return <Text style={[{ fontSize: 13, fontWeight: '700', color: C.tealDark }, style]}>Thanked ✓</Text>
  return (
    <Pressable
      hitSlop={8}
      disabled={busy}
      accessibilityRole="button"
      onPress={async () => {
        tap(); setBusy(true)
        try {
          await send('/api/thanks', commentId ? { commentId } : { replyId })
          setDone(true)
        } catch (e) { Alert.alert('Could not send', (e as Error).message) }
        finally { setBusy(false) }
      }}
    >
      <Text style={[{ fontSize: 13, fontWeight: '700', color: C.body }, style]}>{busy ? 'Sending…' : 'Say Thanks'}</Text>
    </Pressable>
  )
}
