// Find a Mentor (7 Dec 2026, same as dentistinindia.in/mentors): open
// mentors by topic, my requests and mentorships, and switching Mentor on
// for registration-checked dentists.
import { useState } from 'react'
import { Alert, Switch, Text, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import { Avatar, Button, Card, Chip, tap } from '../components/ui'
import { NotReady, Screen, t, useLoad } from '../components/Screen'
import { send } from '../lib/api'
import { openDentist } from '../lib/links'
import { C } from '../lib/theme'

interface Mentor {
  id: string; slug: string; name: string; photo: string | null; line: string; city: string | null
  topics: string[]; topicLabels: string[]; note: string | null; years: number | null; mentees: number; full: boolean
}
interface Mine {
  id: string; status: 'pending' | 'active' | 'declined' | 'ended'; topic: string | null; intro: string; createdAt: string
  other: { id: string; slug: string; name: string; photo: string | null; line: string }; iAmMentor: boolean
}
interface Data {
  enabled: boolean; eligible: boolean; topics: Array<{ slug: string; label: string }>
  myProfile: { topics: string[]; note: string | null; open: boolean; max: number } | null
  mentors: Mentor[]; mine: Mine[]; asked: string[]
}

const chat = (slug: string) => router.push({ pathname: '/chat/[id]', params: { id: 'new', to: slug } })

export default function MentorsScreen() {
  const [topic, setTopic] = useState<string | null>(null)
  const load = useLoad<Data>(`/api/app/mentors${topic ? `?topic=${topic}` : ''}`)
  return (
    <Screen title="Find a Mentor" load={load}>{() => {
      const d = load.data!
      if (!d.enabled) return <NotReady what="Mentors" />
      const asMentor = d.mine.filter(m => m.iAmMentor && (m.status === 'pending' || m.status === 'active'))
      const asMentee = d.mine.filter(m => !m.iAmMentor && (m.status === 'pending' || m.status === 'active'))
      return (
        <>
          {asMentor.length > 0 && (
            <Card style={{ gap: 10 }}>
              <Text style={t.h}>Your Mentees</Text>
              {asMentor.map(m => <MineRow key={m.id} m={m} reload={load.reload} />)}
            </Card>
          )}
          {asMentee.length > 0 && (
            <Card style={{ gap: 10 }}>
              <Text style={t.h}>Your Mentors</Text>
              {asMentee.map(m => <MineRow key={m.id} m={m} reload={load.reload} />)}
            </Card>
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="All Topics" on={!topic} onPress={() => setTopic(null)} />
            {d.topics.map(x => <Chip key={x.slug} label={x.label} on={topic === x.slug} onPress={() => setTopic(x.slug)} />)}
          </View>
          {d.mentors.length === 0
            ? <Text style={t.sub}>No mentors for this topic yet.</Text>
            : d.mentors.map(m => <MentorCard key={m.id} m={m} topic={topic} asked={d.asked.includes(m.id)} reload={load.reload} />)}
          {d.eligible
            ? <MyMentorSettings p={d.myProfile} topics={d.topics} reload={load.reload} />
            : <Text style={t.small}>Dentists with a checked registration number can switch on Mentor and help juniors.</Text>}
        </>
      )
    }}</Screen>
  )
}

function MineRow({ m, reload }: { m: Mine; reload: () => void }) {
  const act = (action: string) => send('/api/mentors/respond', { id: m.id, action }).then(reload, e => Alert.alert('Could not save', (e as Error).message))
  return (
    <View style={{ gap: 6, backgroundColor: C.bg, borderRadius: 12, padding: 10 }}>
      <View style={t.row}>
        <Avatar name={m.other.name} photo={m.other.photo} size={36} />
        <View style={{ flex: 1 }}>
          <Text style={t.name} onPress={() => { tap(); openDentist(m.other.slug) }}>{m.other.name}</Text>
          <Text style={t.small} numberOfLines={1}>{m.status === 'pending' ? 'Waiting for an answer' : 'Mentorship active'}{m.other.line ? ` · ${m.other.line}` : ''}</Text>
        </View>
      </View>
      {m.iAmMentor && m.status === 'pending' && <Text style={t.sub}>{m.intro}</Text>}
      <View style={[t.row, { gap: 16 }]}>
        {m.iAmMentor && m.status === 'pending' ? (
          <>
            <Text style={t.link} onPress={() => act('accept')}>Accept</Text>
            <Text style={[t.link, { color: C.mute }]} onPress={() => act('decline')}>Not Now</Text>
          </>
        ) : m.status === 'active' ? (
          <>
            <Text style={t.link} onPress={() => chat(m.other.slug)}>Message</Text>
            <Text style={[t.link, { color: C.mute }]} onPress={() => Alert.alert('End mentorship?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'End', style: 'destructive', onPress: () => act('end') }])}>End</Text>
          </>
        ) : null}
      </View>
    </View>
  )
}

function MentorCard({ m, topic, asked, reload }: { m: Mentor; topic: string | null; asked: boolean; reload: () => void }) {
  const [open, setOpen] = useState(false)
  const [intro, setIntro] = useState('')
  const [busy, setBusy] = useState(false)
  async function ask() {
    setBusy(true)
    try { await send('/api/mentors/request', { mentorId: m.id, topic: topic && m.topics.includes(topic) ? topic : m.topics[0], intro }); setOpen(false); reload() }
    catch (e) { Alert.alert('Could not send', (e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <Card style={{ gap: 8 }}>
      <View style={t.row}>
        <Avatar name={m.name} photo={m.photo} size={44} />
        <View style={{ flex: 1 }}>
          <Text style={t.name} onPress={() => { tap(); openDentist(m.slug) }}>{m.name}</Text>
          <Text style={t.small} numberOfLines={2}>{[m.line, m.years ? `${m.years} years` : null].filter(Boolean).join(' · ')}</Text>
        </View>
      </View>
      {m.topicLabels.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{m.topicLabels.map(l => <Text key={l} style={t.pill}>{l}</Text>)}</View>}
      {!!m.note && <Text style={t.sub}>{m.note}</Text>}
      {asked ? <Text style={t.link}>You asked ✓</Text>
        : m.full ? <Text style={t.small}>Full right now</Text>
        : open ? (
          <>
            <TextInput value={intro} onChangeText={setIntro} placeholder="A line or two about you and what you want to learn" placeholderTextColor={C.faint} multiline maxLength={600} style={[t.input, { minHeight: 70, textAlignVertical: 'top' }]} />
            <Button label="Send Request" busy={busy} disabled={intro.trim().length < 10} onPress={ask} />
          </>
        ) : <Button label="Ask to Mentor Me" kind="ghost" onPress={() => setOpen(true)} />}
    </Card>
  )
}

function MyMentorSettings({ p, topics, reload }: { p: Data['myProfile']; topics: Data['topics']; reload: () => void }) {
  const [on, setOn] = useState(p?.open ?? false)
  const [picked, setPicked] = useState<string[]>(p?.topics ?? [])
  const [note, setNote] = useState(p?.note ?? '')
  const [max, setMax] = useState(String(p?.max ?? 5))
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true)
    try { await send('/api/mentors/profile', { topics: picked, note, open: on, max: Number(max) || 5 }); Alert.alert('Saved'); reload() }
    catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }
  const toggle = (s: string) => setPicked(x => x.includes(s) ? x.filter(y => y !== s) : x.length >= 5 ? x : [...x, s])
  return (
    <Card style={{ gap: 10 }}>
      <View style={[t.row, { justifyContent: 'space-between' }]}>
        <View style={{ flex: 1 }}>
          <Text style={t.h}>Be a Mentor</Text>
          <Text style={t.sub}>Juniors and students can ask you for guidance.</Text>
        </View>
        <Switch value={on} onValueChange={setOn} trackColor={{ true: C.teal }} />
      </View>
      {on && (
        <>
          <Text style={t.small}>Topics you can help with (up to 5)</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{topics.map(x => <Chip key={x.slug} label={x.label} on={picked.includes(x.slug)} onPress={() => toggle(x.slug)} />)}</View>
          <TextInput value={note} onChangeText={setNote} placeholder="A short note for mentees (optional)" placeholderTextColor={C.faint} maxLength={300} multiline style={[t.input, { minHeight: 60, textAlignVertical: 'top' }]} />
          <View style={t.row}>
            <Text style={[t.sub, { flex: 1 }]}>Most mentees at a time</Text>
            <TextInput value={max} onChangeText={setMax} keyboardType="number-pad" maxLength={2} style={[t.input, { width: 64, textAlign: 'center' }]} />
          </View>
        </>
      )}
      <Button label="Save" busy={busy} disabled={on && picked.length === 0} onPress={save} />
    </Card>
  )
}
