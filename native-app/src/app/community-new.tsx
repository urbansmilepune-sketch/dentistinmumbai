// Start a Community (7 Dec 2026, same as dentistinindia.in/communities/new):
// verified dentists can start up to 2.
import { router } from 'expo-router'
import { Text } from 'react-native'
import { Button, Card } from '../components/ui'
import { NotReady, Screen, t, useLoad } from '../components/Screen'
import { CommunityForm, type Choice } from '../components/CommunityForm'

interface Meta { enabled: boolean; canStart?: boolean; reason?: string | null; city?: string | null; kinds?: Choice[]; privacy?: Choice[]; defaultRules?: string }

export default function NewCommunityScreen() {
  const load = useLoad<Meta>('/api/app/communities/meta')
  return (
    <Screen title="Start a Community" load={load}>{() => {
      const m = load.data!
      if (!m.enabled) return <NotReady what="Communities" />
      if (!m.canStart) return (
        <Card style={{ gap: 10 }}>
          <Text style={t.body}>{m.reason || 'You cannot start a community right now.'}</Text>
          {/verif/i.test(m.reason || '') && <Button label="Get Verified" onPress={() => router.push('/verify')} />}
        </Card>
      )
      return (
        <CommunityForm
          kinds={m.kinds!} privacy={m.privacy!} city={m.city ?? null}
          initial={{ name: '', about: '', rules: m.defaultRules || '', kind: 'study_club', privacy: 'ask', college: '' }}
          onDone={r => { if (r.slug) router.replace({ pathname: '/community-manage/[slug]', params: { slug: r.slug, fresh: '1' } }); else router.back() }}
        />
      )
    }}</Screen>
  )
}
