// Case Night (7 Dec 2026, same as dentistinindia.in/case-night): one case,
// one evening, dentists across India discuss it together. Remind Me sends
// an alert when it starts.
import { Text } from 'react-native'
import { router } from 'expo-router'
import { Card, tap } from '../components/ui'
import { NightCard, type Night } from '../components/NightCard'
import { NotReady, Screen, t, useLoad } from '../components/Screen'
import { count } from '../lib/format'

interface Data { enabled: boolean; night: Night | null; past: Night[] }

const openCase = (id: string) => { tap(); router.push({ pathname: '/case/[id]', params: { id } }) }

export default function CaseNightScreen() {
  const load = useLoad<Data>('/api/app/case-night')
  return (
    <Screen title="Case Night" load={load}>{() => {
      const d = load.data!
      if (!d.enabled) return <NotReady what="Case Night" />
      return (
        <>
          <Text style={t.sub}>One interesting case, one evening. Dentists across India discuss it live in the comments.</Text>
          {d.night ? <NightCard n={d.night} /> : <Card><Text style={t.sub}>The next Case Night will be announced soon.</Text></Card>}
          {d.past.length > 0 && <Text style={t.h}>Past Case Nights</Text>}
          {d.past.map(n => (
            <Card key={n.id} style={{ gap: 4 }}>
              <Text style={t.small}>{n.when} · {count(n.replies, 'reply', 'replies')}</Text>
              <Text style={t.name} onPress={() => openCase(n.caseId)}>{n.caseTitle}</Text>
              <Text style={t.small}>Hosted by {n.host.name}</Text>
            </Card>
          ))}
        </>
      )
    }}</Screen>
  )
}
