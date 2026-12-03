// Saved cases: the cases this dentist bookmarked, newest first. Only they see
// this list. Same as the website's /cases/saved.
import { useCallback, useState } from 'react'
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { timeAgo } from '../components/FeedCard'
import { api } from '../lib/api'
import { SPECIALTIES } from '../lib/specialties'
import { C, R } from '../lib/theme'

interface Saved { id: string; title: string; specialty: string | null; status: string; savedAt: string; photo: string | null }
const SPEC = Object.fromEntries(SPECIALTIES.map(s => [s.slug, s.label])) as Record<string, string>

export default function SavedCases() {
  const [list, setList] = useState<Saved[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try { setList((await api<{ cases: Saved[] }>('/api/app/saved')).cases); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Saved cases" />
      <FlatList
        data={list ?? []}
        keyExtractor={c => c.id}
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListEmptyComponent={
          error ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try again" kind="ghost" onPress={load} /></Card>
            : !list ? <View style={{ gap: 8 }}>{[0, 1, 2].map(i => <Skeleton key={i} style={{ height: 76, borderRadius: R.card }} />)}</View>
            : <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 26 }}>
                <Ionicons name="bookmark-outline" size={32} color={C.faint} />
                <Text style={{ color: C.body, fontSize: 15, textAlign: 'center' }}>Tap the bookmark on any case to keep it here.</Text>
              </Card>
        }
        renderItem={({ item: c }) => (
          <Pressable onPress={() => { tap(); router.push(`/case/${c.id}`) }} style={st.row} android_ripple={{ color: 'rgba(0,0,0,0.05)' }}>
            {c.photo ? <Image source={{ uri: c.photo }} style={st.thumb} contentFit="cover" /> : <View style={[st.thumb, { alignItems: 'center', justifyContent: 'center' }]}><Ionicons name="document-text-outline" size={22} color={C.faint} /></View>}
            <View style={{ flex: 1 }}>
              <Text style={st.title} numberOfLines={2}>{c.title}</Text>
              <Text style={st.sub} numberOfLines={1}>{[c.specialty ? SPEC[c.specialty] || c.specialty : null, `Saved ${timeAgo(c.savedAt)}`].filter(Boolean).join(' · ')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.faint} />
          </Pressable>
        )}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: R.card, padding: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, overflow: 'hidden' },
  thumb: { width: 56, height: 56, borderRadius: 10, backgroundColor: C.bg },
  title: { fontSize: 15, fontWeight: '700', color: C.ink },
  sub: { fontSize: 12.5, color: C.mute, marginTop: 2 },
})
