// Daily MDS Questions (12-13 Dec 2026, same as dentistinindia.in/mds): 2
// questions a day and a Weekly Case, streak with one free skip a
// week, Report a Mistake, a daily reminder, and this week's college ranking
// (verified students only, colleges with 10+).
import { useState } from 'react'
import { Alert, Pressable, Share, Switch, Text, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import { Button, Card, Chip, tap } from '../components/ui'
import { NotReady, Screen, t, useLoad } from '../components/Screen'
import { send } from '../lib/api'
import { C } from '../lib/theme'

interface Item {
  kind: 'daily' | 'weekly'; slot: number; title: string | null
  question: { id: string; number: number; subjectLabel: string; text: string; options: string[]; checkedBy: string[]; byDentistin?: boolean }
  answered: null | { choice: number; correct: number; right: boolean; explanation: string; reference: string | null; pctRight: number; answers: number }
}
interface View_ {
  enabled: boolean
  sees: boolean
  items: Item[]
  streak: { current: number; best: number; week: boolean[]; skipUsed: boolean; accuracy: number | null; total: number }
  reminderHour: number | null
  college: { id: string; name: string } | null
  verifiedStudent: boolean
  student: boolean
  inviteUrl?: string
}
interface Rank { id: string; name: string; pct: number; rank: number }

const L = ['A', 'B', 'C', 'D']
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const HOURS = Array.from({ length: 16 }, (_, i) => i + 6)
const ordinal = (n: number) => {
  const v = n % 100
  return `${n}${v >= 11 && v <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`
}
const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`

export default function MdsScreen() {
  const load = useLoad<View_>('/api/mds')
  const ranking = useLoad<{ ready: boolean; rows: Rank[] }>('/api/mds/ranking')
  const onView = (nv: View_) => load.setData({ ...nv, inviteUrl: load.data?.inviteUrl })
  async function prefs(p: { show?: boolean; reminderHour?: number | null }) {
    const v = load.data
    if (!v) return
    load.setData({ ...v, ...(p.show !== undefined ? { sees: p.show } : {}), ...(p.reminderHour !== undefined ? { reminderHour: p.reminderHour } : {}) })
    send('/api/mds/prefs', p).catch(() => {})
  }

  return (
    <Screen title="Daily MDS Question" load={load}>{() => {
      const v = load.data!
      if (!v.enabled) return <NotReady what="The Daily MDS Question" />
      const s = v.streak
      const rows = ranking.data?.rows || []
      const mine = v.college ? rows.find(r => r.id === v.college!.id) : null
      return (
        <>
          <Card style={{ gap: 8, backgroundColor: C.ink, borderWidth: 0 }}>
            <View style={[t.row, { justifyContent: 'space-between', alignItems: 'flex-start' }]}>
              <View>
                <Text style={{ fontSize: 28, fontWeight: '800', color: '#fff' }}>{s.current} day{s.current === 1 ? '' : 's'}</Text>
                <Text style={{ fontSize: 13, color: '#94A3B8' }}>Streak · Best: {s.best} day{s.best === 1 ? '' : 's'}</Text>
              </View>
              {s.accuracy !== null ? <Text style={[t.pill, { backgroundColor: C.orange, color: '#fff' }]}>{s.accuracy}% Correct</Text> : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {DAYS.map((d, i) => (
                <View key={i} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
                  <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: s.week[i] ? C.orange : 'rgba(255,255,255,0.12)' }} />
                  <Text style={{ fontSize: 11, color: '#94A3B8' }}>{d}</Text>
                </View>
              ))}
            </View>
            <Text style={{ fontSize: 12.5, color: '#94A3B8' }}>{s.skipUsed ? 'Free skip used this week.' : 'Miss one day a week and your streak stays.'}</Text>
          </Card>

          {v.items.length === 0 ? (
            <Card><Text style={t.body}>Today’s questions are on their way. Please check back soon.</Text></Card>
          ) : v.items.map(it => <QuestionCard key={it.question.id} it={it} onView={onView} />)}

          <Card style={{ gap: 10 }}>
            <Text style={t.h}>Daily Reminder</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip label="Off" on={v.reminderHour === null} onPress={() => prefs({ reminderHour: null })} />
              {HOURS.map(h => <Chip key={h} label={hourLabel(h)} on={v.reminderHour === h} onPress={() => prefs({ reminderHour: h })} />)}
            </View>
            <Text style={t.small}>One phone alert a day, only if you haven’t answered yet.</Text>
            <View style={[t.row, { justifyContent: 'space-between' }]}>
              <Text style={[t.sub, { flex: 1 }]}>Show the question on my Home</Text>
              <Switch value={v.sees} onValueChange={b => prefs({ show: b })} trackColor={{ true: C.teal, false: C.line }} />
            </View>
          </Card>

          <Card style={{ gap: 10 }}>
            <Text style={t.h}>College Ranking This Week</Text>
            <Text style={t.small}>Ranked by how many of each college’s verified students answer daily, so small colleges can win. A college shows once it has 10 verified students.</Text>
            {rows.length === 0 ? <Text style={t.sub}>No college has 10 verified students yet. Invite your classmates to start your college’s ranking.</Text>
              : rows.slice(0, 10).map(r => (
                <View key={r.id} style={[t.row, { padding: 6, borderRadius: 10, backgroundColor: v.college?.id === r.id ? C.tealSoft : 'transparent' }]}>
                  <Text style={{ width: 22, fontWeight: '800', color: C.mute }}>{r.rank}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={t.name} numberOfLines={1}>{r.name}</Text>
                    <View style={{ height: 7, backgroundColor: '#EEF2F7', borderRadius: 99, marginTop: 4, overflow: 'hidden' }}>
                      <View style={{ width: `${Math.min(100, r.pct)}%`, height: '100%', backgroundColor: C.teal }} />
                    </View>
                  </View>
                  <Text style={{ fontWeight: '800', color: C.ink }}>{r.pct}%</Text>
                </View>
              ))}
            {mine && mine.rank > 10 ? <Text style={t.body}>Your college is {ordinal(mine.rank)} at {mine.pct}%.</Text> : null}
            {v.student && !v.verifiedStudent ? <Button label="Verify Your College ID to Count" onPress={() => router.push({ pathname: '/verify', params: { next: '/mds' } } as never)} /> : null}
            <Button label="Invite Classmates" kind="ghost" onPress={() => Share.share({ message: `I answer 2 MDS questions a day on dentistIN. Join so our college climbs the ranking: ${v.inviteUrl || 'https://dentistinindia.in/join'}` }).catch(() => {})} />
          </Card>
        </>
      )
    }}</Screen>
  )
}

function QuestionCard({ it, onView }: { it: Item; onView: (v: View_) => void }) {
  const q = it.question
  const a = it.answered
  const [busy, setBusy] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [note, setNote] = useState('')
  const [reported, setReported] = useState(false)
  async function answer(choice: number) {
    if (a || busy) return
    setBusy(true)
    try {
      const r = await send<{ ok: boolean; view: View_ }>('/api/mds/answer', { questionId: q.id, choice })
      onView(r.view)
    } catch (e) { Alert.alert('Could not save', (e as Error).message) } finally { setBusy(false) }
  }
  async function report() {
    try { await send('/api/mds/report', { questionId: q.id, note }); setReported(true); setReporting(false) }
    catch (e) { Alert.alert('Could not send', (e as Error).message) }
  }
  return (
    <Card style={{ gap: 10 }}>
      <Text style={[t.pill, it.kind === 'weekly' && { backgroundColor: '#FFF4EB', color: C.orange }]}>{it.kind === 'weekly' ? `Weekly Case ${q.number}${it.title ? `: ${it.title}` : ''}` : `Question ${q.number}`} · {q.subjectLabel}</Text>
      <Text style={[t.body, { fontWeight: '700' }]}>{q.text}</Text>
      {q.options.map((o, i) => {
        const isRight = a && i === a.correct
        const isWrongPick = a && i === a.choice && !a.right
        return (
          <Pressable key={i} disabled={!!a || busy} onPress={() => { tap(); answer(i) }} accessibilityRole="button"
            style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 48, padding: 10, borderRadius: 12, borderWidth: 1.5,
              borderColor: isRight ? C.teal : isWrongPick ? C.orange : C.line, backgroundColor: isRight ? C.tealSoft : isWrongPick ? '#FFF4EB' : '#fff' }}>
            <Text style={{ fontWeight: '800', color: C.ink, width: 18 }}>{L[i]}</Text>
            <Text style={[t.body, { flex: 1 }]}>{o}</Text>
            {isRight ? <Text style={{ color: C.teal, fontWeight: '800' }}>✓</Text> : null}
          </Pressable>
        )
      })}
      {a ? (
        <>
          <Text style={[t.h, { color: a.right ? C.teal : C.orange }]}>{a.right ? 'Right!' : `The answer is ${L[a.correct]}.`}</Text>
          <Text style={t.body}>{a.explanation}</Text>
          {a.reference ? <Text style={t.small}>Reference: {a.reference}</Text> : null}
          <Text style={t.small}>{a.pctRight}% of {a.answers} got it right.{q.byDentistin ? ' Prepared by dentistIN.' : q.checkedBy.length ? ` Checked by ${q.checkedBy.join(' and ')}.` : ''}</Text>
          {reported ? <Text style={t.small}>Thanks. Our team will check it.</Text> : reporting ? (
            <>
              <TextInput value={note} onChangeText={setNote} placeholder="What looks wrong? (optional)" placeholderTextColor={C.faint} multiline maxLength={500} style={[t.input, { minHeight: 70, textAlignVertical: 'top' }]} />
              <View style={t.row}><Button label="Send Report" onPress={report} style={{ flex: 1 }} /><Button label="Cancel" kind="ghost" onPress={() => setReporting(false)} style={{ flex: 1 }} /></View>
            </>
          ) : <Text style={t.link} onPress={() => { tap(); setReporting(true) }}>Report a Mistake</Text>}
        </>
      ) : <Text style={t.small}>Tap an answer. You get one try.</Text>}
    </Card>
  )
}
