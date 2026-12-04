// Enquiries (Phase 2 front desk, Dec 2026): patients who asked a question
// from the clinic's profile, newest first, like the dashboard's Enquiries
// page. Call, WhatsApp or Book them, then mark contacted or close.
import { useCallback, useState } from 'react'
import { Alert, FlatList, Linking, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { shortDate, whatsappUrl } from '../lib/clinic'
import { C, R } from '../lib/theme'

interface Enquiry { id: string; name: string; phone: string | null; email: string | null; treatment: string | null; message: string | null; status: string; at: string }
type Filter = 'open' | 'new' | 'contacted' | 'closed' | 'all'
const FILTERS: Array<[Filter, string]> = [['open', 'To Do'], ['new', 'New'], ['contacted', 'Contacted'], ['closed', 'Closed'], ['all', 'All']]

export default function Enquiries() {
  const [data, setData] = useState<{ enquiries: Enquiry[]; newCount: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [filter, setFilter] = useState<Filter>('open')
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try { setData(await api('/api/app/enquiries')); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  async function mark(e: Enquiry, status: string) {
    setBusy(e.id)
    try {
      await send(`/api/app/enquiries/${e.id}`, { status })
      tap()
      setData(d => d && { ...d, enquiries: d.enquiries.map(x => x.id === e.id ? { ...x, status } : x), newCount: d.enquiries.filter(x => x.id !== e.id && x.status === 'new').length })
    } catch (err) {
      Alert.alert('Could not update', (err as Error).message)
    } finally {
      setBusy(null)
    }
  }

  function whatsapp(e: Enquiry) {
    if (!e.phone) return
    const msg = `Hi ${e.name}, thank you for your enquiry${e.treatment ? ` about ${e.treatment}` : ''}. How can we help you?`
    Linking.openURL(`${whatsappUrl(e.phone)}?text=${encodeURIComponent(msg)}`)
    if (e.status === 'new') mark(e, 'contacted')
  }

  function call(e: Enquiry) {
    if (!e.phone) return
    Linking.openURL(`tel:${e.phone}`)
    if (e.status === 'new') mark(e, 'contacted')
  }

  const list = (data?.enquiries ?? []).filter(e =>
    filter === 'all' ? true : filter === 'open' ? e.status !== 'closed' : e.status === filter)

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Enquiries" />
      <FlatList
        data={list}
        keyExtractor={e => e.id}
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 2 }}>
            <Text style={st.lead}>Patients who asked a question on your clinic profile.{data?.newCount ? ` ${data.newCount} new.` : ''}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {FILTERS.map(([k, label]) => <Chip key={k} label={label} on={filter === k} onPress={() => setFilter(k)} />)}
            </View>
          </View>
        }
        ListEmptyComponent={
          error ? (
            <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
          ) : !data ? (
            <View style={{ gap: 8 }}>{[0, 1, 2].map(i => <Skeleton key={i} style={{ height: 120, borderRadius: R.card }} />)}</View>
          ) : (
            <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 26 }}>
              <Ionicons name="chatbubbles-outline" size={34} color={C.tealDark} />
              <Text style={{ color: C.body, fontSize: 15, textAlign: 'center' }}>{filter === 'open' ? 'Nothing to follow up. Share your profile to get more enquiries.' : 'No enquiries here.'}</Text>
            </Card>
          )
        }
        renderItem={({ item: e }) => (
          <View style={[st.card, e.status === 'new' && { borderColor: '#FDE68A', borderWidth: 1 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={st.name} numberOfLines={1}>{e.name}</Text>
              {e.status === 'new' ? <Text style={[st.pill, { backgroundColor: C.amberSoft, color: C.amberInk }]}>New</Text>
                : e.status === 'contacted' ? <Text style={[st.pill, { backgroundColor: '#E0F2FE', color: '#075985' }]}>Contacted</Text>
                  : <Text style={[st.pill, { backgroundColor: '#F1F5F9', color: '#475569' }]}>Closed</Text>}
              <View style={{ flex: 1 }} />
              <Text style={st.sub}>{shortDate(e.at.slice(0, 10))}</Text>
            </View>
            <Text style={st.sub}>{[e.phone, e.treatment].filter(Boolean).join(' · ')}</Text>
            {e.message ? <Text style={st.msg}>“{e.message}”</Text> : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {e.phone ? <Button label="Call" kind="light" style={{ flex: 1, paddingHorizontal: 6 }} icon={<Ionicons name="call" size={16} color={C.ink} />} onPress={() => call(e)} /> : null}
              {e.phone ? <Button label="WhatsApp" kind="light" style={{ flex: 1.3, paddingHorizontal: 6 }} icon={<Ionicons name="logo-whatsapp" size={17} color={C.whatsapp} />} onPress={() => whatsapp(e)} /> : null}
              <Button label="Book" style={{ flex: 1, paddingHorizontal: 6 }} icon={<Ionicons name="add" size={18} color="#fff" />}
                onPress={() => router.push({ pathname: '/walkin', params: { name: e.name, phone: e.phone || '', notes: [e.treatment, e.message].filter(Boolean).join(': ').slice(0, 300) } })} />
            </View>
            {e.status !== 'closed' ? (
              <Text style={st.link} onPress={() => mark(e, e.status === 'new' ? 'contacted' : 'closed')} suppressHighlighting>
                {busy === e.id ? 'Saving…' : e.status === 'new' ? 'Mark Contacted' : 'Close Enquiry'}
              </Text>
            ) : (
              <Text style={st.link} onPress={() => mark(e, 'contacted')} suppressHighlighting>{busy === e.id ? 'Saving…' : 'Reopen'}</Text>
            )}
          </View>
        )}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  lead: { fontSize: 14, color: C.mute, lineHeight: 19 },
  card: { backgroundColor: '#fff', borderRadius: R.card, padding: 12, gap: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  name: { fontSize: 16, fontWeight: '700', color: C.ink, flexShrink: 1 },
  sub: { fontSize: 13, color: C.mute },
  msg: { fontSize: 14, color: C.body, fontStyle: 'italic', lineHeight: 19 },
  pill: { fontSize: 11, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  link: { fontSize: 13.5, fontWeight: '700', color: C.mute, textAlign: 'center', paddingVertical: 4 },
})
