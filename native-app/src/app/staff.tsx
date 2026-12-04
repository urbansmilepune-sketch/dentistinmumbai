// Team: invite a receptionist or an associate dentist by email (they get a
// link to join), see who is invited or active, and remove someone.
// Uses the website's /api/dentist/staff routes.
import { useCallback, useState } from 'react'
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from 'expo-router'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar, BarIcon } from '../components/TopBar'
import { showActions } from '../components/ActionSheet'
import { api, send } from '../lib/api'
import { C, R } from '../lib/theme'

interface Staff { id: string; email: string; name: string | null; role: string; status: string }
const ROLES: Array<[string, string, string]> = [
  ['reception', 'Receptionist', 'Appointments, patients and bills. Cannot reply to reviews.'],
  ['associate_dentist', 'Associate dentist', 'Sees and treats patients.'],
]
const ROLE = Object.fromEntries(ROLES.map(r => [r[0], r[1]])) as Record<string, string>

export default function StaffScreen() {
  const [list, setList] = useState<Staff[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', role: 'reception' })
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { const r = await api<{ staff: Staff[] }>('/api/dentist/staff'); setList(r.staff.filter(s => s.role !== 'owner')); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  async function invite() {
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return Alert.alert('Type their email address')
    setBusy(true)
    try {
      await send('/api/dentist/staff', { name: form.name.trim(), email: form.email.trim(), role: form.role })
      tap(); setAdding(false); setForm({ name: '', email: '', role: 'reception' })
      Alert.alert('Invite sent', `${form.email.trim()} gets an email with a link to join your clinic.`)
      await load()
    } catch (e) { Alert.alert('Could not invite', (e as Error).message) }
    finally { setBusy(false) }
  }

  function more(s: Staff) {
    tap()
    showActions({
      title: s.name || s.email, message: `${ROLE[s.role] || s.role} · ${s.status === 'active' ? 'Active' : 'Invited'}`,
      options: [
        ...(s.status !== 'active' ? [{ text: 'Send the Invite Again', onPress: async () => { try { await send('/api/dentist/staff', { name: s.name || '', email: s.email, role: s.role }); Alert.alert('Invite sent again') } catch (e) { Alert.alert('Could not send', (e as Error).message) } } }] : []),
        { text: 'Remove From Team', destructive: true, onPress: () => Alert.alert(`Remove ${s.name || s.email}?`, 'They can no longer sign in to your clinic.', [
          { text: 'Keep', style: 'cancel' },
          { text: 'Remove', style: 'destructive', onPress: async () => { try { await send(`/api/dentist/staff/${s.id}`, undefined, 'DELETE'); load() } catch (e) { Alert.alert('Could not remove', (e as Error).message) } } },
        ]) },
      ],
    })
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Team" right={<BarIcon name="person-add-outline" label="Invite Someone" onPress={() => setAdding(a => !a)} />} />
      <FlatList
        data={list ?? []}
        keyExtractor={s => s.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListHeaderComponent={adding ? (
          <Card style={{ gap: 10, marginBottom: 2 }}>
            <Text style={st.h}>Invite to Your Clinic</Text>
            <TextInput value={form.name} onChangeText={v => setForm(f => ({ ...f, name: v }))} placeholder="Name" placeholderTextColor={C.faint} style={st.input} maxLength={80} />
            <TextInput value={form.email} onChangeText={v => setForm(f => ({ ...f, email: v }))} placeholder="Email" placeholderTextColor={C.faint} style={st.input} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={160} />
            <View style={st.wrap}>{ROLES.map(([k, l]) => <Chip key={k} label={l} on={form.role === k} onPress={() => setForm(f => ({ ...f, role: k }))} />)}</View>
            <Text style={st.sub}>{ROLES.find(r => r[0] === form.role)?.[2]}</Text>
            <Button label="Send Invite" busy={busy} onPress={invite} />
          </Card>
        ) : null}
        ListEmptyComponent={
          error ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
            : !list ? <View style={{ gap: 8 }}>{[0, 1].map(i => <Skeleton key={i} style={{ height: 64, borderRadius: R.card }} />)}</View>
            : <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 22 }}><Text style={{ color: C.body, fontSize: 15, textAlign: 'center' }}>Just you for now. Invite your receptionist so they can handle bookings.</Text>{!adding ? <Button label="Invite Someone" kind="ghost" onPress={() => setAdding(true)} /> : null}</Card>
        }
        renderItem={({ item: s }) => (
          <Pressable style={st.row} onPress={() => more(s)}>
            <View style={{ flex: 1 }}>
              <Text style={st.name} numberOfLines={1}>{s.name || s.email}</Text>
              <Text style={st.sub} numberOfLines={1}>{[ROLE[s.role] || s.role, s.name ? s.email : null].filter(Boolean).join(' · ')}</Text>
            </View>
            <Text style={[st.pill, s.status === 'active' ? { backgroundColor: '#DCFCE7', color: '#166534' } : { backgroundColor: C.amberSoft, color: C.amberInk }]}>{s.status === 'active' ? 'Active' : 'Invited'}</Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  h: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: R.card, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  name: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mute, marginTop: 1 },
  pill: { fontSize: 11.5, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
})
