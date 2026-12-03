// Treatments & fees: what the clinic offers, the fee range and time for each,
// and adding or removing treatments. Fees fill the bill after a visit and
// show on the public profile.
import { useCallback, useState } from 'react'
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Skeleton, tap } from '../components/ui'
import { TopBar, BarIcon } from '../components/TopBar'
import { showActions } from '../components/ActionSheet'
import { api, send } from '../lib/api'
import { C, R } from '../lib/theme'

interface Offered { id: string; treatmentId: string; name: string; feeFrom: number | null; feeTo: number | null; minutes: number | null }
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`

export default function Treatments() {
  const [data, setData] = useState<{ offered: Offered[]; others: Array<{ id: string; name: string }> } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [edit, setEdit] = useState<{ id: string; from: string; to: string; min: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { setData(await api('/api/app/treatments')); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  function addOne() {
    if (!data?.others.length) return Alert.alert('You already offer every treatment on the list.')
    tap()
    showActions({
      title: 'Add a Treatment',
      options: data.others.map(t => ({ text: t.name, onPress: async () => {
        try { const r = await send<{ treatment: Offered }>('/api/app/treatments', { treatmentId: t.id }); await load(); setEdit({ id: r.treatment.id, from: '', to: '', min: '' }) }
        catch (e) { Alert.alert('Could not add', (e as Error).message) }
      } })),
    })
  }

  async function save() {
    if (!edit) return
    setBusy(true)
    try { await send(`/api/app/treatments/${edit.id}`, { feeFrom: edit.from, feeTo: edit.to, minutes: edit.min }); tap(); setEdit(null); await load() }
    catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }

  function remove(t: Offered) {
    Alert.alert(`Stop offering ${t.name}?`, 'It goes off your profile and bills.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => { try { await send(`/api/app/treatments/${t.id}`, undefined, 'DELETE'); setEdit(null); load() } catch (e) { Alert.alert('Could not remove', (e as Error).message) } } },
    ])
  }

  const fee = (t: Offered) => (t.feeFrom ? `${inr(t.feeFrom)}${t.feeTo && t.feeTo > t.feeFrom ? ` – ${inr(t.feeTo)}` : ''}` : 'No fee set')

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Treatments & Fees" right={<BarIcon name="add" label="Add a Treatment" onPress={addOne} />} />
      <FlatList
        data={data?.offered ?? []}
        keyExtractor={t => t.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListHeaderComponent={data ? <Text style={st.hint}>Fees fill in the bill after a visit and show on your profile. Tap one to change it.</Text> : null}
        ListEmptyComponent={
          error ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
            : !data ? <View style={{ gap: 8 }}>{[0, 1, 2, 3].map(i => <Skeleton key={i} style={{ height: 60, borderRadius: R.card }} />)}</View>
            : <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 22 }}><Text style={{ color: C.body, fontSize: 15 }}>No treatments added yet.</Text><Button label="Add a Treatment" kind="ghost" onPress={addOne} /></Card>
        }
        renderItem={({ item: t }) => edit?.id === t.id ? (
          <Card style={{ gap: 10 }}>
            <Text style={st.name}>{t.name}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput value={edit.from} onChangeText={v => setEdit(e => e && { ...e, from: v.replace(/[^\d]/g, '') })} placeholder="From ₹" placeholderTextColor={C.faint} keyboardType="number-pad" style={[st.input, { flex: 1 }]} maxLength={8} />
              <TextInput value={edit.to} onChangeText={v => setEdit(e => e && { ...e, to: v.replace(/[^\d]/g, '') })} placeholder="Up to ₹" placeholderTextColor={C.faint} keyboardType="number-pad" style={[st.input, { flex: 1 }]} maxLength={8} />
              <TextInput value={edit.min} onChangeText={v => setEdit(e => e && { ...e, min: v.replace(/[^\d]/g, '') })} placeholder="Mins" placeholderTextColor={C.faint} keyboardType="number-pad" style={[st.input, { width: 70 }]} maxLength={4} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button label="Cancel" kind="ghost" style={{ flex: 1 }} onPress={() => setEdit(null)} />
              <Button label="Save" style={{ flex: 1 }} busy={busy} onPress={save} />
            </View>
            <Pressable onPress={() => remove(t)} hitSlop={6}><Text style={st.remove}>Stop offering this</Text></Pressable>
          </Card>
        ) : (
          <Pressable onPress={() => { tap(); setEdit({ id: t.id, from: t.feeFrom ? String(t.feeFrom) : '', to: t.feeTo ? String(t.feeTo) : '', min: t.minutes ? String(t.minutes) : '' }) }} style={st.row}>
            <View style={{ flex: 1 }}>
              <Text style={st.name}>{t.name}</Text>
              <Text style={[st.sub, !t.feeFrom && { color: C.amberInk }]}>{fee(t)}{t.minutes ? ` · ${t.minutes} min` : ''}</Text>
            </View>
            <Ionicons name="create-outline" size={18} color={C.faint} />
          </Pressable>
        )}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  hint: { fontSize: 13, color: C.mute, paddingHorizontal: 4, marginBottom: 2 },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: R.card, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  name: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mute, marginTop: 1 },
  remove: { fontSize: 13.5, fontWeight: '700', color: C.red, textAlign: 'center' },
})
