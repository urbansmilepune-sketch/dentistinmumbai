// My Batch (7 Dec 2026, same as dentistinindia.in/batch): set my college
// and BDS year, find batchmates and college mates, tag my teachers and see
// who I trained, and invite my batch.
import { useEffect, useState } from 'react'
import { Alert, Share, Text, TextInput, View } from 'react-native'
import { Avatar, Button, Card, tap } from '../components/ui'
import { Screen, t, useLoad } from '../components/Screen'
import { api, send } from '../lib/api'
import { openDentist } from '../lib/links'
import { C } from '../lib/theme'

interface Person { id: string; name: string; slug: string; photo: string | null; line: string; year: number | null; student: boolean; following?: boolean }
interface Teacher { id: string; teacher: { id: string; name: string; slug: string; photo: string | null } | null; teacherName: string | null; note: string | null }
interface Trained { id: string; student: { id: string; name: string; slug: string; photo: string | null }; note: string | null }
interface Data {
  college: string | null; year: number | null; suggestions: string[]
  batchmates: Person[]; collegeMates: Person[]
  teachersEnabled: boolean; myTeachers: Teacher[]; trained: Trained[]; shareText: string
}

export default function BatchScreen() {
  const load = useLoad<Data>('/api/app/batch')
  return (
    <Screen title="My Batch" load={load}>{() => {
      const d = load.data!
      return (
        <>
          <CollegeForm d={d} reload={load.reload} />
          {d.college && (
            <>
              <Text style={t.h}>{d.year ? `Batch of ${d.year}` : 'Your Batch'} ({d.batchmates.length})</Text>
              {d.batchmates.length === 0 ? <Text style={t.sub}>None of your batchmates are here yet. Invite them below.</Text> : d.batchmates.map(p => <PersonRow key={p.id} p={p} />)}
              <Button label="Invite My Batch" kind="teal" onPress={() => Share.share({ message: d.shareText }).catch(() => {})} />
              {d.collegeMates.length > 0 && <Text style={t.h}>From Your College ({d.collegeMates.length})</Text>}
              {d.collegeMates.slice(0, 40).map(p => <PersonRow key={p.id} p={p} />)}
            </>
          )}
          {d.teachersEnabled && <Teachers d={d} reload={load.reload} />}
        </>
      )
    }}</Screen>
  )
}

function CollegeForm({ d, reload }: { d: Data; reload: () => void }) {
  const [college, setCollege] = useState(d.college ?? '')
  const [year, setYear] = useState(d.year ? String(d.year) : '')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(!d.college)
  const q = college.trim().toLowerCase()
  const hints = q.length >= 2 && college !== d.college ? d.suggestions.filter(s => s.toLowerCase().includes(q) && s !== college).slice(0, 5) : []
  async function save() {
    setBusy(true)
    try { await send('/api/batch/profile', { college, year: year || null }); setEditing(false); reload() }
    catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }
  if (!editing) return (
    <Card style={{ gap: 4 }}>
      <Text style={t.name}>{d.college}</Text>
      <Text style={t.sub}>{d.year ? `BDS ${d.year}` : 'Add your passing-out year to find your batch'}</Text>
      <Text style={t.link} onPress={() => setEditing(true)}>Change</Text>
    </Card>
  )
  return (
    <Card style={{ gap: 10 }}>
      <Text style={t.h}>Your Dental College</Text>
      <TextInput value={college} onChangeText={setCollege} placeholder="e.g. Government Dental College, Mumbai" placeholderTextColor={C.faint} maxLength={120} style={t.input} />
      {hints.map(h => <Text key={h} style={t.link} onPress={() => setCollege(h)}>{h}</Text>)}
      <TextInput value={year} onChangeText={setYear} placeholder="BDS passing-out year, e.g. 2015" placeholderTextColor={C.faint} keyboardType="number-pad" maxLength={4} style={t.input} />
      <Button label="Find My Batch" busy={busy} disabled={college.trim().length < 4} onPress={save} />
    </Card>
  )
}

