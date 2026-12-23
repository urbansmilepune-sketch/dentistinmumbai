// Our Seniors (7 Dec 2026, same as dentistinindia.in/seniors): senior
// dentists who share cases and answer questions, and their latest cases.
import { useState } from 'react'
import { Alert, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Avatar, Button, Card, tap } from '../components/ui'
import { NotReady, Screen, t, useLoad } from '../components/Screen'
import { send } from '../lib/api'
import { openDentist } from '../lib/links'
import { timeAgo, count } from '../lib/format'
import { C } from '../lib/theme'

interface Senior { id: string; name: string; slug: string; photo: string | null; line: string; casesThisMonth: number; following: boolean; me: boolean }
interface SCase { id: string; caseId: string | null; href: string; title: string; at: string; replies: number; likes: number; senior: { name: string; slug: string; photo: string | null; line: string } }
interface Data { enabled: boolean; seniors: Senior[]; cases: SCase[] }

export default function SeniorsScreen() {
  const load = useLoad<Data>('/api/app/seniors')
  return (
    <Screen title="Our Seniors" load={load}>{() => {
      const d = load.data!
      if (!d.enabled) return <NotReady what="Our Seniors" />
      return (
        <>
          <Text style={t.sub}>Experienced dentists who share cases and answer your questions. Follow them to see their cases first.</Text>
          {d.seniors.map(s => <SeniorCard key={s.id} s={s} />)}
          {d.cases.length > 0 && <Text style={t.h}>Latest Cases From Seniors</Text>}
          {d.cases.map(c => (
            <Card key={c.id} style={{ gap: 6 }}>
              <View style={t.row}>
                <Avatar name={c.senior.name} photo={c.senior.photo} size={30} />
                <Text style={[t.small, { flex: 1 }]} numberOfLines={1}>{c.senior.name} · {timeAgo(c.at)}</Text>
              </View>
              <Text style={t.name} onPress={() => { if (c.caseId) { tap(); router.push({ pathname: '/case/[id]', params: { id: c.caseId } }) } }}>{c.title}</Text>
              <Text style={t.small}>{count(c.replies, 'reply', 'replies')} · {count(c.likes, 'like')}</Text>
            </Card>
          ))}
        </>
      )
    }}</Screen>
  )
}

function SeniorCard({ s }: { s: Senior }) {
  const [following, setFollowing] = useState(s.following)
  const [busy, setBusy] = useState(false)
  async function follow() {
    setBusy(true)
    try { const r = await send<{ following: boolean }>(`/api/professional/${encodeURIComponent(s.slug)}/follow`, {}); setFollowing(r.following) }
    catch (e) { Alert.alert('Could not follow', (e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <Card style={{ gap: 8 }}>
      <View style={t.row}>
        <Avatar name={s.name} photo={s.photo} size={46} />
        <View style={{ flex: 1 }}>
          <Text style={t.name} onPress={() => { tap(); openDentist(s.slug) }}>{s.name}</Text>
          <Text style={t.small} numberOfLines={2}>{s.line}</Text>
          {s.casesThisMonth > 0 && <Text style={[t.small, { color: C.tealDark }]}>{s.casesThisMonth} case{s.casesThisMonth === 1 ? '' : 's'} this month</Text>}
        </View>
        {!s.me && <Button label={following ? 'Following' : 'Follow'} kind={following ? 'light' : 'primary'} busy={busy} onPress={follow} style={{ paddingHorizontal: 14 }} />}
      </View>
    </Card>
  )
}
