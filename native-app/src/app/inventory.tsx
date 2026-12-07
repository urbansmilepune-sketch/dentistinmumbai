// Stock: what is running low, mark items used or restocked, WhatsApp the
// supplier, and add an item. Uses the website's /api/dentist/inventory routes.
import { useCallback, useState } from 'react'
import { Alert, FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar, BarIcon } from '../components/TopBar'
import { showActions } from '../components/ActionSheet'
import { api, send } from '../lib/api'
import { shortDate, whatsappUrl } from '../lib/clinic'
import { C, R } from '../lib/theme'

interface Item { id: string; name: string; category: string; current_stock: number; min_stock_level: number; unit: string; expiry_date: string | null; supplier_name: string | null; supplier_phone: string | null }
const CATS: Array<[string, string]> = [['consumables', 'Consumables'], ['instruments', 'Instruments'], ['medicines', 'Medicines'], ['ppe', 'PPE'], ['lab_materials', 'Lab materials']]
const UNITS = ['piece', 'box', 'pack', 'bottle', 'tube', 'ml', 'kit']

function level(i: Item): 'out' | 'low' | 'ok' {
  const n = Number(i.current_stock || 0)
  if (n <= 0) return 'out'
  return n <= Number(i.min_stock_level || 0) ? 'low' : 'ok'
}

