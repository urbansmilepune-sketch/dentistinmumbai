// Pending treatment plans: patients who said "later", and treatment with
// sittings still left. Remind on WhatsApp, open the file, or book a sitting.
// Plans are made on the dashboard's visit screen.
import { useCallback, useState } from 'react'
import { FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api } from '../lib/api'
import { shortDate, whatsappUrl } from '../lib/clinic'
import { C, R } from '../lib/theme'

interface Plan { id: string; title: string; later: boolean; created: string; updated: string; remaining: number; stepsLeft: number; patientId: string | null; patientName: string; phone: string | null }
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`

export default function Plans() {
  const [data, setData] = useState<{ plans: Plan[]; clinic: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [tab, setTab] = useState<'later' | 'ongoing'>('later')

  const load = useCallback(async () => {
    try { setData(await api('/api/app/plans')); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const later = data?.plans.filter(p => p.later) ?? []
  const ongoing = data?.plans.filter(p => !p.later) ?? []
  const list = tab === 'later' ? later : ongoing
  const sum = (l: Plan[]) => l.reduce((s, p) => s + p.remaining, 0)

  function remind(p: Plan) {
    if (!p.phone) return
    const first = p.patientName.split(/\s+/)[0]
    const clinic = data?.clinic || 'the clinic'
    const msg = p.later
      ? `Hi ${first}, this is ${clinic}. Your treatment plan (${p.title}) is saved with us. Reply here and we will book a time that suits you.`
      : `Hi ${first}, this is ${clinic}. Your next sitting for ${p.title} is due. Reply here and we will book a time that suits you.`
    Linking.openURL(`${whatsappUrl(p.phone)}?text=${encodeURIComponent(msg)}`)
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Pending plans" />
      <FlatList
        data={data ? list : []}
        keyExtractor={p => p.id}
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListHeaderComponent={data ? (
          <View style={{ gap: 10, marginBottom: 2 }}>
            <View style={st.total}>
              <Text style={st.totalLabel}>Treatment waiting for patients</Text>
              <Text style={st.totalN}>{inr(sum(data.plans))}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Chip label={`Said later · ${later.length}`} on={tab === 'later'} onPress={() => setTab('later')} />
              <Chip label={`Not finished · ${ongoing.length}`} on={tab === 'ongoing'} onPress={() => setTab('ongoing')} />
            </View>
          </View>
        ) : null}
        ListEmptyComponent={
          error ? (
            <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try again" kind="ghost" onPress={load} /></Card>
          ) : !data ? (
            <View style={{ gap: 8 }}>{[0, 1, 2, 3].map(i => <Skeleton key={i} style={{ height: 80, borderRadius: R.card }} />)}</View>
          ) : (
            <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 26 }}>
              <Ionicons name="clipboard-outline" size={32} color={C.faint} />
              <Text style={{ color: C.body, fontSize: 15, textAlign: 'center' }}>{tab === 'later' ? 'No plans waiting. When a patient says "later" to a plan, it shows here.' : 'No unfinished treatment.'}</Text>
            </Card>
          )
        }
        renderItem={({ item: p }) => (
          <View style={st.card}>
            <Pressable onPress={() => { if (p.patientId) { tap(); router.push(`/patient/${p.patientId}`) } }} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={st.name} numberOfLines={1}>{p.patientName}</Text>
                <Text style={st.sub} numberOfLines={1}>{p.title}</Text>
                <Text style={st.sub}>{p.later ? `Said later on ${shortDate(p.created)}` : `${p.stepsLeft} step${p.stepsLeft === 1 ? '' : 's'} left · updated ${shortDate(p.updated)}`}</Text>
              </View>
              <Text style={st.amount}>{inr(p.remaining)}</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {p.phone ? <Button label="Remind" kind="light" style={{ flex: 1 }} icon={<Ionicons name="logo-whatsapp" size={17} color={C.whatsapp} />} onPress={() => remind(p)} /> : null}
              <Button label="Book sitting" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/walkin', params: { name: p.patientName, phone: p.phone || '' } })} />
            </View>
          </View>
        )}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  total: { backgroundColor: C.navy, borderRadius: R.card, padding: 16 },
  totalLabel: { color: '#99F6E4', fontSize: 13, fontWeight: '700' },
  totalN: { color: '#fff', fontSize: 28, fontWeight: '800', marginTop: 2 },
  card: { backgroundColor: '#fff', borderRadius: R.card, padding: 12, gap: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  name: { fontSize: 16, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mute, marginTop: 1 },
  amount: { fontSize: 17, fontWeight: '800', color: C.ink },
})
