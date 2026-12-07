// Find a visiting consultant (3 Dec 2026): verified consultants of one
// specialty in your city, sorted by who visits your area, the next visit and
// distance. Fees show on each card but never change the order.
import { useCallback, useState } from 'react'
import { Alert, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Avatar, Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar, BarIcon } from '../components/TopBar'
import { api, send } from '../lib/api'
import { C, R } from '../lib/theme'
import { feeLabel, type Fee } from '../lib/consultantFees'

interface Item {
  id: string; slug: string; name: string; photo: string | null; qualifications: string | null; km: number | null; gpCount: number
  visitsYourArea: boolean; next: { date: string; window: string; area: string } | null; visitDays: string[]; takesReferrals: boolean; fees: Fee[]
}
interface Data { enabled: boolean; specialty?: string; specialties: Array<{ slug: string; short: string; label: string }>; near?: string; items: Item[] }

export default function Consultants() {
  const [spec, setSpec] = useState('endodontics')
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (s: string) => {
    try { setData(await api<Data>(`/api/app/consultants?s=${encodeURIComponent(s)}`)); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load(spec) }, [load, spec]))

  const pick = (s: string) => { setSpec(s); setData(d => d && { ...d, items: [] }); load(s) }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Find a Consultant" right={<BarIcon name="list-outline" label="My Consultant Requests" onPress={() => router.push('/consultant-requests')} />} />
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: 12 }}>
          {(data?.specialties || []).map(s => <Chip key={s.slug} label={s.short} on={s.slug === spec} onPress={() => pick(s.slug)} />)}
        </ScrollView>
      </View>
      <FlatList
        data={data?.enabled ? data.items : []}
        keyExtractor={c => c.id}
        contentContainerStyle={{ padding: 12, paddingTop: 0, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(spec) }} colors={[C.tealDark]} />}
        ListHeaderComponent={data?.near ? <Text style={st.hint}>Near {data.near}. Nobody pays to appear higher, and fees never change the order.</Text> : null}
        ListEmptyComponent={
          error ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={() => load(spec)} /></Card>
            : !data ? <View style={{ gap: 8 }}>{[0, 1, 2].map(i => <Skeleton key={i} style={{ height: 96, borderRadius: R.card }} />)}</View>
            : !data.enabled ? <Card style={{ gap: 10 }}><Text style={{ color: C.body, fontSize: 15 }}>Find a consultant opens soon in Pune. Do you visit clinics yourself? Set up your consultant profile now.</Text><Button label="Consultant Profile" kind="ghost" onPress={() => router.push('/consultant-profile')} /></Card>
            : <InviteCard spec={spec} />
        }
        renderItem={({ item: c }) => (
          <Pressable onPress={() => { tap(); router.push({ pathname: '/consultant/[slug]', params: { slug: c.slug } }) }} style={st.card}>
            <Avatar name={c.name} photo={c.photo} size={46} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={st.name}>{c.name} <Text style={st.verified}>✓ Verified</Text></Text>
              <Text style={st.hint}>{[c.qualifications, c.km != null ? `${c.km.toFixed(1)} km` : null, c.gpCount ? `works with ${c.gpCount} GP${c.gpCount > 1 ? 's' : ''}` : null].filter(Boolean).join(' · ')}</Text>
              {c.next ? <Text style={st.next}>Next visit{c.visitsYourArea ? ' near you' : ''}: <Text style={{ color: C.tealDark }}>{c.next.date}</Text> · {c.next.window}</Text>
                : c.takesReferrals ? <Text style={st.next}>Takes patients at their clinic</Text> : null}
              {c.fees.length > 0 && <Text style={st.fees}>{c.fees.map(f => `${f.name} ${f.type === 'percent' ? feeLabel(f) : `from ${feeLabel(f)}`}`).join(' · ')}</Text>}
            </View>
          </Pressable>
        )}
      />
    </SafeAreaView>
  )
}

// Invite the consultant you usually call (7 Dec 2026, was website only):
// same /api/consultants/invite as the website's form, WhatsApp invite.
function InviteCard({ spec }: { spec: string }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  async function invite() {
    if (name.trim().length < 2 || phone.replace(/\D/g, '').length < 10) return Alert.alert('Type their name and WhatsApp number')
    setBusy(true)
    try {
      const j = await send<{ already?: boolean; name?: string; sent?: boolean }>('/api/consultants/invite', { name: name.trim(), phone, role: 'consultant', specialty: spec })
      setDone(j.already ? `${j.name || 'They'} is already on DentistIn.` : j.sent ? 'Invite sent on WhatsApp. When they list their days, they show here.' : 'Invite saved. The WhatsApp message goes out shortly.')
      setName(''); setPhone('')
    } catch (e) { Alert.alert('Could not send', (e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <Card style={{ gap: 10 }}>
      <Text style={{ color: C.body, fontSize: 15 }}>No consultants of this specialty near you yet. Invite the one you usually call.</Text>
      <TextInput value={name} onChangeText={setName} placeholder="Dr. Sameer Joshi" placeholderTextColor={C.faint} maxLength={60} style={st.input} />
      <TextInput value={phone} onChangeText={setPhone} placeholder="WhatsApp number" placeholderTextColor={C.faint} keyboardType="phone-pad" maxLength={14} style={st.input} />
      <Button label="Send Invite" busy={busy} onPress={invite} />
      {done ? <Text style={{ color: '#166534', fontSize: 14 }}>{done}</Text> : null}
    </Card>
  )
}

const st = StyleSheet.create({
  input: { minHeight: 46, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 12, paddingHorizontal: 12, fontSize: 16, color: C.ink, backgroundColor: '#fff' },
  hint: { fontSize: 12.5, color: C.mute, lineHeight: 17, marginBottom: 4 },
  card: { flexDirection: 'row', gap: 12, backgroundColor: '#fff', borderRadius: R.card, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  name: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  verified: { fontSize: 11.5, fontWeight: '700', color: C.tealDark },
  next: { fontSize: 13.5, fontWeight: '600', color: C.ink },
  fees: { fontSize: 12.5, color: C.body },
})
