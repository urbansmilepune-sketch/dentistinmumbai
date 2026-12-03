// Recalls and follow-ups: who is due, soonest first. Send the WhatsApp now,
// mark done, move the date, or cancel. Same actions as the dashboard.
import { useCallback, useState } from 'react'
import { Alert, FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { showActions } from '../components/ActionSheet'
import { api, send } from '../lib/api'
import { addDays, longDate, whatsappUrl } from '../lib/clinic'
import { C, R } from '../lib/theme'

interface Recall { id: string; type: string; due: string; status: string; sentAt: string | null; notes: string | null; channel: string | null; patientId: string | null; patientName: string; phone: string | null }
const TYPE: Record<string, string> = { follow_up: 'Follow-up', recall: 'Check-up', cleaning: 'Cleaning', checkup: 'Check-up' }

export default function Recalls() {
  const [data, setData] = useState<{ today: string; recalls: Recall[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [tab, setTab] = useState<'due' | 'all'>('due')

  const load = useCallback(async () => {
    try { setData(await api('/api/app/recalls')); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const today = data?.today ?? ''
  const due = data?.recalls.filter(r => r.status === 'pending' && r.due <= addDays(today, 7)) ?? []
  const list = tab === 'due' ? due : data?.recalls ?? []

  async function act(r: Recall, body: Record<string, string>, label: string) {
    setBusy(r.id)
    try { await send(`/api/app/recalls/${r.id}`, body); tap(); await load() }
    catch (e) { Alert.alert(`Could not ${label}`, (e as Error).message) }
    finally { setBusy(null) }
  }

  async function sendNow(r: Recall) {
    setBusy(r.id)
    try { await send(`/api/dentist/recalls/${r.id}/send`); tap(); await load() }
    catch (e) { Alert.alert('Could not send the reminder', (e as Error).message) }
    finally { setBusy(null) }
  }

  function more(r: Recall) {
    tap()
    showActions({
      title: r.patientName,
      message: `${TYPE[r.type] || 'Reminder'} due ${longDate(r.due)}`,
      options: [
        { text: 'Move to Next Week', onPress: () => act(r, { action: 'date', date: addDays(today, 7) }, 'move it') },
        { text: 'Move to Next Month', onPress: () => act(r, { action: 'date', date: addDays(today, 30) }, 'move it') },
        ...(r.patientId ? [{ text: 'Patient File', onPress: () => router.push(`/patient/${r.patientId}`) }] : []),
        ...(r.phone ? [{ text: 'Call', onPress: () => Linking.openURL(`tel:${r.phone}`) }, { text: 'Open WhatsApp Chat', onPress: () => Linking.openURL(whatsappUrl(r.phone!)) }] : []),
        { text: 'Cancel Reminder', destructive: true, onPress: () => act(r, { action: 'cancel' }, 'cancel it') },
      ],
    })
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Recalls" />
      <FlatList
        data={data ? list : []}
        keyExtractor={r => r.id}
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListHeaderComponent={data ? (
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 2 }}>
            <Chip label={`Due this week · ${due.length}`} on={tab === 'due'} onPress={() => setTab('due')} />
            <Chip label={`All open · ${data.recalls.length}`} on={tab === 'all'} onPress={() => setTab('all')} />
          </View>
        ) : null}
        ListEmptyComponent={
          error ? (
            <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
          ) : !data ? (
            <View style={{ gap: 8 }}>{[0, 1, 2, 3].map(i => <Skeleton key={i} style={{ height: 80, borderRadius: R.card }} />)}</View>
          ) : (
            <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 26 }}>
              <Ionicons name="notifications-off-outline" size={32} color={C.faint} />
              <Text style={{ color: C.body, fontSize: 15, textAlign: 'center' }}>{tab === 'due' ? 'Nobody is due this week.' : 'No open reminders. Set one at the end of a visit.'}</Text>
            </Card>
          )
        }
        renderItem={({ item: r }) => {
          const late = r.status === 'pending' && r.due < today
          return (
            <View style={st.card}>
              <Pressable onPress={() => more(r)} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Text style={st.name} numberOfLines={1}>{r.patientName}</Text>
                  <Text style={st.sub} numberOfLines={2}>{[TYPE[r.type] || 'Reminder', r.notes].filter(Boolean).join(' · ')}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[st.due, late && { color: C.red }]}>{r.due === today ? 'Today' : longDate(r.due)}</Text>
                  <Text style={[st.pill, r.status === 'sent' ? { backgroundColor: '#DCFCE7', color: '#166534' } : late ? { backgroundColor: C.redSoft, color: '#991B1B' } : { backgroundColor: C.amberSoft, color: C.amberInk }]}>
                    {r.status === 'sent' ? 'Sent' : late ? 'Overdue' : 'Due'}
                  </Text>
                </View>
              </Pressable>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {r.phone ? <Button label={r.status === 'sent' ? 'Send Again' : 'Send Now'} kind="light" style={{ flex: 1 }} busy={busy === r.id}
                  icon={<Ionicons name="logo-whatsapp" size={17} color={C.whatsapp} />} onPress={() => sendNow(r)} /> : null}
                <Button label="Mark Done" style={{ flex: 1 }} disabled={busy === r.id} onPress={() => act(r, { action: 'done' }, 'mark it done')} />
              </View>
            </View>
          )
        }}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: R.card, padding: 12, gap: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  name: { fontSize: 16, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mute, marginTop: 1 },
  due: { fontSize: 14, fontWeight: '800', color: C.ink },
  pill: { marginTop: 4, fontSize: 11.5, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
})
