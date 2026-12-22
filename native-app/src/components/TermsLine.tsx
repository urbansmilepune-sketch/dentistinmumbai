import { Linking, Text } from 'react-native'
import { webUrl } from '../lib/config'
import { C } from '../lib/theme'

/** "You agree to the Terms" (App Store rule 1.2 for apps with user posts, 22 Dec 2026). */
export function TermsLine() {
  const open = (path: string) => { Linking.openURL(webUrl(path)).catch(() => {}) }
  return (
    <Text style={{ color: C.mute, fontSize: 12.5, lineHeight: 18, textAlign: 'center', marginTop: 10 }}>
      By continuing, you agree to the{' '}
      <Text style={{ color: C.tealDark, fontWeight: '700' }} onPress={() => open('/terms')}>Terms</Text> and{' '}
      <Text style={{ color: C.tealDark, fontWeight: '700' }} onPress={() => open('/privacy')}>Privacy Policy</Text>.
      {' '}Abusive or objectionable posts are not allowed and are removed.
    </Text>
  )
}
