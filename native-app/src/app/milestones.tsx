// My Milestones (7 Dec 2026, same as dentistinindia.in/milestones): what's
// due today, colleagues celebrating, add a career first, a number I'm proud
// of (dentists only), my special dates, and what I shared so far.
import { useEffect, useState } from 'react'
import { Alert, Pressable, Share, Switch, Text, TextInput, View } from 'react-native'
import { Button, Card, Chip, tap } from '../components/ui'
import { NotReady, Screen, t, useLoad } from '../components/Screen'
import { Celebrating, TodayMilestone, type Celebration, type DueCard } from '../components/Milestones'
import { DateField, fromIso, toIso } from '../components/DateField'
import { api, send } from '../lib/api'
import { C } from '../lib/theme'

interface Data {
  ready: boolean; student: boolean; today: string
  dates: { birthday: string | null; birthdayShow: boolean; clinicOpenedOn: string | null; practiceStartedOn: string | null }
  due: DueCard[]; celebrating: Celebration[]
  shared: Array<{ id: string; kind: string; title: string; occurred_on: string; audience: string; proof: string; congrats: number; link: string | null }>
  careerFirsts: Array<{ key: string; label: string; detail: string | null }>
  treatments: Array<{ key: string; label: string; canVerify: boolean }>
  periods: Array<{ key: string; label: string }>
}

export default function MilestonesScreen() {
  const load = useLoad<Data>('/api/app/milestones')
  return (
    <Screen title="My Milestones" load={load}>{() => {
      const d = load.data!
      if (!d.ready) return <NotReady what="Milestones" />
      return (
        <>
          <Text style={t.sub}>Like birthdays on social media, for your life as a dentist. Add your dates once; each year on the day we prepare a post, and colleagues can congratulate you.</Text>
          {d.due.map(c => <TodayMilestone key={`${c.due.kind}-${c.due.occurredOn}`} card={c} />)}
          <Celebrating list={d.celebrating} />
          <CareerFirst d={d} onDone={load.reload} />
          {!d.student && <ProudNumber d={d} onDone={load.reload} />}
          <SpecialDates d={d} onDone={load.reload} />
          {d.shared.length > 0 && (
            <Card style={{ gap: 10 }}>
              <Text style={t.h}>Shared So Far</Text>
              {d.shared.map(r => {
                const birthday = r.kind === 'birthday'
                return (
                  <View key={r.id} style={[t.row, { alignItems: 'flex-start' }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={t.name}>{birthday ? 'Birthday' : r.title}{r.kind === 'number' ? (r.proof === 'verified' ? ' · Verified' : ' · Self-Declared') : ''}</Text>
                      <Text style={t.small}>{fromIso(r.occurred_on)} · {r.congrats} {birthday ? 'wished you' : 'congratulated'}</Text>
                    </View>
                    {r.link && <Text style={t.link} onPress={() => { tap(); Share.share({ message: `${r.title} 🎉 ${r.link}` }).catch(() => {}) }}>Share</Text>}
                    {!birthday && <Text style={[t.link, { color: C.mute }]} onPress={() => remove(r.id, load.reload)}>Remove</Text>}
                  </View>
                )
              })}
            </Card>
          )}
          <Card><Text style={t.sub}><Text style={{ fontWeight: '800', color: C.ink }}>Who sees what. </Text>Clinic anniversaries, years in practice and career firsts show on your profile, so patients can see them too. Your birthday is only for colleagues who follow you, and only if you switch it on. Numbers you are proud of are for dentists only.</Text></Card>
        </>
      )
    }}</Screen>
  )
}

function remove(id: string, reload: () => void) {
  Alert.alert('Remove this milestone?', 'It disappears from your profile and colleagues’ feeds.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: async () => {
      try { await send('/api/milestones', { action: 'remove', id }); reload() }
      catch (e) { Alert.alert('Could not remove', (e as Error).message) }
    } },
  ])
}

