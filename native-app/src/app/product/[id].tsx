// One product (Phase 4, Dec 2026): who recommends it, in their own words,
// with each connection shown, and Recommend (or change / take back yours).
// Same as dentistinindia.in/products/[id]. Recommending posts to the
// website's /api/recommendations, so every rule is the same: verified
// dentists only, a real reason, used 3 months or more, connection disclosed.
import { useCallback, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Avatar, Button, Card, Chip, Skeleton, tap } from '../../components/ui'
import { TopBar } from '../../components/TopBar'
import { api, send } from '../../lib/api'
import { openDentist, openLink } from '../../lib/links'
import { recLine, type ProductDetail } from '../../lib/recs'
import { shortDate } from '../../lib/clinic'
import { C, R } from '../../lib/theme'

const MIN = 20, MAX = 200

export default function Product() {
  const { id, r } = useLocalSearchParams<{ id: string; r?: string }>()
  const [data, setData] = useState<ProductDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [open, setOpen] = useState(r === '1')
  const [form, setForm] = useState({ usedHow: '', reason: '', connection: '' })
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const d = await api<ProductDetail>(`/api/app/products/${id}`)
      setData(d); setError(null)
      if (d.mine) setForm({ usedHow: d.mine.usedHow, reason: d.mine.reason, connection: d.mine.connection })
    } catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [id])
  useFocusEffect(useCallback(() => { load() }, [load]))

  async function save() {
    if (!data) return
    if (!form.usedHow) return Alert.alert('How long have you used it?')
    if (form.reason.trim().length < MIN) return Alert.alert('Write a real reason', `At least ${MIN} letters: what works for you and why.`)
    if (!form.connection) return Alert.alert('Any connection with the company?', 'Pick None if you have none.')
    setBusy(true)
    try {
      await send('/api/recommendations', { itemType: 'product', itemId: data.id, usedHow: form.usedHow, reason: form.reason.trim(), connection: form.connection })
      tap(); setOpen(false); await load()
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }

  function withdraw() {
    if (!data) return
    Alert.alert('Take back your recommendation?', '', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Take Back', style: 'destructive', onPress: async () => {
        try { await send('/api/recommendations', { itemType: 'product', itemId: data.id }, 'DELETE'); setForm({ usedHow: '', reason: '', connection: '' }); setOpen(false); load() }
        catch (e) { Alert.alert('Could not take back', (e as Error).message) }
      } },
    ])
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Product" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 32 }} keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}>
          {error && !data ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
            : !data ? [0, 1].map(i => <Skeleton key={i} style={{ height: 140, borderRadius: R.card }} />) : (
            <>
              <Card style={{ gap: 12 }}>
                <Text style={st.crumb}>{data.categoryLabel}</Text>
                <View>
                  <Text style={st.h1}>{data.name}</Text>
                  {data.brand ? <Text style={st.sub}>{data.brand}</Text> : null}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {data.faces.length ? <View style={{ flexDirection: 'row' }}>{data.faces.map((f, i) => <View key={f.id} style={{ marginLeft: i ? -8 : 0, borderWidth: 2, borderColor: '#fff', borderRadius: 99 }}><Avatar name={f.name} photo={f.photo} size={26} /></View>)}</View> : null}
                  <Text style={[st.sub, { color: C.body, fontWeight: '600', flex: 1 }]}>{recLine(data)}</Text>
                </View>
                {!open ? (
                  data.gate.ok
                    ? <Button label={data.mine ? 'Change My Recommendation' : 'Recommend'} kind={data.mine ? 'ghost' : 'primary'} onPress={() => { tap(); setOpen(true) }} />
                    : <View style={st.gate}>
                        <Text style={st.gateT}>{data.gate.title}</Text>
                        <Text style={st.gateB}>{data.gate.body}</Text>
                        {data.gate.path ? <Button label={data.gate.cta || 'Open'} kind="ghost" onPress={() => openLink(data.gate.path!)} /> : null}
                      </View>
                ) : null}
              </Card>

              {open && data.gate.ok ? (
                <Card style={{ gap: 12 }}>
                  <Text style={st.h}>{data.mine ? 'Your Recommendation' : 'Recommend This Product'}</Text>
                  <Text style={st.label}>How long have you used it?</Text>
                  <View style={st.wrap}>{data.form.usedHow.map(u => <Chip key={u.key} label={u.label} on={form.usedHow === u.key} onPress={() => setForm(f => ({ ...f, usedHow: u.key }))} />)}</View>
                  <Text style={st.label}>Why do you recommend it?</Text>
                  <TextInput value={form.reason} onChangeText={v => setForm(f => ({ ...f, reason: v.slice(0, MAX) }))} multiline placeholder="What works for you, in a line or two" placeholderTextColor={C.faint} style={[st.input, { minHeight: 90, textAlignVertical: 'top', paddingTop: 10 }]} />
                  <Text style={[st.sub, form.reason.trim().length < MIN && form.reason ? { color: C.amberInk } : null]}>{form.reason.trim().length}/{MAX}{form.reason.trim().length < MIN ? `, at least ${MIN}` : ''}</Text>
                  <Text style={st.label}>Any connection with the company?</Text>
                  <View style={st.wrap}>{data.form.connections.map(c => <Chip key={c.key} label={c.label} on={form.connection === c.key} onPress={() => setForm(f => ({ ...f, connection: c.key }))} />)}</View>
                  <Text style={st.sub}>Shown next to your name. If they pay you, it is shown but not counted.</Text>
                  <Button label={data.mine ? 'Save Changes' : 'Recommend'} busy={busy} onPress={save} />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button label="Cancel" kind="light" style={{ flex: 1 }} onPress={() => setOpen(false)} />
                    {data.mine ? <Button label="Take Back" kind="light" style={{ flex: 1 }} onPress={withdraw} /> : null}
                  </View>
                </Card>
              ) : null}

              <Card style={{ gap: 4 }}>
                <Text style={[st.h, { marginBottom: 6 }]}>What Dentists Say</Text>
                {data.recs.length ? data.recs.map((x, i) => (
                  <View key={x.id} style={[st.rec, i > 0 && st.divider]}>
                    <Pressable onPress={() => x.by.slug && openDentist(x.by.slug)}><Avatar name={x.by.name} photo={x.by.photo} size={38} /></Pressable>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={st.recName} onPress={() => x.by.slug && openDentist(x.by.slug)}>{x.by.name}{x.by.city ? <Text style={st.sub}> · {x.by.city}</Text> : null}</Text>
                      <Text style={st.sub}>{[x.detail, shortDate(x.at)].filter(Boolean).join(' · ')}</Text>
                      <Text style={st.reason}>{x.reason}</Text>
                    </View>
                  </View>
                )) : <Text style={[st.sub, { fontSize: 14 }]}>No recommendations yet. Used it for 3 months or more? Be the first.</Text>}
              </Card>
              <Text style={[st.sub, { paddingHorizontal: 4 }]}>Only verified dentists who have used a product can recommend it. Companies cannot add, edit, hide or reorder recommendations.</Text>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  crumb: { fontSize: 12.5, fontWeight: '800', color: C.tealDark, textTransform: 'uppercase', letterSpacing: 0.4 },
  h1: { fontSize: 21, fontWeight: '800', color: C.ink },
  h: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  label: { fontSize: 14, fontWeight: '700', color: C.body },
  sub: { fontSize: 13, color: C.mute },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink, backgroundColor: '#fff' },
  gate: { backgroundColor: C.amberSoft, borderRadius: R.button, padding: 12, gap: 6 },
  gateT: { fontSize: 14.5, fontWeight: '800', color: C.amberInk },
  gateB: { fontSize: 13.5, color: C.amberInk, lineHeight: 19 },
  rec: { flexDirection: 'row', gap: 10, paddingVertical: 10 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  recName: { fontSize: 15, fontWeight: '700', color: C.ink },
  reason: { fontSize: 14.5, color: C.body, lineHeight: 20, marginTop: 2 },
})
