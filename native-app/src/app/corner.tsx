// Ask Anonymously (12 Dec 2026, same as dentistinindia.in/corner; was the
// Difficult Patient Corner): honest questions with no name, answered by
// verified dentists and verified students. Every question is checked by the
// team first. No names of patients, people, clinics or colleges.
import { useState } from 'react'
import { Alert, ScrollView, Switch, Text, TextInput, View } from 'react-native'
import { Avatar, Button, Card, Chip, tap } from '../components/ui'
import { NotReady, Screen, t, useLoad } from '../components/Screen'
import { send } from '../lib/api'
import { router } from 'expo-router'
import { openDentist } from '../lib/links'
import { timeAgo } from '../lib/format'
import { C } from '../lib/theme'

interface Author { anonymous: boolean; name: string; slug: string | null; photo: string | null; mine: boolean; line?: string; verified?: 'dentist' | 'student' | null }
interface Reply { id: string; body: string; at: string; author: Author }
interface Post { id: string; body: string; at: string; author: Author; replies: Reply[]; topic?: string; topicLabel?: string; helpful?: number; helpedByMe?: boolean; status?: string; reviewNote?: string | null }
interface Data {
  enabled: boolean; ready?: boolean; posts: Post[]; mine?: Post[]; student?: boolean
  access?: { canAsk: boolean; reason: string }
  topics?: Array<{ key: string; label: string; student?: boolean }>; studentFilter?: string; reportReasons?: string[]
}

function Who({ a, at }: { a: Author; at: string }) {
  const meta = [a.line, timeAgo(at)].filter(Boolean).join(' · ')
  return (
    <View style={t.row}>
      {a.anonymous ? <Avatar name="?" photo={null} size={32} /> : <Avatar name={a.name} photo={a.photo} size={32} />}
      <View style={{ flex: 1 }}>
        <Text style={[t.small, { fontWeight: '700', color: C.ink }]} onPress={() => { if (!a.anonymous && a.slug) { tap(); openDentist(a.slug) } }}>
          {a.name}{a.verified ? <Text style={{ color: C.teal }}>{a.verified === 'student' ? '  ✓ Verified Student' : '  ✓ Verified'}</Text> : null}
        </Text>
        {!!meta && <Text style={t.small}>{meta}</Text>}
      </View>
    </View>
  )
}