function CareerFirst({ d, onDone }: { d: Data; onDone: () => void }) {
  const [type, setType] = useState<string | null>(null)
  const [detail, setDetail] = useState('')
  const [on, setOn] = useState(fromIso(d.today))
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const pick = d.careerFirsts.find(c => c.key === type)
  async function post() {
    const iso = toIso(on)
    if (!type || !iso) { Alert.alert('Almost there', 'Pick what happened and check the date.'); return }
    setBusy(true)
    try {
      await send('/api/milestones', { action: 'first', type, detail, note, occurredOn: iso })
      setType(null); setDetail(''); setNote('')
      Alert.alert('Posted', 'Your colleagues can now congratulate you.')
      onDone()
    } catch (e) { Alert.alert('Could not post', (e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <Card style={{ gap: 10 }}>
      <Text style={t.h}>Add a Career First</Text>
      <Text style={t.sub}>Finished internship, first job, opened your own clinic, first implant. Tell your colleagues.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {d.careerFirsts.map(c => <Chip key={c.key} label={c.label} on={type === c.key} onPress={() => setType(c.key)} />)}
      </View>
      {pick && (
        <>
          {pick.detail && <TextInput value={detail} onChangeText={setDetail} placeholder={pick.detail} placeholderTextColor={C.faint} maxLength={60} style={t.input} />}
          <DateField label="When" value={on} onChange={setOn} />
          <TextInput value={note} onChangeText={setNote} placeholder="A line about it (optional)" placeholderTextColor={C.faint} maxLength={200} multiline style={[t.input, { minHeight: 60, textAlignVertical: 'top' }]} />
          <Button label="Post It" busy={busy} onPress={post} />
        </>
      )}
    </Card>
  )
}

function ProudNumber({ d, onDone }: { d: Data; onDone: () => void }) {
  const [tr, setTr] = useState<string | null>(null)
  const [period, setPeriod] = useState('all')
  const [n, setN] = useState('')
  const [other, setOther] = useState('')
  const [note, setNote] = useState('')
  const [count, setCount] = useState<number | null>(null)
  const [verified, setVerified] = useState(false)
  const [busy, setBusy] = useState(false)
  const pick = d.treatments.find(x => x.key === tr)
  const canCount = !!pick?.canVerify && period !== 'day'
  useEffect(() => {
    setCount(null); setVerified(false)
    if (!tr || !canCount) return
    api<{ count: number }>(`/api/milestones?count=${encodeURIComponent(tr)}&period=${period}`).then(r => setCount(r.count)).catch(() => {})
  }, [tr, period, canCount])
  async function post() {
    if (!tr) return
    setBusy(true)
    try {
      await send('/api/milestones', { action: 'number', treatment: tr, n: Number(n.replace(/,/g, '')), period, other, note, verified })
      setTr(null); setN(''); setOther(''); setNote('')
      Alert.alert('Posted', 'Shown to signed-in dentists on your profile.')
      onDone()
    } catch (e) { Alert.alert('Could not post', (e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <Card style={{ gap: 10 }}>
      <Text style={t.h}>A Number I’m Proud Of</Text>
      <Text style={t.sub}>300 aligner cases, 100 implants, 10 implants in one day. For dentists only.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {d.treatments.map(x => <Chip key={x.key} label={x.label} on={tr === x.key} onPress={() => setTr(x.key)} />)}
      </View>
      {pick && (
        <>
          {tr === 'other' && <TextInput value={other} onChangeText={setOther} placeholder="What? e.g. sinus lifts" placeholderTextColor={C.faint} maxLength={40} style={t.input} />}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {d.periods.map(p => <Chip key={p.key} label={p.label} on={period === p.key} onPress={() => setPeriod(p.key)} />)}
          </View>
          {canCount && count !== null && count > 0 && (
            <View style={[t.row, { justifyContent: 'space-between' }]}>
              <Text style={[t.sub, { flex: 1 }]}>Use the {count} approved case{count === 1 ? '' : 's'} you posted on dentistIN (Verified)</Text>
              <Switch value={verified} onValueChange={setVerified} trackColor={{ true: C.teal, false: C.line }} />
            </View>
          )}
          {!verified && <TextInput value={n} onChangeText={setN} placeholder="Your number" placeholderTextColor={C.faint} keyboardType="number-pad" maxLength={7} style={t.input} />}
          <TextInput value={note} onChangeText={setNote} placeholder="A line about it (optional)" placeholderTextColor={C.faint} maxLength={200} style={t.input} />
          <Text style={t.small}>{verified ? 'Verified: we counted your approved cases.' : 'Self-Declared: the number you typed.'}</Text>
          <Button label="Post It" busy={busy} disabled={!verified && !n.trim()} onPress={post} />
        </>
      )}
    </Card>
  )
}

function SpecialDates({ d, onDone }: { d: Data; onDone: () => void }) {
  const [clinic, setClinic] = useState(fromIso(d.dates.clinicOpenedOn))
  const [practice, setPractice] = useState(fromIso(d.dates.practiceStartedOn))
  const [birthday, setBirthday] = useState(fromIso(d.dates.birthday))
  const [show, setShow] = useState(d.dates.birthdayShow)
  const [busy, setBusy] = useState(false)
  async function save() {
    const a = toIso(clinic), b = toIso(practice), c = toIso(birthday)
    if (a === null || b === null || c === null) { Alert.alert('Check the dates', 'Please type each date as DD/MM/YYYY, or leave it empty.'); return }
    setBusy(true)
    try { await send('/api/milestones/dates', { clinicOpenedOn: a, practiceStartedOn: b, birthday: c, birthdayShow: show }); tap(); Alert.alert('Saved'); onDone() }
    catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <Card style={{ gap: 10 }}>
      <Text style={t.h}>My Special Dates</Text>
      {!d.student && <DateField label="Clinic opened on" value={clinic} onChange={setClinic} />}
      <DateField label="Started practising on" value={practice} onChange={setPractice} />
      <DateField label="Birthday (never public)" value={birthday} onChange={setBirthday} />
      <Pressable onPress={() => setShow(!show)} style={[t.row, { justifyContent: 'space-between' }]}>
        <Text style={[t.sub, { flex: 1 }]}>Tell colleagues who follow me on my birthday</Text>
        <Switch value={show} onValueChange={setShow} trackColor={{ true: C.teal, false: C.line }} />
      </Pressable>
      <Button label="Save Dates" busy={busy} onPress={save} />
    </Card>
  )
}
