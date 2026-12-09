// Cases: the community's cases, filtered by specialty with one tap.
import { useEffect, useMemo, useState } from 'react'
import { router } from 'expo-router'
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Chip, Card } from '../../components/ui'
import { BarIcon } from '../../components/TopBar'
import { FeedCard } from '../../components/FeedCard'
import { FeedSkeleton } from '../../components/FeedSkeleton'
import { useHome } from '../../lib/useHome'
import { C } from '../../lib/theme'
import type { FeedItem } from '../../lib/types'

type CaseItem = Extract<FeedItem, { type: 'case' }>

export default function Cases() {
  const { data, refreshing, reload, error } = useHome()
  const [picked, setFilter] = useState<string | null>(null)
  const staff = !!data?.staff
  useEffect(() => { if (staff) router.navigate('/clinic') }, [staff])
  // Start on Following only when the dentist follows someone.
  const filter = picked ?? (data?.followingIds.length ? 'following' : 'all')
  const cases = useMemo(() => (data?.feed ?? []).filter((it): it is CaseItem => it.type === 'case'), [data])
  const specialties = useMemo(() => {
    const seen = new Map<string, string>()
    for (const c of cases) if (c.specialty && c.specialtyLabel && !seen.has(c.specialty)) seen.set(c.specialty, c.specialtyLabel)
    return [...seen.entries()]
  }, [cases])
  const following = useMemo(() => new Set(data?.followingIds ?? []), [data])
  const shown = cases.filter(c => filter === 'all' ? true : filter === 'following' ? following.has(c.author.id) : filter === 'video' ? !!c.hasVideo : c.specialty === filter)

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <View style={st.bar}>
        <Text style={st.title}>Cases</Text>
        <BarIcon name="bookmark-outline" label="Saved Cases" onPress={() => router.push('/saved')} />
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
          <Chip label="Following" on={filter === 'following'} onPress={() => setFilter('following')} />
          <Chip label="All India" on={filter === 'all'} onPress={() => setFilter('all')} />
          {(cases.some(c => c.hasVideo) || filter === 'video') && <Chip label="▶ With Video" on={filter === 'video'} onPress={() => setFilter('video')} />}
          {specialties.map(([slug, label]) => <Chip key={slug} label={label} on={filter === slug} onPress={() => setFilter(slug)} />)}
        </ScrollView>
      </View>
      <FlatList
        data={shown}
        keyExtractor={it => it.id}
        renderItem={({ item }) => <FeedCard item={item} />}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        ListEmptyComponent={!data ? (error ? <Card><Text style={{ color: C.body }}>{error}</Text></Card> : <FeedSkeleton count={3} />) : (
          <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
            <Text style={{ fontSize: 15, color: C.body, textAlign: 'center' }}>
              {filter === 'following' ? 'No cases yet from dentists you follow. Try All India.' : 'No cases here yet.'}
            </Text>
          </Card>
        )}
        contentContainerStyle={{ padding: 12, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing && !!data} onRefresh={reload} colors={[C.tealDark]} />}
        initialNumToRender={4}
        removeClippedSubviews
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  title: { fontSize: 22, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  chips: { gap: 8, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 2 },
})