function TopicTag({ label }: { label?: string }) {
  if (!label) return null
  return <Text style={{ alignSelf: 'flex-start', fontSize: 12, fontWeight: '700', color: C.teal, backgroundColor: C.tealSoft, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' }}>{label}</Text>
}

export default function CornerScreen() {
  const [topic, setTopic] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const qs = [topic ? `t=${encodeURIComponent(topic)}` : '', search ? `q=${encodeURIComponent(search)}` : ''].filter(Boolean).join('&')
  const load = useLoad<Data>(`/api/app/corner${qs ? `?${qs}` : ''}`)
  return (
    <Screen title="Ask Anonymously" load={load}>{() => {
      const d = load.data!
      if (!d.enabled) return <NotReady what="Ask Anonymously" />
      const topics = d.topics || []
      const chips = [{ key: null as string | null, label: 'All' }, ...topics.filter(x => !x.student).map(x => ({ key: x.key as string | null, label: x.label })),
        ...(d.studentFilter ? [{ key: d.studentFilter as string | null, label: 'For Students' }] : []), ...topics.filter(x => x.student).map(x => ({ key: x.key as string | null, label: x.label }))]
      return (
        <>
          <Text style={t.sub}>Ask what you&apos;d never ask by name. Only verified dentists and verified students ask and answer. Never shown to patients or Google.</Text>
          {d.ready !== false && d.access?.canAsk && <Composer topics={topics} reload={load.reload} />}
          {d.ready !== false && d.access && !d.access.canAsk && (
            <Card style={{ gap: 10 }}>
              <Text style={t.h}>Verify To Ask And Answer</Text>
              <Text style={t.sub}>{d.access.reason}</Text>
              <Button label={d.student ? 'Verify My College ID' : 'Get Verified'} onPress={() => router.push({ pathname: '/verify', params: { next: '/corner' } })} />
            </Card>
          )}
          {(d.mine || []).map(p => <MyQuestion key={p.id} p={p} topics={topics} reload={load.reload} />)}
          <View style={[t.row, { gap: 8 }]}>
            <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => setSearch(q.trim())} returnKeyType="search" placeholder='Search, e.g. "first year income"' placeholderTextColor={C.faint} style={[t.input, { flex: 1 }]} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {chips.map(c => <Chip key={c.label} label={c.label} on={topic === c.key} onPress={() => setTopic(c.key)} />)}
          </ScrollView>
          {d.posts.length === 0 && <Text style={t.sub}>{search ? 'No questions match that search yet.' : 'No questions here yet. Be the first to ask.'}</Text>}
          {d.posts.map(p => <Question key={p.id} p={p} canAnswer={d.ready === false || !!d.access?.canAsk} reasons={d.reportReasons || []} reload={load.reload} />)}
        </>
      )
    }}</Screen>
  )
}

function TopicPicker({ topics, value, onChange }: { topics: NonNullable<Data['topics']>; value: string; onChange: (v: string) => void }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{topics.map(x => <Chip key={x.key} label={x.label} on={value === x.key} onPress={() => onChange(x.key)} />)}</View>
}

function Composer({ topics, reload }: { topics: NonNullable<Data['topics']>; reload: () => void }) {
  const [body, setBody] = useState('')
  const [topic, setTopic] = useState('')
  const [busy, setBusy] = useState(false)
  async function ask() {
    setBusy(true)
    try {
      await send('/api/corner', { body, topic }); setBody(''); setTopic(''); reload()
      Alert.alert('Sent for check', 'Our team checks it, usually within a few hours. We\'ll alert you when someone answers.')
    } catch (e) { Alert.alert('Could not send', (e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <Card style={{ gap: 10 }}>
      <Text style={t.h}>Ask A Question</Text>
      <TopicPicker topics={topics} value={topic} onChange={setTopic} />
      <TextInput value={body} onChangeText={setBody} placeholder="Your question. No names of patients, people, clinics or colleges." placeholderTextColor={C.faint} multiline maxLength={2000} style={[t.input, { minHeight: 100, textAlignVertical: 'top' }]} />
      <View style={{ backgroundColor: '#FFF7ED', borderColor: '#FED7AA', borderWidth: 1, borderRadius: 12, padding: 10, gap: 4 }}>
        <Text style={[t.small, { fontWeight: '700', color: C.ink }]}>What &quot;anonymous&quot; means here</Text>
        <Text style={t.small}>• Other dentists never see your name, photo, city or clinic. They see only your state and years in practice.</Text>
        <Text style={t.small}>• The dentistIN team can see who asked, only to stop misuse. We never share it.</Text>
        <Text style={t.small}>• Questions that name patients, dentists, clinics or colleges are sent back.</Text>
      </View>
      {(!topic || body.trim().length < 20) && (body.length > 0 || topic) ? (
        <Text style={t.small}>{!topic ? 'Pick a topic above.' : `Write at least 20 characters (${body.trim().length} so far).`}</Text>
      ) : null}
      <Button label="Send For Check" busy={busy} disabled={!topic || body.trim().length < 20} onPress={ask} />
    </Card>
  )
}

function MyQuestion({ p, topics, reload }: { p: Post; topics: NonNullable<Data['topics']>; reload: () => void }) {
  const [edit, setEdit] = useState(false)
  const [body, setBody] = useState(p.body)
  const [topic, setTopic] = useState(p.topic || '')
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true)
    try { await send('/api/corner/edit', { postId: p.id, body, topic }); setEdit(false); reload() }
    catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }
  const back = p.status === 'sent_back'
  return (
    <Card style={{ gap: 8, borderColor: back ? '#FCA5A5' : C.line }}>
      <Text style={[t.small, { fontWeight: '700', color: back ? '#B91C1C' : '#92400E' }]}>
        {back ? `Sent back, please edit. ${p.reviewNote || ''} Nobody else has seen it.` : 'Being checked. Usually live within a few hours. Only you can see it now.'}
      </Text>
      <TopicTag label={p.topicLabel} />
      {edit ? (
        <>
          <TopicPicker topics={topics} value={topic} onChange={setTopic} />
          <TextInput value={body} onChangeText={setBody} multiline maxLength={2000} style={[t.input, { minHeight: 90, textAlignVertical: 'top' }]} />
          <Button label="Send Again" busy={busy} disabled={body.trim().length < 20} onPress={save} />
        </>
      ) : <Text style={t.body} selectable>{p.body}</Text>}
      <View style={[t.row, { gap: 16 }]}>
        {back && !edit && <Text style={t.link} onPress={() => { tap(); setEdit(true) }}>Edit Question</Text>}
        <Text style={[t.link, { color: C.mute }]} onPress={() => Alert.alert('Delete this question?', 'It can\'t be undone.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete', style: 'destructive', onPress: () => { send('/api/corner/hide', { postId: p.id }).then(reload, e => Alert.alert('Could not delete', (e as Error).message)) } },
        ])}>Delete</Text>
      </View>
    </Card>
  )
}

