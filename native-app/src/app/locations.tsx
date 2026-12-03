// Branches: every clinic address the dentist works from. Add, edit, set the
// main one, or remove. Uses the website's /api/dentist/locations routes.
import { useCallback, useState } from 'react'
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from 'expo-router'
import { Button, Card, Skeleton, tap } from '../components/ui'
import { TopBar, BarIcon } from '../components/TopBar'
import { showActions } from '../components/ActionSheet'
import { api, send } from '../lib/api'
import { C, R } from '../lib/theme'

interface Loc { id: string; name: string; address: string | null; area_name_raw: string | null; phone: string | null; is_primary: boolean; areas: { name: string } | null }
const EMPTY = { id: '', name: '', address: '', area: '', phone: '' }

export default function Locations() {
  const [list, setList] = useState<Loc[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [form, setForm] = useState<typeof EMPTY | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { const r = await api<{ locations: Loc[] }>('/api/dentist/locations'); setList(r.locations); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  async function save() {
    if (!form) return
    if (form.name.trim().length < 2) return Alert.alert('Add the clinic name')
    setBusy(true)
    try {
      const body = { name: form.name.trim(), address: form.address.trim(), area_name: form.area.trim(), phone: form.phone.trim() }
      if (form.id) await send(`/api/dentist/locations/${form.id}`, body, 'PATCH')
      else await send('/api/dentist/locations', body)
      tap(); setForm(null); await load()
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }

  function more(l: Loc) {
    tap()
    showActions({
      title: l.name, message: [l.areas?.name || l.area_name_raw, l.address].filter(Boolean).join(' · '),
      options: [
        { text: 'Edit', onPress: () => setForm({ id: l.id, name: l.name || '', address: l.address || '', area: l.areas?.name || l.area_name_raw || '', phone: l.phone || '' }) },
        ...(!l.is_primary ? [{ text: 'Make this the main clinic', onPress: async () => { try { await send(`/api/dentist/locations/${l.id}`, { is_primary: true }, 'PATCH'); load() } catch (e) { Alert.alert('Could not save', (e as Error).message) } } }] : []),
        { text: 'Remove', destructive: true, onPress: () => Alert.alert(`Remove ${l.name}?`, 'Patients will no longer see this address.', [
          { text: 'Keep', style: 'cancel' },
          { text: 'Remove', style: 'destructive', onPress: async () => { try { await send(`/api/dentist/locations/${l.id}`, undefined, 'DELETE'); load() } catch (e) { Alert.alert('Could not remove', (e as Error).message) } } },
        ]) },
      ],
    })
  }

  const field = (k: keyof typeof EMPTY, placeholder: string, extra: object = {}) => (
    <TextInput value={form?.[k] ?? ''} onChangeText={v => setForm(f => f && { ...f, [k]: v })} placeholder={placeholder} placeholderTextColor={C.faint} style={st.input} {...extra} />
  )

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Branches" right={<BarIcon name="add" label="Add a branch" onPress={() => setForm(f => f ? null : { ...EMPTY })} />} />
      <FlatList
        data={list ?? []}
        keyExtractor={l => l.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListHeaderComponent={form ? (
          <Card style={{ gap: 10, marginBottom: 2 }}>
            <Text style={st.h}>{form.id ? 'Edit branch' : 'Add a branch'}</Text>
            {field('name', 'Clinic name', { maxLength: 120 })}
            {field('area', 'Area (e.g. Andheri West)', { maxLength: 80 })}
            {field('address', 'Full address', { multiline: true, maxLength: 400, style: [st.input, { minHeight: 70, textAlignVertical: 'top', paddingTop: 12 }] })}
            {field('phone', 'Clinic phone (optional)', { keyboardType: 'phone-pad', maxLength: 15 })}
            <Button label={form.id ? 'Save changes' : 'Add branch'} busy={busy} onPress={save} />
            <Button label="Cancel" kind="ghost" onPress={() => setForm(null)} />
          </Card>
        ) : null}
        ListEmptyComponent={
          error ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try again" kind="ghost" onPress={load} /></Card>
            : !list ? <View style={{ gap: 8 }}>{[0, 1].map(i => <Skeleton key={i} style={{ height: 72, borderRadius: R.card }} />)}</View>
            : <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 22 }}><Text style={{ color: C.body, fontSize: 15, textAlign: 'center' }}>Work from more than one clinic? Add each address so patients can pick the nearest.</Text>{!form ? <Button label="Add a branch" kind="ghost" onPress={() => setForm({ ...EMPTY })} /> : null}</Card>
        }
        renderItem={({ item: l }) => (
          <Pressable style={st.row} onPress={() => more(l)}>
            <View style={{ flex: 1 }}>
              <Text style={st.name} numberOfLines={1}>{l.name}</Text>
              <Text style={st.sub} numberOfLines={2}>{[l.areas?.name || l.area_name_raw, l.address, l.phone].filter(Boolean).join(' · ')}</Text>
            </View>
            {l.is_primary ? <Text style={st.pill}>Main</Text> : null}
          </Pressable>
        )}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  h: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: R.card, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  name: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mute, marginTop: 1 },
  pill: { fontSize: 11.5, fontWeight: '800', color: C.tealDark, backgroundColor: C.tealSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
})
