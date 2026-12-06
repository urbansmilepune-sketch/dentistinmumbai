// Patient reviews: rating, live and being-checked reviews, reply to a live
// review, and send a patient a one-tap review link on WhatsApp.
// Clinic team (6 Dec 2026): reception and associates see this too; reception
// can't reply (the server says so with canReply).
import { useCallback, useState } from 'react'
import { Alert, FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { shortDate } from '../lib/clinic'
import { C, R } from '../lib/theme'

interface Review { id: string; name: string; rating: number; text: string | null; treatment: string | null; live: boolean; date: string; tags: string[]; verified: boolean; reply: string | null }
interface Data { canReply?: boolean; avg: number; live: number; waiting: number; profileUrl: string | null; reviews: Review[] }

function Stars({ n }: { n: number }) {
  return <View style={{ flexDirection: 'row' }}>{[1, 2, 3, 4, 5].map(i => <Ionicons key={i} name="star" size={14} color={i <= n ? '#F59E0B' : C.line} />)}</View>
}

export default function Reviews() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [ask, setAsk] = useState({ name: '', phone: '' })
  const [asking, setAsking] = useState(false)
  const [replyTo, setReplyTo] = useState<string | null>(null)
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { setData(await api('/api/app/reviews')); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  async function askReview() {
    if (ask.name.trim().length < 2) return Alert.alert('Type the patient’s name')
    setAsking(true)
    try {
      const r = await send<{ waUrl?: string }>('/api/dentist/review-requests', { patient_name: ask.name.trim(), patient_phone: ask.phone.trim() })
      if (r.waUrl) { Linking.openURL(r.waUrl); setAsk({ name: '', phone: '' }) }
      else Alert.alert('Could not make the link', 'Please try again.')
    } catch (e) { Alert.alert('Could not make the link', (e as Error).message) }
    finally { setAsking(false) }
  }

  async function saveReply(r: Review) {
    setBusy(true)
    try { await send(`/api/dentist/reviews/${r.id}`, { reply: reply.trim() }, 'PATCH'); tap(); setReplyTo(null); await load() }
    catch (e) { Alert.alert('Could not save the reply', (e as Error).message) }
    finally { setBusy(false) }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Reviews" />
      <FlatList
        data={data?.reviews ?? []}
        keyExtractor={r => r.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListHeaderComponent={data ? (
          <View style={{ gap: 10, marginBottom: 2 }}>
            <View style={st.total}>
              {[[data.avg ? data.avg.toFixed(1) : '–', 'Your Rating'], [String(data.live), 'Live'], [String(data.waiting), 'Being Checked']].map(([v, l]) => (
                <View key={l} style={{ flex: 1, alignItems: 'center' }}><Text style={st.tN}>{v}</Text><Text style={st.tLabel}>{l}</Text></View>
              ))}
            </View>
            <Card style={{ gap: 8 }}>
              <Text style={st.h}>Ask a Patient for a Review</Text>
              <Text style={st.sub}>They get a WhatsApp link and just tap the stars.</Text>
              <TextInput value={ask.name} onChangeText={v => setAsk(a => ({ ...a, name: v }))} placeholder="Patient name" placeholderTextColor={C.faint} style={st.input} maxLength={80} />
              <TextInput value={ask.phone} onChangeText={v => setAsk(a => ({ ...a, phone: v }))} placeholder="Mobile number" placeholderTextColor={C.faint} keyboardType="phone-pad" style={st.input} maxLength={15} />
              <Button label="Send on WhatsApp" busy={asking} icon={<Ionicons name="logo-whatsapp" size={18} color="#fff" />} onPress={askReview} />
            </Card>
          </View>
        ) : null}
        ListEmptyComponent={
          error ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
            : !data ? <View style={{ gap: 8 }}>{[0, 1, 2].map(i => <Skeleton key={i} style={{ height: 90, borderRadius: R.card }} />)}</View>
            : <Card style={{ alignItems: 'center', paddingVertical: 22 }}><Text style={{ color: C.body, fontSize: 15, textAlign: 'center' }}>No reviews yet. Patients get a review link after a visit is marked done.</Text></Card>
        }
        renderItem={({ item: r }) => (
          <View style={st.card}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={st.name}>{r.name}</Text>
                <Text style={st.sub}>{[r.treatment, shortDate(r.date)].filter(Boolean).join(' · ')}</Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <Stars n={r.rating} />
                {!r.live ? <Text style={st.pill}>Being checked</Text> : null}
              </View>
            </View>
            {r.verified ? <Text style={st.verified}>Verified Visit</Text> : null}
            {r.text ? <Text style={st.text}>{r.text}</Text> : null}
            {r.tags.length ? <Text style={st.sub}>{r.tags.join(' · ')}</Text> : null}
            {r.live && data?.canReply !== false ? (replyTo === r.id ? (
              <View style={{ gap: 8 }}>
                <TextInput value={reply} onChangeText={setReply} placeholder="Your reply (shows on your profile)" placeholderTextColor={C.faint} style={[st.input, { minHeight: 70, textAlignVertical: 'top', paddingTop: 10 }]} multiline maxLength={600} autoFocus />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button label="Cancel" kind="ghost" style={{ flex: 1 }} onPress={() => setReplyTo(null)} />
                  <Button label="Save Reply" style={{ flex: 1 }} busy={busy} onPress={() => saveReply(r)} />
                </View>
              </View>
            ) : r.reply ? (
              <Pressable onPress={() => { tap(); setReply(r.reply || ''); setReplyTo(r.id) }} style={st.replyBox}>
                <Text style={st.replyLabel}>Your Reply · Tap to Edit</Text>
                <Text style={st.text}>{r.reply}</Text>
              </Pressable>
            ) : (
              <Pressable onPress={() => { tap(); setReply(''); setReplyTo(r.id) }} hitSlop={6}><Text style={st.link}>Reply</Text></Pressable>
            )) : null}
          </View>
        )}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  total: { flexDirection: 'row', backgroundColor: C.navy, borderRadius: R.card, padding: 14 },
  tN: { color: '#fff', fontSize: 22, fontWeight: '800' },
  tLabel: { color: '#B9DDF6', fontSize: 12, fontWeight: '700' },
  h: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink },
  card: { backgroundColor: '#fff', borderRadius: R.card, padding: 12, gap: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  name: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mute },
  text: { fontSize: 14.5, color: C.body, lineHeight: 21 },
  verified: { fontSize: 12.5, fontWeight: '700', color: C.tealDark },
  pill: { fontSize: 11, fontWeight: '800', color: C.amberInk, backgroundColor: C.amberSoft, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  replyBox: { backgroundColor: C.bg, borderRadius: 12, padding: 10, gap: 2 },
  replyLabel: { fontSize: 12, fontWeight: '700', color: C.mute },
  link: { fontSize: 14.5, fontWeight: '700', color: C.tealDark },
})