function report(reasons: string[], body: { postId?: string; replyId?: string }) {
  const list = reasons.length ? reasons : ['Something else']
  Alert.alert('Why are you reporting this?', '3 reports hide it until our team checks.', [
    ...list.slice(0, 4).map(r => ({ text: r, onPress: () => { send('/api/corner/report', { ...body, reason: r }).then(() => Alert.alert('Thanks', 'Our team will check it.'), e => Alert.alert('Could not report', (e as Error).message)) } })),
    { text: 'Cancel', style: 'cancel' as const },
  ])
}

function Question({ p, canAnswer, reasons, reload }: { p: Post; canAnswer: boolean; reasons: string[]; reload: () => void }) {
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
    if (p.author.mine) {
      Alert.alert('Your question', undefined, [
        { text: 'Delete My Question', style: 'destructive', onPress: () => send('/api/corner/hide', { postId: p.id }).then(reload, e => Alert.alert('Could not delete', (e as Error).message)) },
        { text: 'Cancel', style: 'cancel' },
      ])
    } else report(reasons, { postId: p.id })
  }
  return (
    <Card style={{ gap: 10 }}>
      <View style={[t.row, { justifyContent: 'space-between' }]}><View style={{ flex: 1 }}><Who a={p.author} at={p.at} /></View><Text style={[t.link, { color: C.mute }]} onPress={more} accessibilityRole="button" accessibilityLabel="More options">•••</Text></View>
      <TopicTag label={p.topicLabel} />
      <Text style={t.body} selectable>{p.body}</Text>
      {p.replies.map(r => (
        <View key={r.id} style={{ backgroundColor: C.bg, borderRadius: 12, padding: 10, gap: 6 }}>
          <Who a={r.author} at={r.at} />
          <Text style={t.body} selectable>{r.body}</Text>
          {!r.author.mine && <Text style={[t.small, { color: C.faint }]} onPress={() => report(reasons, { replyId: r.id })}>Report</Text>}
        </View>
      ))}
      <View style={[t.row, { gap: 18 }]}>
        <Text style={[t.link, { color: p.helpedByMe ? C.teal : C.mute }]} onPress={() => { tap(); send('/api/corner/helpful', { postId: p.id }).then(reload, () => {}) }}>Helpful{p.helpful ? ` ${p.helpful}` : ''}</Text>
        {canAnswer && !open && <Text style={t.link} onPress={() => { tap(); setOpen(true) }}>Answer ({p.replies.length})</Text>}
        {!canAnswer && <Text style={t.small}>{p.replies.length} {p.replies.length === 1 ? 'answer' : 'answers'}</Text>}
      </View>
      {open && (
        <>
          <TextInput value={reply} onChangeText={setReply} placeholder="Share what worked for you" placeholderTextColor={C.faint} multiline maxLength={1000} style={[t.input, { minHeight: 70, textAlignVertical: 'top' }]} />
          <View style={[t.row, { justifyContent: 'space-between' }]}><Text style={t.sub}>Answer without my name</Text><Switch value={anon} onValueChange={setAnon} trackColor={{ true: C.teal, false: C.line }} /></View>
          <Button label="Post Answer" busy={busy} disabled={reply.trim().length < 2} onPress={sendReply} />
        </>
      )}
    </Card>
  )
}
