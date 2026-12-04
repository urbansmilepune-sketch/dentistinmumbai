// Your patients: newest first, or search by name or phone. Only the signed-in
// dentist's own patients (read the same way as the dashboard).
import { useCallback, useEffect, useRef, useState } from 'react'
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, Button, Card, Skeleton, tap } from '../components/ui'
import { BarIcon, TopBar } from '../components/TopBar'
import { api } from '../lib/api'
import { C, R } from '../lib/theme'

interface Pt { id: string; name: string; phone: string | null; age: number | null; gender: string | null; allergy: boolean }

/** embedded: shown inside the Clinic tab's Patients view (no top bar). */
export default function Patients({ embedded = false }: { embedded?: boolean }) {
  const params = useLocalSearchParams<{ q?: string }>()
  const [q, setQ] = useState(params.q || '')
  const [list, setList] = useState<Pt[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const seq = useRef(0)

  const load = useCallback(async (text: string) => {
    const n = ++seq.current
    try {
      const r = await api<{ patients: Pt[] }>(`/api/app/patients${text.trim() ? `?q=${encodeURIComponent(text.trim())}` : ''}`)
      if (n === seq.current) { setList(r.patients); setError(null) }
    } catch (e) {
      if (n === seq.current) setError((e as Error).message)
    } finally {
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    const t = setTimeout(() => load(q), q ? 300 : 0)
    return () => clearTimeout(t)
  }, [q, load])

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={embedded ? [] : ['top']}>
      {!embedded && <TopBar title="Patients" right={<BarIcon name="person-add-outline" label="Add Walk-In" onPress={() => router.push('/walkin')} />} />}
      <View style={st.searchWrap}>
        <Ionicons name="search" size={18} color={C.faint} />
        <TextInput
          value={q} onChangeText={setQ} placeholder="Name or phone number" placeholderTextColor={C.faint}
          style={st.search} autoCorrect={false} returnKeyType="search" clearButtonMode="while-editing"
        />
      </View>
      <FlatList
        data={list ?? []}
        keyExtractor={p => p.id}
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: embedded ? 96 : 28 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(q) }} colors={[C.tealDark]} />}
        ListEmptyComponent={
          error ? (
            <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={() => load(q)} /></Card>
          ) : !list ? (
            <View style={{ gap: 8 }}>{[0, 1, 2, 3, 4].map(i => <Skeleton key={i} style={{ height: 64, borderRadius: R.card }} />)}</View>
          ) : (
            <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 26 }}>
              <Ionicons name="people-outline" size={32} color={C.faint} />
              <Text style={{ color: C.body, fontSize: 15, textAlign: 'center' }}>{q ? 'No patient matches that name or number.' : 'No patients yet. Add a walk-in to start.'}</Text>
            </Card>
          )
        }
        renderItem={({ item: p }) => (
          <Pressable onPress={() => { tap(); router.push(`/patient/${p.id}`) }} style={st.row} android_ripple={{ color: 'rgba(0,0,0,0.05)' }}>
            <Avatar name={p.name} photo={null} size={42} />
            <View style={{ flex: 1 }}>
              <Text style={st.name} numberOfLines={1}>{p.name}</Text>
              <Text style={st.sub} numberOfLines={1}>{[p.age != null ? `${p.age} yrs` : null, p.gender ? p.gender.charAt(0).toUpperCase() + p.gender.slice(1) : null, p.phone].filter(Boolean).join(' · ')}</Text>
            </View>
            {p.allergy ? <Text style={st.allergy}>Allergy</Text> : null}
            <Ionicons name="chevron-forward" size={18} color={C.faint} />
          </Pressable>
        )}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  searchWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, margin: 12, marginBottom: 0, paddingHorizontal: 14, height: 48, borderRadius: R.button, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line },
  search: { flex: 1, fontSize: 16, color: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: R.card, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, overflow: 'hidden' },
  name: { fontSize: 16, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mute, marginTop: 1 },
  allergy: { fontSize: 11.5, fontWeight: '800', color: '#991B1B', backgroundColor: C.redSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
})
