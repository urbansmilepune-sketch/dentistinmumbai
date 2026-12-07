// Communities (7 Dec 2026, same as dentistinindia.in/communities): my
// study clubs and batches, and ones I could join. Starting a community
// opens the website form for now.
import { useState } from 'react'
import { Linking, Text, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import { Button, Card, tap } from '../components/ui'
import { NotReady, Screen, t, useLoad } from '../components/Screen'
import { webUrl } from '../lib/config'
import { C } from '../lib/theme'

interface CommunityCard {
  id: string; slug: string; name: string; about: string | null; kindLabel: string; privacyLabel: string
  members: number; place: string | null; initials: string; role: string | null; unread: number; friends: number
}
interface Data { enabled: boolean; mine: CommunityCard[]; suggested: CommunityCard[]; canStart?: boolean; startReason?: string }

const openCommunity = (slug: string) => { tap(); router.push({ pathname: '/community/[slug]', params: { slug } }) }

export default function CommunitiesScreen() {
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const load = useLoad<Data>(`/api/communities${search ? `?q=${encodeURIComponent(search)}` : ''}`)
  return (
    <Screen title="Communities" load={load}>{() => {
      const d = load.data!
      if (!d.enabled) return <NotReady what="Communities" />
      return (
        <>
          {d.mine.length > 0 && <Text style={t.h}>Your Communities</Text>}
          {d.mine.map(c => <CommunityRow key={c.id} c={c} />)}
          <Text style={t.h}>Find a Community</Text>
          <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => setSearch(q.trim())} returnKeyType="search" placeholder="Search study clubs, batches, cities" placeholderTextColor={C.faint} style={t.input} />
          {d.suggested.length === 0 ? <Text style={t.sub}>No communities found yet.</Text> : d.suggested.map(c => <CommunityRow key={c.id} c={c} />)}
          {d.canStart
            ? <Button label="Start a Community" kind="ghost" onPress={() => Linking.openURL(webUrl('/communities/new'))} />
            : !!d.startReason && <Text style={t.small}>{d.startReason}</Text>}
        </>
      )
    }}</Screen>
  )
}

function CommunityRow({ c }: { c: CommunityCard }) {
  return (
    <Card style={[t.row, { alignItems: 'flex-start' }]}>
      <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontWeight: '800' }}>{c.initials}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={t.name} onPress={() => openCommunity(c.slug)}>{c.name}</Text>
        <Text style={t.small}>{[c.kindLabel, c.place, `${c.members} member${c.members === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</Text>
        {c.friends > 0 && <Text style={[t.small, { color: C.tealDark }]}>{c.friends} dentist{c.friends === 1 ? '' : 's'} you follow {c.friends === 1 ? 'is' : 'are'} in it</Text>}
        {c.role === 'pending' && <Text style={t.small}>Waiting for the admin to approve</Text>}
      </View>
      {c.unread > 0 && <Text style={[t.pill, { backgroundColor: C.teal, color: '#fff' }]}>{c.unread}</Text>}
    </Card>
  )
}
