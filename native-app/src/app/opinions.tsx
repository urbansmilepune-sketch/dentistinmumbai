// Opinions Asked of You (7 Dec 2026, same as dentistinindia.in/opinions):
// colleagues who asked this dentist about a case or an Ask dentistIN answer
// in the last 14 days. Tap one to read it and reply here; the reply goes
// through the website's /api/opinion/<token>, the same as the WhatsApp link.
import { useState } from 'react'
import { Alert, Pressable, Text, TextInput, View } from 'react-native'
import { Image } from 'expo-image'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, Button, Card, tap } from '../components/ui'
import { Screen, t, useLoad } from '../components/Screen'
import { send } from '../lib/api'
import { openDentist } from '../lib/links'
import { timeAgo } from '../lib/format'
import { C } from '../lib/theme'

interface Row { token: string; asker: string; topic: string; repliedAt: string | null; createdAt: string; caseId: string | null; askId: string | null }
interface Full {
  token: string; note: string | null; expired: boolean; repliedAt: string | null
  asker: { name: string; slug: string | null; photo: string | null; city: string }
  caseTopic: { id: string; title: string; question: string | null; description: string; photos: string[] } | null
  askTopic: { id: string; question: string; short: string } | null
}

export default function OpinionsScreen() {
  const load = useLoad<{ items: Row[] }>('/api/app/opinions')
  const [open, setOpen] = useState<string | null>(null)
  return (
    <Screen title="Opinions Asked of You" load={load}>{() => {
      const items = load.data!.items
      if (!items.length) {
        return (
          <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 26 }}>
            <Ionicons name="chatbubbles-outline" size={32} color={C.faint} />
            <Text style={[t.sub, { textAlign: 'center' }]}>Nothing waiting. When a colleague asks for your opinion on a case, it shows here and on WhatsApp.</Text>
          </Card>
        )
      }
      return items.map(r => open === r.token
        ? <OpinionCard key={r.token} token={r.token} onDone={() => { setOpen(null); load.reload() }} onClose={() => setOpen(null)} />
        : (
          <Pressable key={r.token} onPress={() => { tap(); setOpen(r.token) }} accessibilityRole="button">
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={t.small}>{r.asker} asked · {timeAgo(r.createdAt)}</Text>
                <Text style={t.name} numberOfLines={2}>{r.topic}</Text>
              </View>
              <Text style={{ fontSize: 13, fontWeight: '800', color: r.repliedAt ? '#166534' : C.tealDark }}>{r.repliedAt ? 'Replied ✓' : 'Reply'}</Text>
            </Card>
          </Pressable>
        ))
    }}</Screen>
  )
}

function OpinionCard({ token, onDone, onClose }: { token: string; onDone: () => void; onClose: () => void }) {
  const load = useLoad<Full>(`/api/app/opinions?token=${encodeURIComponent(token)}`)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const d = load.data
  async function reply() {
    setBusy(true)
    try {
      const r = await send<{ public: boolean }>(`/api/opinion/${encodeURIComponent(token)}`, { text })
      Alert.alert('Thank you', r.public ? 'Your reply is posted under your name. Other dentists can see it and mark it helpful.' : 'Your reply was sent privately.')
      onDone()
    } catch (e) { Alert.alert('Could not send', (e as Error).message) }
    finally { setBusy(false) }
  }
  if (!d) return <Card><Text style={t.sub}>{load.error || 'Loading…'}</Text>{load.error ? <Button label="Close" kind="ghost" onPress={onClose} /> : null}</Card>
  return (
    <Card style={{ gap: 10 }}>
      <Pressable style={t.row} onPress={() => { if (d.asker.slug) { tap(); openDentist(d.asker.slug) } }}>
        <Avatar name={d.asker.name} photo={d.asker.photo} size={36} />
        <View style={{ flex: 1 }}>
          <Text style={t.name}>{d.asker.name}</Text>
          <Text style={t.small}>{[d.asker.city, 'asked for your opinion'].filter(Boolean).join(' · ')}</Text>
        </View>
        <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close"><Ionicons name="close" size={22} color={C.mute} /></Pressable>
      </Pressable>
      {d.note ? <Text style={[t.body, { fontStyle: 'italic' }]}>“{d.note}”</Text> : null}
      {d.caseTopic ? (
        <>
          <Text style={t.h}>{d.caseTopic.title}</Text>
          {d.caseTopic.question ? <Text style={t.body}>{d.caseTopic.question}</Text> : null}
          {d.caseTopic.description ? <Text style={t.sub}>{d.caseTopic.description}</Text> : null}
          {d.caseTopic.photos.length ? (
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {d.caseTopic.photos.map(u => <Image key={u} source={{ uri: u }} style={{ flex: 1, aspectRatio: 1, borderRadius: 8, backgroundColor: C.bg }} contentFit="cover" />)}
            </View>
          ) : null}
          <Text style={t.link} onPress={() => { tap(); router.push({ pathname: '/case/[id]', params: { id: d.caseTopic!.id } }) }}>Open the Full Case</Text>
        </>
      ) : d.askTopic ? (
        <>
          <Text style={t.h}>{d.askTopic.question}</Text>
          {d.askTopic.short ? <Text style={t.sub}>{d.askTopic.short}</Text> : null}
          <Text style={t.link} onPress={() => { tap(); router.push({ pathname: '/ask/[id]', params: { id: d.askTopic!.id } }) }}>Open the Full Answer</Text>
        </>
      ) : null}
      {d.repliedAt ? <Text style={{ fontWeight: '700', color: '#166534' }}>You replied {timeAgo(d.repliedAt)}.</Text>
        : d.expired ? <Text style={t.sub}>This request is older than 14 days. You can still reply on the case itself.</Text>
        : (
          <>
            <TextInput value={text} onChangeText={setText} placeholder="Your opinion" placeholderTextColor={C.faint} multiline maxLength={2000} style={[t.input, { minHeight: 90, textAlignVertical: 'top' }]} />
            <Button label="Send My Opinion" busy={busy} disabled={text.trim().length < 2} onPress={reply} />
          </>
        )}
    </Card>
  )
}