export default function Inventory() {
  const [items, setItems] = useState<Item[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [tab, setTab] = useState<'low' | 'all'>('low')
  const [open, setOpen] = useState<{ id: string; kind: 'use' | 'restock' } | null>(null)
  const [qty, setQty] = useState('1')
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ name: '', category: 'consumables', unit: 'piece', stock: '', min: '', supplier: '', supplierPhone: '' })

  const load = useCallback(async () => {
    try { const r = await api<{ items: Item[] }>('/api/dentist/inventory'); setItems(r.items); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const low = items?.filter(i => level(i) !== 'ok') ?? []
  const list = tab === 'low' ? low : items ?? []

  async function change(i: Item) {
    if (!open) return
    const n = Number(qty)
    if (!(n > 0)) return Alert.alert('Type how many')
    setBusy(true)
    try { await send(`/api/dentist/inventory/${i.id}/${open.kind}`, { quantity: n }); tap(); setOpen(null); setQty('1'); await load() }
    catch (e) { Alert.alert('Could not update', (e as Error).message) }
    finally { setBusy(false) }
  }

  async function add() {
    if (!form.name.trim()) return Alert.alert('Type the item name')
    setBusy(true)
    try {
      await send('/api/dentist/inventory', {
        name: form.name.trim(), category: form.category, unit: form.unit, current_stock: Number(form.stock || 0), min_stock_level: Number(form.min || 0),
        supplier_name: form.supplier, supplier_phone: form.supplierPhone,
      })
      tap(); setAdding(false); setForm(f => ({ ...f, name: '', stock: '', min: '' })); await load()
    } catch (e) { Alert.alert('Could not add', (e as Error).message) }
    finally { setBusy(false) }
  }

  function more(i: Item) {
    tap()
    showActions({
      title: i.name,
      message: [i.supplier_name, i.expiry_date ? `Expires ${shortDate(i.expiry_date)}` : null].filter(Boolean).join(' · ') || undefined,
      options: [
        ...(i.supplier_phone ? [{ text: 'Order on WhatsApp', onPress: () => Linking.openURL(`${whatsappUrl(i.supplier_phone!)}?text=${encodeURIComponent(`Hello${i.supplier_name ? ` ${i.supplier_name}` : ''}, please send ${Math.max(Number(i.min_stock_level || 0) * 2, 1)} ${i.unit} of ${i.name}. Thank you.`)}`) }] : []),
        { text: 'Usage History', onPress: () => router.push({ pathname: '/stock-history' as never, params: { id: i.id, name: i.name, unit: i.unit } }) },
        { text: 'Delete Item', destructive: true, onPress: () => Alert.alert(`Delete ${i.name}?`, '', [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { try { await send(`/api/dentist/inventory/${i.id}`, undefined, 'DELETE'); load() } catch (x) { Alert.alert('Could not delete', (x as Error).message) } } }]) },
      ],
    })
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Stock" right={<BarIcon name="add" label="Add Item" onPress={() => setAdding(a => !a)} />} />
      <FlatList
        data={items ? list : []}
        keyExtractor={i => i.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 2 }}>
            {adding ? (
              <Card style={{ gap: 10 }}>
                <Text style={st.h}>Add Item</Text>
                <TextInput value={form.name} onChangeText={v => setForm(f => ({ ...f, name: v }))} placeholder="Item name, e.g. Gloves (M)" placeholderTextColor={C.faint} style={st.input} maxLength={120} />
                <View style={st.wrap}>{CATS.map(([k, l]) => <Chip key={k} label={l} on={form.category === k} onPress={() => setForm(f => ({ ...f, category: k }))} />)}</View>
                <View style={st.wrap}>{UNITS.map(u => <Chip key={u} label={u} on={form.unit === u} onPress={() => setForm(f => ({ ...f, unit: u }))} />)}</View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput value={form.stock} onChangeText={v => setForm(f => ({ ...f, stock: v.replace(/[^\d]/g, '') }))} placeholder="In stock" placeholderTextColor={C.faint} keyboardType="number-pad" style={[st.input, { flex: 1 }]} />
                  <TextInput value={form.min} onChangeText={v => setForm(f => ({ ...f, min: v.replace(/[^\d]/g, '') }))} placeholder="Alert below" placeholderTextColor={C.faint} keyboardType="number-pad" style={[st.input, { flex: 1 }]} />
                </View>
                <TextInput value={form.supplier} onChangeText={v => setForm(f => ({ ...f, supplier: v }))} placeholder="Supplier (optional)" placeholderTextColor={C.faint} style={st.input} maxLength={120} />
                <TextInput value={form.supplierPhone} onChangeText={v => setForm(f => ({ ...f, supplierPhone: v }))} placeholder="Supplier phone (optional)" placeholderTextColor={C.faint} keyboardType="phone-pad" style={st.input} maxLength={20} />
                <Button label="Add Item" busy={busy} onPress={add} />
              </Card>
            ) : null}
            {items ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Chip label={`Low or out · ${low.length}`} on={tab === 'low'} onPress={() => setTab('low')} />
                <Chip label={`All · ${items.length}`} on={tab === 'all'} onPress={() => setTab('all')} />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          error ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
            : !items ? <View style={{ gap: 8 }}>{[0, 1, 2].map(i => <Skeleton key={i} style={{ height: 70, borderRadius: R.card }} />)}</View>
            : <Card style={{ alignItems: 'center', paddingVertical: 22 }}><Text style={{ color: C.body, fontSize: 15, textAlign: 'center' }}>{tab === 'low' ? 'Nothing is running low.' : 'No items yet. Tap + to add your stock.'}</Text></Card>
        }
        renderItem={({ item: i }) => {
          const l = level(i)
          const isOpen = open?.id === i.id
          return (
            <View style={st.card}>
              <Pressable onPress={() => more(i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={st.name} numberOfLines={1}>{i.name}</Text>
                  <Text style={st.sub}>{Number(i.current_stock)} {i.unit} left · alert below {Number(i.min_stock_level)}</Text>
                </View>
                {l !== 'ok' ? <Text style={[st.pill, l === 'out' ? { backgroundColor: C.redSoft, color: '#991B1B' } : { backgroundColor: C.amberSoft, color: C.amberInk }]}>{l === 'out' ? 'Out' : 'Low'}</Text> : null}
              </Pressable>
              {isOpen ? (
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <Text style={st.sub}>{open!.kind === 'use' ? 'Used' : 'Added'}</Text>
                  <TextInput value={qty} onChangeText={v => setQty(v.replace(/[^\d]/g, ''))} keyboardType="number-pad" style={[st.input, { width: 70, textAlign: 'center' }]} autoFocus selectTextOnFocus />
                  <Button label="Save" style={{ flex: 1 }} busy={busy} onPress={() => change(i)} />
                  <Pressable onPress={() => setOpen(null)} hitSlop={8}><Ionicons name="close" size={22} color={C.mute} /></Pressable>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button label="Used" kind="light" style={{ flex: 1 }} onPress={() => { setQty('1'); setOpen({ id: i.id, kind: 'use' }) }} />
                  <Button label="Restocked" kind="light" style={{ flex: 1 }} onPress={() => { setQty('1'); setOpen({ id: i.id, kind: 'restock' }) }} />
                </View>
              )}
            </View>
          )
        }}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  h: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink },
  card: { backgroundColor: '#fff', borderRadius: R.card, padding: 12, gap: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  name: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mute, marginTop: 1 },
  pill: { fontSize: 11.5, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
})
