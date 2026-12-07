// Stock usage history (7 Dec 2026, same as the dashboard's item page):
// every use and restock of one item, newest first. GET /api/dentist/inventory/<id>.
import { Text, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { Card } from '../components/ui'
import { Screen, t, useLoad } from '../components/Screen'
import { C } from '../lib/theme'

interface Movement { id: string; type: string; quantity: number; notes: string | null; created_at: string }

function when(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function StockHistory() {
  const { id, name, unit } = useLocalSearchParams<{ id: string; name?: string; unit?: string }>()
  const load = useLoad<{ movements: Movement[] }>(id ? `/api/dentist/inventory/${encodeURIComponent(String(id))}` : null)
  const section = (title: string, rows: Movement[], sign: string, color: string) => (
    <Card style={{ gap: 8 }}>
      <Text style={t.h}>{title}</Text>
      {rows.length === 0 ? <Text style={t.sub}>Nothing logged yet.</Text> : rows.map(m => (
        <View key={m.id} style={[t.row, { justifyContent: 'space-between' }]}>
          <View style={{ flex: 1 }}>
            <Text style={t.body}>{when(m.created_at)}</Text>
            {m.notes ? <Text style={t.small}>{m.notes}</Text> : null}
          </View>
          <Text style={{ fontWeight: '800', color, fontSize: 15 }}>{sign}{m.quantity} {unit || ''}</Text>
        </View>
      ))}
    </Card>
  )
  return (
    <Screen title={name ? String(name) : 'Usage History'} load={load}>{() => {
      const all = load.data!.movements
      const used = all.filter(m => m.type === 'use')
      const total = used.reduce((n, m) => n + (Number(m.quantity) || 0), 0)
      return (
        <>
          <Card style={{ gap: 4 }}>
            <Text style={t.sub}>Used in total (last {all.length} entries)</Text>
            <Text style={{ fontSize: 24, fontWeight: '800', color: C.ink }}>{total} {unit || ''}</Text>
          </Card>
          {section('Usage History', used, '−', '#3730A3')}
          {section('Restocks', all.filter(m => m.type === 'restock'), '+', '#166534')}
        </>
      )
    }}</Screen>
  )
}
