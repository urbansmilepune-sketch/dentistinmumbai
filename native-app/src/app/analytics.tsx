// How your profile is doing: views, WhatsApp / call / booking taps, the last
// 7 days by day, and appointments and reviews.
import { useCallback, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from 'expo-router'
import { Button, Card, Skeleton } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api } from '../lib/api'
import { C, R } from '../lib/theme'

type Day = { date: string; profile_view: number; whatsapp_click: number; call_click: number; booking_click: number }
interface Data { totals: Record<'views' | 'whatsapp' | 'calls' | 'bookings' | 'appointments' | 'pending' | 'completed' | 'reviews', number>; days: Day[] }

export default function Analytics() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try { setData(await api('/api/app/analytics')); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const max = Math.max(1, ...(data?.days.map(d => d.profile_view) ?? [1]))
  const week = data?.days.reduce((s, d) => ({ v: s.v + d.profile_view, t: s.t + d.whatsapp_click + d.call_click + d.booking_click }), { v: 0, t: 0 })
  const n = (x: number) => x.toLocaleString('en-IN')

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Profile Analytics" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}>
        {error && !data ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
          : !data ? [0, 1, 2].map(i => <Skeleton key={i} style={{ height: 120, borderRadius: R.card }} />) : (
          <>
            <View style={st.total}>
              <View style={{ flex: 1 }}><Text style={st.tLabel}>Views this week</Text><Text style={st.tN}>{n(week!.v)}</Text></View>
              <View style={{ flex: 1 }}><Text style={st.tLabel}>Patient taps this week</Text><Text style={st.tN}>{n(week!.t)}</Text></View>
            </View>
            <Card style={{ gap: 10 }}>
              <Text style={st.h}>Profile views, last 7 days</Text>
              <View style={st.chart}>
                {data.days.map(d => (
                  <View key={d.date} style={st.col}>
                    <Text style={st.barN}>{d.profile_view || ''}</Text>
                    <View style={[st.bar, { height: Math.max(4, (d.profile_view / max) * 110) }]} />
                    <Text style={st.barL}>{new Date(`${d.date}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'narrow', timeZone: 'UTC' })}</Text>
                  </View>
                ))}
              </View>
            </Card>
            <View style={st.grid}>
              {([['All-time views', data.totals.views], ['WhatsApp taps', data.totals.whatsapp], ['Call taps', data.totals.calls], ['Booking taps', data.totals.bookings],
                ['Appointments', data.totals.appointments], ['Completed', data.totals.completed], ['Waiting to accept', data.totals.pending], ['Live reviews', data.totals.reviews]] as Array<[string, number]>).map(([l, v]) => (
                <View key={l} style={st.stat}><Text style={st.statN}>{n(v)}</Text><Text style={st.sub}>{l}</Text></View>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  total: { flexDirection: 'row', backgroundColor: C.navy, borderRadius: R.card, padding: 16 },
  tLabel: { color: '#B9DDF6', fontSize: 12.5, fontWeight: '700' },
  tN: { color: '#fff', fontSize: 26, fontWeight: '800', marginTop: 2 },
  h: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  sub: { fontSize: 12.5, color: C.mute, marginTop: 2 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 150, gap: 6 },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '70%', backgroundColor: C.teal, borderRadius: 6 },
  barN: { fontSize: 11, fontWeight: '700', color: C.body, marginBottom: 2 },
  barL: { fontSize: 11.5, color: C.mute, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { width: '48.8%', backgroundColor: '#fff', borderRadius: R.card, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  statN: { fontSize: 22, fontWeight: '800', color: C.ink },
})
