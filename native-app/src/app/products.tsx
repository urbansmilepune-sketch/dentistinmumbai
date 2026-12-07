// Products Dentists Recommend (Phase 4, Dec 2026): the same ranked list as
// dentistinindia.in/products. Most recommended first; paid connections are
// not counted and nothing here is paid for. Search, pick a category, open a
// product, or recommend one you use.
import { useCallback, useEffect, useRef, useState } from 'react'
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar, BarIcon } from '../components/TopBar'
import { api } from '../lib/api'
import { recLine, type ProductList, type ProductSummary } from '../lib/recs'
import { C, R } from '../lib/theme'

export default function Products() {
  const [cat, setCat] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [data, setData] = useState<ProductList | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try {
      const p = new URLSearchParams()
      if (cat) p.set('c', cat)
      if (term) p.set('q', term)
      setData(await api<ProductList>(`/api/app/products${p.toString() ? `?${p}` : ''}`)); setError(null)
    } catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [cat, term])
  useFocusEffect(useCallback(() => { load() }, [load]))

  // Search as they type, after a short pause.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setTerm(q.trim()), 400)
    return () => { if (timer.current) clearTimeout(timer.current) }
  }, [q])

  const pick = (k: string | null) => { tap(); setData(null); setCat(k) }
  const add = () => { tap(); router.push({ pathname: '/product-new', params: cat ? { c: cat } : {} }) }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Products" right={<BarIcon name="add" label="Recommend a Product" onPress={add} />} />
      <FlatList
        data={data?.items ?? []}
        keyExtractor={p => p.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 4 }}>
            <Text style={st.intro}>Materials, equipment and software that verified dentists use and recommend. Nothing here is paid for.</Text>
            <Button label="Ask Colleagues Which to Buy" kind="ghost" icon={<Ionicons name="chatbubbles-outline" size={17} color={C.ink} />} onPress={() => { tap(); router.push({ pathname: '/product-ask' as never, params: cat ? { c: cat } : {} }) }} />
            <View style={st.search}>
              <Ionicons name="search" size={18} color={C.mute} />
              <TextInput value={q} onChangeText={setQ} placeholder="Search a product or brand" placeholderTextColor={C.faint} style={st.searchInput} returnKeyType="search" maxLength={60} autoCorrect={false} />
              {q ? <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel="Clear search"><Ionicons name="close-circle" size={18} color={C.faint} /></Pressable> : null}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              <Chip label="All" on={!cat} onPress={() => pick(null)} />
              {(data?.categories ?? []).map(c => <Chip key={c.key} label={c.label} on={cat === c.key} onPress={() => pick(c.key)} />)}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          error ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
            : !data ? <View style={{ gap: 8 }}>{[0, 1, 2, 3].map(i => <Skeleton key={i} style={{ height: 96, borderRadius: R.card }} />)}</View>
            : !data.ready ? <Card><Text style={{ color: C.body, fontSize: 15 }}>Opening soon.</Text></Card>
            : <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 22 }}>
                <Text style={{ color: C.body, fontSize: 15, textAlign: 'center' }}>{term ? `Nothing found for "${term}".` : 'No products here yet.'} Using something you trust? Be the first to recommend it.</Text>
                <Button label="Recommend a Product" kind="ghost" onPress={add} />
              </Card>
        }
        ListFooterComponent={data?.items.length ? <View style={{ marginTop: 6 }}><Button label="Recommend a Product" kind="ghost" onPress={add} /></View> : null}
        renderItem={({ item }) => <ProductCard p={item} />}
      />
    </SafeAreaView>
  )
}

export function ProductCard({ p }: { p: ProductSummary }) {
  return (
    <Pressable onPress={() => { tap(); router.push({ pathname: '/product/[id]', params: { id: p.id } }) }} style={st.card} accessibilityRole="button">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={st.tile}><Ionicons name="cube-outline" size={20} color={C.tealDark} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.name} numberOfLines={2}>{p.name}</Text>
          <Text style={st.sub} numberOfLines={1}>{[p.brand, p.categoryLabel].filter(Boolean).join(' · ')}</Text>
        </View>
        {p.mine ? <Text style={st.mine}>You Recommend</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {p.faces.length ? <View style={{ flexDirection: 'row' }}>{p.faces.map((f, i) => <View key={f.id} style={{ marginLeft: i ? -8 : 0, borderWidth: 2, borderColor: '#fff', borderRadius: 99 }}><Avatar name={f.name} photo={f.photo} size={24} /></View>)}</View> : null}
        <Text style={[st.sub, p.count ? { color: C.body, fontWeight: '600' } : null]}>{recLine(p)}</Text>
      </View>
      {p.top ? <Text style={st.quote} numberOfLines={2}>“{p.top.reason}” <Text style={{ color: C.mute, fontStyle: 'normal' }}>{p.top.by.name}</Text></Text> : null}
    </Pressable>
  )
}

const st = StyleSheet.create({
  intro: { fontSize: 13.5, color: C.mute, lineHeight: 19 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, minHeight: 46 },
  searchInput: { flex: 1, fontSize: 16, color: C.ink, paddingVertical: 8 },
  card: { backgroundColor: '#fff', borderRadius: R.card, padding: 14, gap: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  tile: { width: 40, height: 40, borderRadius: 10, backgroundColor: C.tealSoft, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mute },
  mine: { fontSize: 11.5, fontWeight: '800', color: C.tealDark, backgroundColor: C.tealSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  quote: { fontSize: 13.5, color: C.body, fontStyle: 'italic', lineHeight: 19 },
})
