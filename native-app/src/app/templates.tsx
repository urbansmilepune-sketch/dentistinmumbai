// Your prescription templates: a name, the medicines and advice. They show
// as "(mine)" in the prescription step of a visit.
import { useCallback, useState } from 'react'
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Skeleton, tap } from '../components/ui'
import { TopBar, BarIcon } from '../components/TopBar'
import { api, send } from '../lib/api'
import { C, R } from '../lib/theme'

interface Med { name: string; dosage: string; frequency: string; duration: string }
interface Tpl { id: string; name: string; medicines: Med[]; advice: string; used: number }
const BLANK: Med = { name: '', dosage: '', frequency: '', duration: '' }

export default function Templates() {
  const [list, setList] = useState<Tpl[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [edit, setEdit] = useState<{ id: string | null; name: string; medicines: Med[]; advice: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { const r = await api<{ templates: Tpl[] }>('/api/app/templates'); setList(r.templates); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  async function save() {
    if (!edit) return
    setBusy(true)
    try {
      const body = { name: edit.name, medicines: edit.medicines.filter(m => m.name.trim()), advice: edit.advice }
      await send(edit.id ? `/api/app/templates/${edit.id}` : '/api/app/templates', body)
      tap(); setEdit(null); await load()
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }

  function remove(id: string) {
    Alert.alert('Delete this template?', '', [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => {
      try { await send(`/api/app/templates/${id}`, undefined, 'DELETE'); setEdit(null); load() } catch (e) { Alert.alert('Could not delete', (e as Error).message) }
    } }])
  }

  const setMed = (i: number, p: Partial<Med>) => setEdit(e => e && { ...e, medicines: e.medicines.map((m, j) => (j === i ? { ...m, ...p } : m)) })

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Prescription templates" right={<BarIcon name="add" label="New template" onPress={() => setEdit({ id: null, name: '', medicines: [{ ...BLANK }], advice: '' })} />} />
      <FlatList
        data={edit ? [] : list ?? []}
        keyExtractor={t => t.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListHeaderComponent={edit ? (
          <Card style={{ gap: 10 }}>
            <Text style={st.h}>{edit.id ? 'Edit template' : 'New template'}</Text>
            <TextInput value={edit.name} onChangeText={v => setEdit(e => e && { ...e, name: v })} placeholder="Name, e.g. After implant" placeholderTextColor={C.faint} style={st.input} maxLength={80} />
            {edit.medicines.map((m, i) => (
              <View key={i} style={st.med}>
                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                  <TextInput value={m.name} onChangeText={v => setMed(i, { name: v })} placeholder="Medicine" placeholderTextColor={C.faint} style={[st.input, { flex: 1 }]} maxLength={120} />
                  <Pressable onPress={() => setEdit(e => e && { ...e, medicines: e.medicines.filter((_, j) => j !== i) })} hitSlop={8} accessibilityLabel="Remove medicine"><Ionicons name="close-circle" size={22} color={C.faint} /></Pressable>
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TextInput value={m.dosage} onChangeText={v => setMed(i, { dosage: v })} placeholder="500 mg" placeholderTextColor={C.faint} style={[st.input, { flex: 1 }]} maxLength={40} />
                  <TextInput value={m.frequency} onChangeText={v => setMed(i, { frequency: v })} placeholder="1-0-1" placeholderTextColor={C.faint} style={[st.input, { flex: 1 }]} maxLength={20} />
                  <TextInput value={m.duration} onChangeText={v => setMed(i, { duration: v })} placeholder="5 days" placeholderTextColor={C.faint} style={[st.input, { flex: 1 }]} maxLength={20} />
                </View>
              </View>
            ))}
            <Pressable onPress={() => setEdit(e => e && { ...e, medicines: [...e.medicines, { ...BLANK }] })}><Text style={st.link}>+ Add medicine</Text></Pressable>
            <TextInput value={edit.advice} onChangeText={v => setEdit(e => e && { ...e, advice: v })} placeholder="Advice for the patient (optional)" placeholderTextColor={C.faint} style={[st.input, { minHeight: 64, textAlignVertical: 'top', paddingTop: 10 }]} multiline maxLength={1000} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button label="Cancel" kind="ghost" style={{ flex: 1 }} onPress={() => setEdit(null)} />
              <Button label="Save" style={{ flex: 1 }} busy={busy} onPress={save} />
            </View>
            {edit.id ? <Pressable onPress={() => remove(edit.id!)}><Text style={st.remove}>Delete template</Text></Pressable> : null}
          </Card>
        ) : null}
        ListEmptyComponent={edit ? null :
          error ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try again" kind="ghost" onPress={load} /></Card>
            : !list ? <View style={{ gap: 8 }}>{[0, 1].map(i => <Skeleton key={i} style={{ height: 64, borderRadius: R.card }} />)}</View>
            : <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 22 }}><Text style={{ color: C.body, fontSize: 15, textAlign: 'center' }}>No templates yet. Save the medicines you prescribe often and pick them in one tap during a visit.</Text></Card>
        }
        renderItem={({ item: t }) => (
          <Pressable onPress={() => { tap(); setEdit({ id: t.id, name: t.name, medicines: t.medicines.length ? t.medicines : [{ ...BLANK }], advice: t.advice }) }} style={st.row}>
            <View style={{ flex: 1 }}>
              <Text style={st.name}>{t.name}</Text>
              <Text style={st.sub} numberOfLines={2}>{t.medicines.map(m => m.name).join(', ') || 'No medicines'}</Text>
            </View>
            <Ionicons name="create-outline" size={18} color={C.faint} />
          </Pressable>
        )}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  h: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  input: { minHeight: 46, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 10, fontSize: 15.5, color: C.ink, backgroundColor: '#fff' },
  med: { gap: 6, backgroundColor: C.bg, borderRadius: 12, padding: 8 },
  link: { fontSize: 14.5, fontWeight: '700', color: C.tealDark },
  remove: { fontSize: 13.5, fontWeight: '700', color: C.red, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: R.card, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  name: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mute, marginTop: 1 },
})
