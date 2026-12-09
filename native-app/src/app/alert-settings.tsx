// Alert settings: which phone alerts and WhatsApp messages the dentist gets.
// Clinic switches (new booking, booking changes, new review) apply to this
// app; the rest are the same switches as Alerts on the website.
import { useCallback, useState } from 'react'
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Button, Card, Row, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { C, R } from '../lib/theme'

type Prefs = Record<string, boolean>
const GROUPS: Array<{ title: string; rows: Array<[string, string, string]> }> = [
  { title: 'Clinic Alerts on This Phone', rows: [
    ['app_booking', 'New Bookings', 'When a patient books or asks for a time'],
    ['app_change', 'Booking Changes', 'When a patient moves or cancels'],
    ['app_review', 'New Reviews', 'When a patient leaves a review'],
  ] },
  { title: 'Dentists on dentistIN', rows: [
    ['push_replies', 'Replies and Comments', 'Right away, at most 1 per case per hour'],
    ['push_summary', 'Likes and New Followers', 'One summary at 7 PM'],
    ['push_messages', 'Private Messages', 'Right away. You can also mute one chat'],
    ['push_tags', 'Tags and Mentions', 'Right away when a colleague tags or @mentions you'],
  ] },
  { title: 'WhatsApp', rows: [
    ['whatsapp_summary', 'Activity Summary', 'At most twice a week, only if you missed something'],
    ['whatsapp_digest', 'Monday Cases Digest', 'New cases from dentists you follow'],
    ['whatsapp_week', 'Monday "Your Week" Recap', 'Only after a good week'],
    ['whatsapp_messages', 'Unread Messages', 'At most once a day, after 2 hours unread'],
  ] },
  { title: 'Privacy', rows: [
    ['show_my_views', 'Show my name when I view a case', 'Off: the author only sees that a dentist viewed privately'],
  ] },
]

export default function AlertSettings() {
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try { setPrefs((await api<{ prefs: Prefs }>('/api/app/alert-prefs')).prefs); setError(null) }
    catch (e) { setError((e as Error).message) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  async function flip(key: string, on: boolean) {
    tap()
    setPrefs(p => p && { ...p, [key]: on })
    try { await send('/api/network-alerts/prefs', { key, on }) }
    catch (e) { setPrefs(p => p && { ...p, [key]: !on }); Alert.alert('Could not save', (e as Error).message) }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Alert Settings" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 28 }}>
        {error && !prefs ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
          : !prefs ? [0, 1, 2].map(i => <Skeleton key={i} style={{ height: 130, borderRadius: R.card }} />)
          : GROUPS.map(g => (
            <Card key={g.title} style={{ gap: 4 }}>
              <Text style={st.h}>{g.title}</Text>
              {g.rows.map(([k, label, hint]) => (
                <View key={k} style={st.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.label}>{label}</Text>
                    <Text style={st.hint}>{hint}</Text>
                  </View>
                  <Switch value={prefs[k] !== false} onValueChange={v => flip(k, v)} trackColor={{ true: C.teal, false: '#CBD5E1' }} thumbColor="#fff" />
                </View>
              ))}
            </Card>
          ))}
        {prefs && (
          <Card style={{ paddingVertical: 4 }}>
            <Row label="Tag Settings" value="Who can tag you" onPress={() => router.push('/tag-settings' as never)} last />
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  h: { fontSize: 13, fontWeight: '800', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  label: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  hint: { fontSize: 12.5, color: C.mute, lineHeight: 17, marginTop: 1 },
})
