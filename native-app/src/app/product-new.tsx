// Recommend a Product (Phase 4, Dec 2026): name, brand and category, the
// same as dentistinindia.in/products/new. Shows matches as you type so you
// recommend the one already listed instead of adding a copy; the website's
// /api/products also returns the existing one if it is a duplicate. Then the
// product opens with the Recommend form ready.
import { useEffect, useRef, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { openLink } from '../lib/links'
import type { ProductList } from '../lib/recs'
import { C, R } from '../lib/theme'

interface Match { id: string; name: string; brand: string | null; category: string }

export default function ProductNew() {
  const { c } = useLocalSearchParams<{ c?: string }>()
  const [meta, setMeta] = useState<ProductList | null>(null)
  const [form, setForm] = useState({ name: '', brand: '', category: c || '' })
  const [matches, setMatches] = useState<Match[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => { api<ProductList>('/api/app/products').then(setMeta).catch(() => {}) }, [])

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current)
    const q = form.name.trim()
    if (q.length < 2) { setMatches([]); return }
    timer.current = setTimeout(() => {
      api<{ items: Match[] }>(`/api/products?q=${encodeURIComponent(q)}`).then(r => setMatches(r.items)).catch(() => setMatches([]))
    }, 350)
    return () => { if (timer.current) clearTimeout(timer.current) }
  }, [form.name])

  const openProduct = (id: string) => { tap(); router.replace({ pathname: '/product/[id]', params: { id, r: '1' } }) }

  async function save() {
    if (form.name.trim().length < 2) return Alert.alert('Write the product name')
    if (!form.category) return Alert.alert('Pick a category')
    setBusy(true)
    try {
      const r = await send<{ id: string; existing: boolean }>('/api/products', { name: form.name.trim(), brand: form.brand.trim(), category: form.category })
      openProduct(r.id)
    } catch (e) { Alert.alert('Could not add', (e as Error).message) }
    finally { setBusy(false) }
  }

  const gate = meta?.gate
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar title="Recommend a Product" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
          <Text style={st.intro}>A material, instrument, machine or software you have used for 3 months or more.</Text>
          {gate && !gate.ok && gate.title ? (
            <View style={st.gate}>
              <Text style={st.gateT}>{gate.title}</Text>
              <Text style={st.gateB}>{gate.body}</Text>
              {gate.path ? <Button label={gate.cta || 'Open'} kind="ghost" onPress={() => openLink(gate.path!)} /> : null}
            </View>
          ) : null}
          <Card style={{ gap: 10 }}>
            <Text style={st.label}>Product Name</Text>
            <TextInput value={form.name} onChangeText={v => setForm(f => ({ ...f, name: v }))} placeholder="e.g. Tetric N-Ceram" placeholderTextColor={C.faint} style={st.input} maxLength={80} autoCorrect={false} />
            {matches.length ? (
              <View style={st.matches}>
                <Text style={st.sub}>Already listed. Tap to recommend it:</Text>
                {matches.slice(0, 5).map(m => (
                  <Pressable key={m.id} onPress={() => openProduct(m.id)} style={st.match}>
                    <Text style={st.matchT} numberOfLines={1}>{m.name}{m.brand ? <Text style={st.sub}> · {m.brand}</Text> : null}</Text>
                    <Ionicons name="chevron-forward" size={16} color={C.tealDark} />
                  </Pressable>
                ))}
              </View>
            ) : null}
            <Text style={st.label}>Brand (Optional)</Text>
            <TextInput value={form.brand} onChangeText={v => setForm(f => ({ ...f, brand: v }))} placeholder="e.g. Ivoclar" placeholderTextColor={C.faint} style={st.input} maxLength={60} autoCorrect={false} />
            <Text style={st.label}>Category</Text>
            <View style={st.wrap}>{(meta?.categories ?? []).map(k => <Chip key={k.key} label={k.label} on={form.category === k.key} onPress={() => setForm(f => ({ ...f, category: k.key }))} />)}</View>
          </Card>
          <Button label="Next: Why You Recommend It" busy={busy} disabled={!!gate && !gate.ok} onPress={save} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  intro: { fontSize: 14, color: C.body, lineHeight: 20, paddingHorizontal: 2 },
  label: { fontSize: 14, fontWeight: '700', color: C.body },
  sub: { fontSize: 13, color: C.mute },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink, backgroundColor: '#fff' },
  matches: { backgroundColor: C.tealSoft, borderRadius: R.button, padding: 10, gap: 4 },
  match: { flexDirection: 'row', alignItems: 'center', minHeight: 40, gap: 8 },
  matchT: { flex: 1, fontSize: 15, fontWeight: '700', color: C.ink },
  gate: { backgroundColor: C.amberSoft, borderRadius: R.button, padding: 12, gap: 6 },
  gateT: { fontSize: 14.5, fontWeight: '800', color: C.amberInk },
  gateB: { fontSize: 13.5, color: C.amberInk, lineHeight: 19 },
})
