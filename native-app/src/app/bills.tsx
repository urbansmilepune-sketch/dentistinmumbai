// Bills: unpaid first with the total owed, Mark paid (cash / UPI / card /
// bank). New Bill, and tap a bill to see it, edit it or send its PDF
// (Phase 2 front desk, Dec 2026).
import { useCallback, useState } from 'react'
import { Alert, FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { shortDate, whatsappUrl } from '../lib/clinic'
import { clearHomeMemory, useHome } from '../lib/useHome'
import { C, R } from '../lib/theme'

interface Bill { id: string; no: string; date: string; total: number; status: string; method: string | null; patientId: string | null; patientName: string; phone: string | null }
const METHODS: Array<[string, string]> = [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['bank', 'Bank']]
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`

/** embedded: shown inside the Clinic tab's Bills view (no top bar). */
export default function Bills({ embedded = false }: { embedded?: boolean }) {
  const home = useHome()
  const [show, setShow] = useState<'unpaid' | 'all'>('unpaid')
  const [data, setData] = useState<{ bills: Bill[]; unpaidTotal: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async (which: 'unpaid' | 'all') => {
    try {
      setData(await api(`/api/app/bills?show=${which}`))
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setRefreshing(false)
    }
  }, [])
  useFocusEffect(useCallback(() => { load(show) }, [show, load]))

  async function mark(b: Bill, status: 'paid' | 'pending', method?: string) {
    setBusy(b.id)
    try {
      await send(`/api/app/bills/${b.id}`, { status, method })
      setOpen(null)
      clearHomeMemory()
      home.reload()
      await load(show)
      tap()
    } catch (e) {
      Alert.alert('Could not update the bill', (e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  function remind(b: Bill) {
    if (!b.phone) return
    const msg = `Hello ${b.patientName}, a gentle reminder that ${inr(b.total)} is pending for your treatment${b.no ? ` (bill ${b.no})` : ''}. You can pay at your next visit or by UPI. Thank you.`
    Linking.openURL(`${whatsappUrl(b.phone)}?text=${encodeURIComponent(msg)}`)
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={embedded ? [] : ['top']}>
      {!embedded && <TopBar title="Bills" />}
      <FlatList
        data={data?.bills ?? []}
        keyExtractor={b => b.id}
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: embedded ? 96 : 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(show) }} colors={[C.tealDark]} />}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 2 }}>
            {data ? (
              <View style={st.total}>
                <Text style={st.totalLabel}>Still to collect</Text>
                <Text style={st.totalN}>{inr(data.unpaidTotal)}</Text>
              </View>
            ) : null}
            <Button label="New Bill" icon={<Ionicons name="add" size={18} color="#fff" />} onPress={() => router.push('/bill')} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Chip label="Unpaid" on={show === 'unpaid'} onPress={() => { setData(null); setShow('unpaid') }} />
              <Chip label="All Bills" on={show === 'all'} onPress={() => { setData(null); setShow('all') }} />
            </View>
          </View>
        }
        ListEmptyComponent={
          error ? (
            <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={() => load(show)} /></Card>
          ) : !data ? (
            <View style={{ gap: 8 }}>{[0, 1, 2, 3].map(i => <Skeleton key={i} style={{ height: 76, borderRadius: R.card }} />)}</View>
          ) : (
            <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 26 }}>
              <Ionicons name="checkmark-done-circle-outline" size={34} color={C.tealDark} />
              <Text style={{ color: C.body, fontSize: 15, textAlign: 'center' }}>{show === 'unpaid' ? 'All bills are paid.' : 'No bills yet. Tap New Bill, or bill at the end of a visit.'}</Text>
            </Card>
          )
        }
        renderItem={({ item: b }) => {
          const paid = b.status === 'paid'
          return (
            <View style={st.card}>
              <Pressable onPress={() => { tap(); router.push({ pathname: '/bill', params: { id: b.id } }) }} style={st.top}>
                <View style={{ flex: 1 }}>
                  <Text style={st.name} numberOfLines={1}>{b.patientName}</Text>
                  <Text style={st.sub}>{[b.no, shortDate(b.date), paid && b.method ? b.method.toUpperCase() : null].filter(Boolean).join(' · ')}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={st.amount}>{inr(b.total)}</Text>
                  <Text style={[st.pill, paid ? { backgroundColor: '#DCFCE7', color: '#166534' } : { backgroundColor: C.amberSoft, color: C.amberInk }]}>
                    {paid ? 'Paid' : b.status === 'overdue' ? 'Overdue' : 'Unpaid'}
                  </Text>
                </View>
              </Pressable>
              {paid ? (
                <Pressable onPress={() => Alert.alert('Mark as unpaid?', `${inr(b.total)} from ${b.patientName} goes back to unpaid.`, [
                  { text: 'Keep Paid', style: 'cancel' }, { text: 'Mark Unpaid', onPress: () => mark(b, 'pending') },
                ])} hitSlop={6}>
                  <Text style={st.undo}>Mark Unpaid</Text>
                </Pressable>
              ) : open === b.id ? (
                <View style={{ gap: 8 }}>
                  <Text style={st.ask}>Paid by</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {METHODS.map(([k, label]) => (
                      <Button key={k} label={label} kind="light" style={{ flex: 1, paddingHorizontal: 4 }} disabled={busy === b.id} onPress={() => mark(b, 'paid', k)} />
                    ))}
                  </View>
                  <Pressable onPress={() => setOpen(null)} hitSlop={6}><Text style={st.undo}>Not now</Text></Pressable>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {b.phone ? <Button label="Remind" kind="light" style={{ flex: 1 }} icon={<Ionicons name="logo-whatsapp" size={17} color={C.whatsapp} />} onPress={() => remind(b)} /> : null}
                  <Button label="Mark Paid" style={{ flex: 1 }} busy={busy === b.id} onPress={() => setOpen(b.id)} />
                </View>
              )}
            </View>
          )
        }}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  total: { backgroundColor: C.navy, borderRadius: R.card, padding: 16 },
  totalLabel: { color: '#B9DDF6', fontSize: 13, fontWeight: '700' },
  totalN: { color: '#fff', fontSize: 28, fontWeight: '800', marginTop: 2, letterSpacing: -0.5 },
  card: { backgroundColor: '#fff', borderRadius: R.card, padding: 12, gap: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 16, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mute, marginTop: 1 },
  amount: { fontSize: 17, fontWeight: '800', color: C.ink },
  pill: { marginTop: 4, fontSize: 11.5, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  ask: { fontSize: 13, fontWeight: '700', color: C.mute },
  undo: { fontSize: 13.5, fontWeight: '700', color: C.mute, textAlign: 'center', paddingVertical: 4 },
})
