// Difficult Patient Corner (7 Dec 2026, same as dentistinindia.in/corner):
// dentists share a hard patient situation, by name or anonymously, and
// colleagues reply. No patient names or numbers.
import { useState } from 'react'
import { Alert, Switch, Text, TextInput, View } from 'react-native'
import { Avatar, Button, Card, tap } from '../components/ui'
import { NotReady, Screen, t, useLoad } from '../components/Screen'
import { send } from '../lib/api'
import { openDentist } from '../lib/links'
import { timeAgo } from '../lib/format'
import { C } from '../lib/theme'

interface Author { anonymous: boolean; name: string; slug: string | null; photo: string | null; mine: boolean }
interface Post { id: string; body: string; at: string; author: Author; replies: Array<{ id: string; body: string; at: string; author: Author }> }

function Who({ a, at }: { a: Author; at: string }) {
  return (
    <View style={t.row}>
      {a.anonymous ? <Avatar name="?" photo={null} size={30} /> : <Avatar name={a.name} photo={a.photo} size={30} />}
      <Text style={[t.small, { flex: 1 }]} onPress={() => { if (!a.anonymous && a.slug) { tap(); openDentist(a.slug) } }}>
        <Text style={{ fontWeight: '700', color: C.ink }}>{a.anonymous ? 'A colleague' : a.name}</Text>{a.mine ? ' (you)' : ''} · {timeAgo(at)}
      </Text>
    </View>
  )
}

export default function CornerScreen() {
  const load = useLoad<{ enabled: boolean; posts: Post[] }>('/api/app/corner')
  const [body, setBody] = useState('')
  const [anon, setAnon] = useState(true)
  const [busy, setBusy] = useState(false)
  async function post() {
    setBusy(true)
    try { await send('/api/corner', { body, anonymous: anon }); setBody(''); load.reload() }
    catch (e) { Alert.alert('Could not post', (e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <Screen title="Difficult Patient Corner" load={load}>{() => {
      const d = load.data!
      if (!d.enabled) return <NotReady what="The Corner" />
      return (
        <>
          <Card style={{ gap: 10 }}>
            <Text style={t.h}>Share a Hard Situation</Text>
            <Text style={t.sub}>An angry patient, a refund demand, a threat of a bad review. Colleagues have been there. Never write a patient’s name, photo or number.</Text>
            <TextInput value={body} onChangeText={setBody} placeholder="What happened, and what are you unsure about?" placeholderTextColor={C.faint} multiline maxLength={2000} style={[t.input, { minHeight: 90, textAlignVertical: 'top' }]} />
            <View style={[t.row, { justifyContent: 'space-between' }]}><Text style={t.sub}>Post without my name</Text><Switch value={anon} onValueChange={setAnon} trackColor={{ true: C.teal, false: C.line }} /></View>
            <Button label="Post" busy={busy} disabled={body.trim().length < 20} onPress={post} />
          </Card>
          {d.posts.length === 0 && <Text style={t.sub}>No posts yet. Be the first to ask.</Text>}
          {d.posts.map(p => <CornerPost key={p.id} p={p} reload={load.reload} />)}
        </>
      )
    }}</Screen>
  )
}

function CornerPost({ p, reload }: { p: Post; reload: () => void }) {
  const [reply, setReply] = useState('')
  const [anon, setAnon] = useState(false)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  async function sendReply() {
    setBusy(true)
    try { await send('/api/corner/replies', { postId: p.id, body: reply, anonymous: anon }); setReply(''); setOpen(false); reload() }
    catch (e) { Alert.alert('Could not send', (e as Error).message) }
    finally { setBusy(false) }
  }
  function more() {
    Alert.alert('This post', undefined, [
      ...(p.author.mine
        ? [{ text: 'Delete My Post', style: 'destructive' as const, onPress: () => send('/api/corner/hide', { postId: p.id }).then(reload, e => Alert.alert('Could not delete', (e as Error).message)) }]
        : [{ text: 'Report', onPress: () => send('/api/corner/report', { postId: p.id, reason: 'app' }).then(() => Alert.alert('Thanks', 'Our team will check it.'), e => Alert.alert('Could not report', (e as Error).message)) }]),
      { text: 'Cancel', style: 'cancel' as const },
    ])
  }
  return (
    <Card style={{ gap: 10 }}>
      <View style={[t.row, { justifyContent: 'space-between' }]}><View style={{ flex: 1 }}><Who a={p.author} at={p.at} /></View><Text style={[t.link, { color: C.mute }]} onPress={more}>•••</Text></View>
      <Text style={t.body} selectable>{p.body}</Text>
      {p.replies.map(r => (
        <View key={r.id} style={{ backgroundColor: C.bg, borderRadius: 12, padding: 10, gap: 6 }}>
          <Who a={r.author} at={r.at} />
          <Text style={t.body} selectable>{r.body}</Text>
        </View>
      ))}
      {open ? (
        <>
          <TextInput value={reply} onChangeText={setReply} placeholder="How would you handle it?" placeholderTextColor={C.faint} multiline maxLength={1500} style={[t.input, { minHeight: 70, textAlignVertical: 'top' }]} />
          <View style={[t.row, { justifyContent: 'space-between' }]}><Text style={t.sub}>Reply without my name</Text><Switch value={anon} onValueChange={setAnon} trackColor={{ true: C.teal, false: C.line }} /></View>
          <Button label="Send Reply" busy={busy} disabled={reply.trim().length < 2} onPress={sendReply} />
        </>
      ) : <Text style={t.link} onPress={() => { tap(); setOpen(true) }}>Reply ({p.replies.length})</Text>}
    </Card>
  )
}
