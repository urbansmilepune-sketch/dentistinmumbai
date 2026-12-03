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

export default function Hours() {
  const [hours, setHours] = useState<Record<string, Day> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)

  useEffect(() => { api<{ hours: Record<string, Day> }>('/api/app/hours').then(r => setHours(r.hours)).catch(e => setError((e as Error).message)) }, [])

  const set = (k: string, p: Partial<Day>) => { setDirty(true); setHours(h => (h ? { ...h, [k]: { ...h[k], ...p } } : h)) }

  function pick(k: string, field: keyof Day, label: string) {
    tap()
    showActions({ title: `${DAYS.find(d => d[0] === k)![1]}: ${label}`, options: TIMES.map(t => ({ text: slot(t), onPress: () => set(k, { [field]: t } as Partial<Day>) })) })
  }

  function copyToAll(k: string) {
    if (!hours) return
    const src = hours[k]
    setDirty(true)
    setHours(Object.fromEntries(DAYS.map(([d]) => [d, d === k ? src : { ...src, is_open: hours[d].is_open }])))
  }

  async function save() {
    setBusy(true)
    try { await send('/api/app/hours', { hours }); tap(); setDirty(false); router.back() }
    catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar title="Working Hours" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 24 }}>
        {error ? <Card><Text style={{ color: C.body }}>{error}</Text></Card> : !hours ? (
          [0, 1, 2, 3].map(i => <Skeleton key={i} style={{ height: 90, borderRadius: R.card }} />)
        ) : DAYS.map(([k, label]) => {
          const d = hours[k]
          return (
            <Card key={k} style={{ gap: 10 }}>
              <View style={st.head}>
                <Text style={st.day}>{label}</Text>
                <Text style={st.sub}>{d.is_open ? 'Open' : 'Closed'}</Text>
                <Switch value={d.is_open} onValueChange={v => set(k, { is_open: v })} trackColor={{ true: C.teal, false: '#CBD5E1' }} thumbColor="#fff" />
              </View>
              {d.is_open ? (
                <>
                  <View style={st.times}>
                    <Time label="Opens" value={d.open_time} onPress={() => pick(k, 'open_time', 'opens')} />
                    <Time label="Closes" value={d.close_time} onPress={() => pick(k, 'close_time', 'closes')} />
                  </View>
                  <View style={st.head}>
                    <Text style={[st.sub, { flex: 1 }]}>Lunch Break</Text>
                    <Switch value={d.has_break} onValueChange={v => set(k, { has_break: v })} trackColor={{ true: C.teal, false: '#CBD5E1' }} thumbColor="#fff" />
                  </View>
                  {d.has_break ? (
                    <View style={st.times}>
                      <Time label="From" value={d.break_start} onPress={() => pick(k, 'break_start', 'break from')} />
                      <Time label="To" value={d.break_end} onPress={() => pick(k, 'break_end', 'break to')} />
                    </View>
                  ) : null}
                  <Pressable onPress={() => { tap(); copyToAll(k) }} hitSlop={6}><Text style={st.link}>Use these times for all open days</Text></Pressable>
                </>
              ) : null}
            </Card>
          )
        })}
        <Text style={st.hint}>Patients can book online only inside these hours.</Text>
      </ScrollView>
      <View style={st.foot}><Button label={dirty ? 'Save Hours' : 'No changes'} disabled={!dirty || !hours} busy={busy} onPress={save} /></View>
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
  hint: { fontSize: 12.5, color: C.mute, paddingHorizontal: 4 },
  foot: { padding: 12, backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
})
