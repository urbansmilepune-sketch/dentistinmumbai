// A patient's full history in one scroll (Phase 2 front desk, Dec 2026):
// appointments, visits, prescriptions, bills, plans, consent forms and
// X-rays / photos, newest first, like the dashboard's Treatment History.
import { useCallback, useMemo, useState } from 'react'
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api } from '../lib/api'
import { shortDate } from '../lib/clinic'
import { C, R } from '../lib/theme'

type Kind = 'appointment' | 'visit' | 'prescription' | 'bill' | 'plan' | 'consent' | 'image'
interface Ev { id: string; kind: Kind; at: string; title: string; detail: string | null; ref?: string; image?: string }

const KIND: Record<Kind, { icon: keyof typeof Ionicons.glyphMap; bg: string; fg: string; label: string }> = {
  appointment: { icon: 'calendar-outline', bg: '#E0F2FE', fg: '#075985', label: 'Appointments' },
  visit: { icon: 'medkit-outline', bg: '#D9EDFB', fg: C.tealDark, label: 'Visits' },
  prescription: { icon: 'document-text-outline', bg: '#EDE9FE', fg: '#5B21B6', label: 'Prescriptions' },
  bill: { icon: 'receipt-outline', bg: C.amberSoft, fg: C.amberInk, label: 'Bills' },
  plan: { icon: 'clipboard-outline', bg: '#DCFCE7', fg: '#166534', label: 'Plans' },
  consent: { icon: 'create-outline', bg: '#FCE7F3', fg: '#9D174D', label: 'Consent' },
  image: { icon: 'images-outline', bg: '#F1F5F9', fg: '#334155', label: 'X-Rays & Photos' },
}

export default function PatientHistory() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [data, setData] = useState<{ name: string; events: Ev[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [only, setOnly] = useState<Kind | null>(null)

  const load = useCallback(async () => {
    try { setData(await api(`/api/app/patients/${id}/timeline`)); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [id])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const kinds = useMemo(() => (Object.keys(KIND) as Kind[]).filter(k => data?.events.some(e => e.kind === k)), [data])
  const list = (data?.events ?? []).filter(e => !only || e.kind === only)

  function open(e: Ev) {
    if (e.kind === 'bill' && e.ref) { tap(); router.push({ pathname: '/bill', params: { id: e.ref } }) }
    else if (e.kind === 'image') { tap(); router.push({ pathname: '/patient-images', params: { id, name: data?.name || '' } }) }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title={data?.name ? `${data.name}: History` : 'History'} />
      <FlatList
        data={list}
        keyExtractor={e => e.id}
        contentContainerStyle={{ padding: 12, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListHeaderComponent={kinds.length > 1 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            <Chip label="All" on={!only} onPress={() => setOnly(null)} />
            {kinds.map(k => <Chip key={k} label={KIND[k].label} on={only === k} onPress={() => setOnly(only === k ? null : k)} />)}
          </View>
        ) : null}
        ListEmptyComponent={
          error ? (
            <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
          ) : !data ? (
            <View style={{ gap: 8 }}>{[0, 1, 2, 3].map(i => <Skeleton key={i} style={{ height: 70, borderRadius: R.card }} />)}</View>
          ) : (
            <Card style={{ alignItems: 'center', paddingVertical: 24 }}><Text style={{ color: C.body }}>Nothing recorded yet.</Text></Card>
          )
        }
        renderItem={({ item: e, index }) => {
          const k = KIND[e.kind]
          const prev = list[index - 1]
          const newDay = !prev || prev.at !== e.at
          return (
            <View>
              {newDay ? <Text style={st.day}>{e.at ? shortDate(e.at) : 'No date'}</Text> : null}
              <Pressable onPress={() => open(e)} style={st.row} disabled={e.kind !== 'bill' && e.kind !== 'image'}>
                <View style={[st.icon, { backgroundColor: k.bg }]}><Ionicons name={k.icon} size={18} color={k.fg} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={st.title}>{e.title}</Text>
                  {e.detail ? <Text style={st.detail}>{e.detail}</Text> : null}
                </View>
                {e.image ? <Image source={{ uri: e.image }} style={st.thumb} contentFit="cover" /> : null}
                {e.kind === 'bill' ? <Text style={st.chev}>›</Text> : null}
              </Pressable>
            </View>
          )
        }}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  day: { fontSize: 12.5, fontWeight: '800', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 10, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: R.card, padding: 12, marginBottom: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  icon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '700', color: C.ink },
  detail: { fontSize: 13.5, color: C.body, marginTop: 2, lineHeight: 18 },
  thumb: { width: 48, height: 48, borderRadius: 8, backgroundColor: C.bg },
  chev: { fontSize: 22, color: C.faint },
})
