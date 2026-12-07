// Week calendar: seven days of appointments, previous and next week. Tap a
// day to open it in the Clinic tab, or an appointment for the patient file.
import { useCallback, useEffect, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Skeleton, tap } from '../components/ui'
import { TopBar, BarIcon } from '../components/TopBar'
import { api } from '../lib/api'
import { STATUS, addDays, longDate } from '../lib/clinic'
import { slot } from '../lib/format'
import { C, R } from '../lib/theme'

interface CalAppt { id: string; patientId: string | null; patientName: string; phone: string | null; date: string; time: string | null; status: string; treatment: string | null; notes: string | null }
interface Week { today: string; start: string; days: Array<{ date: string; appointments: CalAppt[] }> }

export default function Calendar() {
  const [start, setStart] = useState<string | null>(null)
  const [week, setWeek] = useState<Week | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (s: string | null) => {
    try {
      const r = await api<Week>(`/api/app/calendar${s ? `?start=${s}` : ''}`)
      setWeek(r); setError(null)
      if (!s) setStart(r.start)
    } catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useEffect(() => { load(start) }, [start, load])

  const go = (n: number) => { if (!start) return; tap(); setWeek(null); setStart(addDays(start, n)) }
  const total = week?.days.reduce((s, d) => s + d.appointments.length, 0) ?? 0

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Calendar" right={<BarIcon name="add" label="Add Appointment" onPress={() => router.push('/walkin')} />} />
      <View style={st.nav}>
        <Pressable onPress={() => go(-7)} hitSlop={8} style={st.arrow} accessibilityLabel="Previous week"><Ionicons name="chevron-back" size={22} color={C.ink} /></Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={st.range}>{start ? `${longDate(start)} – ${longDate(addDays(start, 6))}` : ' '}</Text>
          <Text style={st.sub}>{week ? `${total} appointment${total === 1 ? '' : 's'}` : ' '}</Text>
        </View>
        <Pressable onPress={() => go(7)} hitSlop={8} style={st.arrow} accessibilityLabel="Next week"><Ionicons name="chevron-forward" size={22} color={C.ink} /></Pressable>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(start) }} colors={[C.tealDark]} />}
      >
        {error && !week ? (
          <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={() => load(start)} /></Card>
        ) : !week ? (
          [0, 1, 2, 3].map(i => <Skeleton key={i} style={{ height: 90, borderRadius: R.card }} />)
        ) : week.days.map(d => (
          <View key={d.date} style={[st.day, d.date === week.today && { borderColor: C.teal, borderWidth: 1.5 }]}>
            <Pressable onPress={() => { tap(); router.push({ pathname: '/(tabs)/clinic', params: { date: d.date } }) }} style={st.dayHead}>
              <Text style={st.dayName}>{d.date === week.today ? 'Today' : longDate(d.date)}</Text>
              <Text style={st.sub}>{d.appointments.length ? `${d.appointments.length} booked` : 'Free'}</Text>
            </Pressable>
            {d.appointments.map(a => {
              const s = STATUS[a.status] ?? STATUS.confirmed
              return (
                <Pressable key={a.id} onPress={() => { if (a.patientId) { tap(); router.push(`/patient/${a.patientId}`) } }} style={st.appt}>
                  <Text style={st.time}>{slot(a.time) || '—'}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={st.name} numberOfLines={1}>{a.patientName}</Text>
                    {a.treatment || a.notes ? <Text style={st.sub} numberOfLines={1}>{a.treatment || a.notes}</Text> : null}
                  </View>
                  <Text style={[st.pill, { backgroundColor: s.bg, color: s.fg }]}>{s.label}</Text>
                </Pressable>
              )
            })}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  range: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  sub: { fontSize: 12.5, color: C.mute },
  day: { backgroundColor: '#fff', borderRadius: R.card, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, overflow: 'hidden' },
  dayHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12 },
  dayName: { fontSize: 15, fontWeight: '800', color: C.ink },
  appt: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  time: { width: 64, fontSize: 13.5, fontWeight: '800', color: C.tealDark },
  name: { fontSize: 15, fontWeight: '700', color: C.ink },
  pill: { fontSize: 11, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
})
