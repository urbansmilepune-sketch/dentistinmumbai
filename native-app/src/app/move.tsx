// Move an appointment to another day or time. Shows the clinic's open
// hours (same rule as the booking page) with booked times greyed out.
// Saving goes through the website's own route with status 'confirmed', so
// the patient gets the confirmation with the NEW date and time.
import { useEffect, useMemo, useState } from 'react'
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Button, Card, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { DayStrip } from '../components/DayStrip'
import { api, send } from '../lib/api'
import { addDays, isPast, longDate, type ClinicDay } from '../lib/clinic'
import { normSlot, slot } from '../lib/format'
import { homeChanged } from '../lib/useHome'
import { C, R } from '../lib/theme'

export default function MoveAppointment() {
  const p = useLocalSearchParams<{ id: string; name?: string; date?: string; time?: string }>()
  const [date, setDate] = useState<string | null>(null)
  const [day, setDay] = useState<ClinicDay | null>(null)
  const [today, setToday] = useState<string | null>(null)
  const [pick, setPick] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [tries, setTries] = useState(0)

  useEffect(() => {
    let live = true
    setDay(null)
    setPick(null)
    api<ClinicDay>(`/api/app/clinic${date ? `?date=${date}` : ''}`)
      .then(r => { if (!live) return; setDay(r); setToday(r.today); setError(null); if (!date) setDate(r.date) })
      .catch(e => { if (live) setError((e as Error).message) })
    return () => { live = false }
  }, [date, tries])

  const days = useMemo(() => (today ? Array.from({ length: 21 }, (_, i) => addDays(today, i)) : []), [today])
  const sameAsNow = (t: string) => date === p.date && normSlot(p.time) === t

  async function save() {
    if (!date || !pick) return
    setBusy(true)
    try {
      await send(`/api/dentist/appointments/${p.id}`, { appt_date: date, time_slot: pick, status: 'confirmed' }, 'PATCH')
      tap()
      homeChanged()
      router.back()
    } catch (e) {
      Alert.alert('Could not move it', (e as Error).message)
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar title="Move to Another Time" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 24 }}>
        <Card style={{ gap: 2 }}>
          <Text style={st.name}>{p.name || 'Patient'}</Text>
          <Text style={st.sub}>Current Time: {[p.date ? longDate(p.date) : null, slot(p.time || null)].filter(Boolean).join(', ') || 'no time set'}</Text>
        </Card>

        {today && date ? <DayStrip days={days} today={today} value={date} onChange={setDate} /> : <Skeleton style={{ height: 62 }} />}

        {error ? (
          <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={() => { setError(null); setTries(n => n + 1) }} /></Card>
        ) : !day ? (
          <Skeleton style={{ height: 180, borderRadius: R.card }} />
        ) : day.closed ? (
          <Card><Text style={st.empty}>The clinic is closed on {longDate(day.date)}. Pick another day.</Text></Card>
        ) : day.slots.length === 0 ? (
          <Card><Text style={st.empty}>No clinic hours set for this day.</Text></Card>
        ) : (
          <View style={st.grid}>
            {day.slots.map(s => {
              const mine = sameAsNow(s.time)
              const off = (s.taken && !mine) || isPast(day.date, s.time, day.today)
              const on = pick === s.time
              return (
                <Pressable key={s.time} disabled={off || mine} onPress={() => { tap(); setPick(s.time) }}
                  style={[st.slot, off && st.slotOff, mine && st.slotMine, on && st.slotOn]}
                  accessibilityLabel={`${slot(s.time)}${off ? ', not free' : ''}`}>
                  <Text style={[st.slotText, off && { color: C.faint, textDecorationLine: 'line-through' }, on && { color: '#fff' }]}>{slot(s.time)}</Text>
                  {mine ? <Text style={st.slotNote}>Current</Text> : null}
                </Pressable>
              )
            })}
          </View>
        )}
        <Text style={st.hint}>Greyed times are booked or already past. The patient gets a WhatsApp and email with the new time.</Text>
      </ScrollView>
      <View style={st.foot}>
        <Button label={pick && date ? `Move to ${longDate(date)}, ${slot(pick)}` : 'Pick a New Time'} disabled={!pick} busy={busy} onPress={save} />
      </View>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  name: { fontSize: 17, fontWeight: '800', color: C.ink },
  sub: { fontSize: 13.5, color: C.mute },
  empty: { color: C.body, fontSize: 15, textAlign: 'center', paddingVertical: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { width: '31.5%', height: 52, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  slotOff: { backgroundColor: C.bg, borderColor: C.bg },
  slotMine: { borderColor: C.teal, borderStyle: 'dashed' },
  slotOn: { backgroundColor: C.tealDark, borderColor: C.tealDark },
  slotText: { fontSize: 15, fontWeight: '700', color: C.ink },
  slotNote: { fontSize: 10.5, fontWeight: '800', color: C.tealDark, marginTop: 1 },
  hint: { fontSize: 12.5, color: C.mute, lineHeight: 17, paddingHorizontal: 4 },
  foot: { padding: 12, backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
})