function PersonRow({ p }: { p: Person }) {
  const [following, setFollowing] = useState(!!p.following)
  async function follow() {
    try { const r = await send<{ following: boolean }>(`/api/professional/${encodeURIComponent(p.slug)}/follow`, {}); setFollowing(r.following) }
    catch (e) { Alert.alert('Could not follow', (e as Error).message) }
  }
  return (
    <Card style={[t.row, { paddingVertical: 10 }]}>
      <Avatar name={p.name} photo={p.photo} size={38} />
      <View style={{ flex: 1 }}>
        <Text style={t.name} onPress={() => { tap(); openDentist(p.slug) }}>{p.name}</Text>
        <Text style={t.small} numberOfLines={1}>{[p.line, p.year ? `BDS ${p.year}` : null].filter(Boolean).join(' · ')}</Text>
      </View>
      <Text style={[t.link, following && { color: C.mute }]} onPress={() => { tap(); follow() }}>{following ? 'Following' : 'Follow'}</Text>
    </Card>
  )
}

function Teachers({ d, reload }: { d: Data; reload: () => void }) {
  const [q, setQ] = useState('')
  const [people, setPeople] = useState<Person[]>([])
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (q.trim().length < 2) { setPeople([]); return }
    const h = setTimeout(() => { api<{ people: Person[] }>(`/api/batch/teacher-search?q=${encodeURIComponent(q.trim())}`).then(r => setPeople(r.people), () => setPeople([])) }, 350)
    return () => clearTimeout(h)
  }, [q])
  async function add(body: object) {
    setBusy(true)
    try { await send('/api/batch/teacher', body); setQ(''); setPeople([]); reload() }
    catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }
  const remove = (id: string) => send('/api/batch/teacher', { remove: id }).then(reload, () => {})
  return (
    <>
      <Card style={{ gap: 10 }}>
        <Text style={t.h}>My Teachers</Text>
        <Text style={t.sub}>Tag the teachers who shaped you. They see it on their profile.</Text>
        {d.myTeachers.map(x => (
          <View key={x.id} style={t.row}>
            <Avatar name={x.teacher?.name ?? x.teacherName ?? 'T'} photo={x.teacher?.photo ?? null} size={34} />
            <Text style={[t.name, { flex: 1 }]} onPress={() => { if (x.teacher) { tap(); openDentist(x.teacher.slug) } }}>{x.teacher?.name ?? x.teacherName}</Text>
            <Text style={[t.small, { color: C.red }]} onPress={() => remove(x.id)}>Remove</Text>
          </View>
        ))}
        <TextInput value={q} onChangeText={setQ} placeholder="Search your teacher by name" placeholderTextColor={C.faint} maxLength={80} style={t.input} />
        {people.map(p => (
          <View key={p.id} style={t.row}>
            <Avatar name={p.name} photo={p.photo} size={30} />
            <View style={{ flex: 1 }}><Text style={t.name}>{p.name}</Text><Text style={t.small} numberOfLines={1}>{p.line}</Text></View>
            <Text style={t.link} onPress={() => !busy && add({ teacherId: p.id })}>Tag</Text>
          </View>
        ))}
        {q.trim().length >= 3 && !people.length && <Button label={`Add "${q.trim()}" (not on DentistIn)`} kind="ghost" busy={busy} onPress={() => add({ teacherName: q.trim() })} />}
      </Card>
      {d.trained.length > 0 && (
        <Card style={{ gap: 8 }}>
          <Text style={t.h}>Dentists You Trained ({d.trained.length})</Text>
          {d.trained.map(x => (
            <View key={x.id} style={t.row}>
              <Avatar name={x.student.name} photo={x.student.photo} size={30} />
              <Text style={[t.name, { flex: 1 }]} onPress={() => { tap(); openDentist(x.student.slug) }}>{x.student.name}</Text>
            </View>
          ))}
        </Card>
      )}
    </>
  )
}
