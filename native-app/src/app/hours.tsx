// Working hours: open or closed each day, opening and closing time, and a
// lunch break. These decide the free times patients can book online.
import { useEffect, useState } from 'react'
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Button, Card, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { showActions } from '../components/ActionSheet'
import { api, send } from '../lib/api'
import { slot } from '../lib/format'
import { C, R } from '../lib/theme'

type Day = { is_open: boolean; open_time: string; close_time: string; has_break: boolean; break_start: string; break_end: string }
const DAYS: Array<[string, string]> = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']]
// 6:00 AM to 10:00 PM, every 30 minutes.
const TIMES = Array.from({ length: 33 }, (_, i) => { const m = 360 + i * 30; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` })

const same = (a: Day, b: Day) => a.open_time === b.open_time && a.close_time === b.close_time && a.has_break === b.has_break
  && (!a.has_break || (a.break_start === b.break_start && a.break_end === b.break_end))

// One "usual hours" card for every open day, day chips for open or closed,
// and only the days with different hours listed under it (4 Dec 2026; was
// seven big cards).
export default function Hours() {
  const [hours, setHours] = useState<Record<string, Day> | null>(null)
  const [base, setBase] = useState<Day | null>(null)
  const [custom, setCustom] = useState<Set<string>>(new Set())
  const [openDay, setOpenDay] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    api<{ hours: Record<string, Day> }>('/api/app/hours').then(r => {
      setHours(r.hours)
      // The usual hours: the times most open days share.
      const open = DAYS.map(([k]) => r.hours[k]).filter(d => d?.is_open)
      const usual = open.slice().sort((x, y) => open.filter(o => same(o, y)).length - open.filter(o => same(o, x)).length)[0] || r.hours.mon
      setBase(usual)
      setCustom(new Set(DAYS.map(([k]) => k).filter(k => r.hours[k]?.is_open && !same(r.hours[k], usual))))
    }).catch(e => setError((e as Error).message))
  }, [])

  const setDay = (k: string, p: Partial<Day>) => { setDirty(true); setHours(h => (h ? { ...h, [k]: { ...h[k], ...p } } : h)) }
  function setUsual(p: Partial<Day>) {
    if (!base || !hours) return
    const next = { ...base, ...p }
    setBase(next); setDirty(true)
    // Every open day that isn't marked different follows the usual hours.
    setHours(Object.fromEntries(DAYS.map(([k]) => [k, custom.has(k) ? hours[k] : { ...hours[k], ...p }])))
  }
  function pick(title: string, onPick: (t: string) => void) {
    tap()
    showActions({ title, options: TIMES.map(t => ({ text: slot(t), onPress: () => onPick(t) })) })
  }
  function toggleOpen(k: string) {
    if (!hours || !base) return
    tap()
    const open = !hours[k].is_open
    setDay(k, open ? { ...base, is_open: true } : { is_open: false })
    if (!open) setCustom(c => { const n = new Set(c); n.delete(k); return n })
  }
  function makeDifferent(k: string) { setCustom(c => new Set(c).add(k)); setOpenDay(k) }
  function makeUsual(k: string) {
    if (!base) return
    setDay(k, { ...base, is_open: true })
    setCustom(c => { const n = new Set(c); n.delete(k); return n }); setOpenDay(null)
  }

  async function save() {
    setBusy(true)
    try { await send('/api/app/hours', { hours }); tap(); setDirty(false); router.back() }
    catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }

  const label = (k: string) => DAYS.find(d => d[0] === k)![1]
  const summary = (d: Day) => `${slot(d.open_time)} – ${slot(d.close_time)}${d.has_break ? ` · Break ${slot(d.break_start)} – ${slot(d.break_end)}` : ''}`

  const editor = (d: Day, onSet: (p: Partial<Day>) => void, name: string) => (
    <>
      <View style={st.times}>
        <Time label="Opens" value={d.open_time} onPress={() => pick(`${name}: Opens`, t => onSet({ open_time: t }))} />
        <Time label="Closes" value={d.close_time} onPress={() => pick(`${name}: Closes`, t => onSet({ close_time: t }))} />
      </View>
      <View style={st.head}>
        <Text style={[st.sub, { flex: 1 }]}>Lunch Break</Text>
        <Switch value={d.has_break} onValueChange={v => onSet({ has_break: v })} trackColor={{ true: C.teal, false: '#CBD5E1' }} thumbColor="#fff" />
      </View>
      {d.has_break ? (
        <View style={st.times}>
          <Time label="From" value={d.break_start} onPress={() => pick(`${name}: Break From`, t => onSet({ break_start: t }))} />
          <Time label="To" value={d.break_end} onPress={() => pick(`${name}: Break To`, t => onSet({ break_end: t }))} />
        </View>
      ) : null}
    </>
  )

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar title="Working Hours" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 24 }}>
        {error ? <Card><Text style={{ color: C.body }}>{error}</Text></Card> : !hours || !base ? (
          [0, 1, 2].map(i => <Skeleton key={i} style={{ height: 110, borderRadius: R.card }} />)
        ) : (
          <>
            <Card style={{ gap: 10 }}>
              <Text style={st.day}>Days Open</Text>
              <View style={st.dayRow}>
                {DAYS.map(([k, l]) => (
                  <Pressable key={k} onPress={() => toggleOpen(k)} style={[st.dayChip, hours[k].is_open && st.dayChipOn]} accessibilityRole="checkbox" accessibilityState={{ checked: hours[k].is_open }} accessibilityLabel={l}>
                    <Text style={[st.dayChipText, hours[k].is_open && { color: '#fff' }]}>{l.slice(0, 3)}</Text>
                  </Pressable>
                ))}
              </View>
            </Card>
            <Card style={{ gap: 10 }}>
              <Text style={st.day}>Usual Hours</Text>
              {editor(base, setUsual, 'Usual hours')}
            </Card>
            <Text style={st.section}>Different Hours on Some Days</Text>
            <Card style={{ paddingVertical: 4 }}>
            {DAYS.filter(([k]) => hours[k].is_open).map(([k], i) => {
              const d = hours[k]
              const diff = custom.has(k)
              return (
                <View key={k} style={[{ gap: 10, paddingVertical: 10 }, i > 0 && st.rowLine]}>
                  <Pressable style={st.head} onPress={() => { tap(); if (diff) setOpenDay(o => (o === k ? null : k)); else makeDifferent(k) }}>
                    <View style={{ flex: 1 }}>
                      <Text style={st.dayName}>{label(k)}</Text>
                      <Text style={st.sub}>{diff ? summary(d) : 'Usual hours'}</Text>
                    </View>
                    <Text style={st.link}>{diff ? (openDay === k ? 'Done' : 'Change') : 'Set Different'}</Text>
                  </Pressable>
                  {diff && openDay === k ? (
                    <>
                      {editor(d, p => setDay(k, p), label(k))}
                      <Pressable onPress={() => { tap(); makeUsual(k) }} hitSlop={6}><Text style={st.link}>Use Usual Hours</Text></Pressable>
                    </>
                  ) : null}
                </View>
              )
            })}
            </Card>
          </>
        )}
        <Text style={st.hint}>Patients can book online only inside these hours.</Text>
      </ScrollView>
      <View style={st.foot}><Button label={dirty ? 'Save Hours' : 'No Changes'} disabled={!dirty || !hours} busy={busy} onPress={save} /></View>
    </SafeAreaView>
  )
}

function Time({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={st.time} accessibilityLabel={`${label} ${slot(value)}`}>
      <Text style={st.timeLabel}>{label}</Text>
      <Text style={st.timeValue}>{slot(value)}</Text>
    </Pressable>
  )
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  day: { flex: 1, fontSize: 16, fontWeight: '800', color: C.ink },
  sub: { fontSize: 13.5, color: C.mute, fontWeight: '600' },
  times: { flexDirection: 'row', gap: 8 },
  time: { flex: 1, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, padding: 10 },
  timeLabel: { fontSize: 12, fontWeight: '700', color: C.mute },
  timeValue: { fontSize: 16, fontWeight: '800', color: C.ink, marginTop: 2 },
  link: { fontSize: 13.5, fontWeight: '700', color: C.tealDark },
  dayName: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  dayRow: { flexDirection: 'row', gap: 6 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  dayChip: { flex: 1, height: 40, borderRadius: 10, borderWidth: 1.5, borderColor: '#CBD5E1', alignItems: 'center', justifyContent: 'center' },
  dayChipOn: { backgroundColor: C.tealDark, borderColor: C.tealDark },
  dayChipText: { fontSize: 13, fontWeight: '700', color: C.body },
  section: { fontSize: 13, fontWeight: '800', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.4, paddingHorizontal: 4, marginTop: 4 },
  hint: { fontSize: 12.5, color: C.mute, paddingHorizontal: 4 },
  foot: { padding: 12, backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
})
