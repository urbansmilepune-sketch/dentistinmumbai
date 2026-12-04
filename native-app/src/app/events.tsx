// Events & Courses inside the app (4 Dec 2026): the same list as Home's
// Events tab, with Interested. Opened from More and "All Events".
// Listing your own event (payment) still happens on the website.
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Card, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { EventRow } from '../components/EventRow'
import { openLink } from '../lib/links'
import { useHome } from '../lib/useHome'
import { C, R } from '../lib/theme'

export default function Events() {
  const { data, refreshing, error, reload } = useHome()
  const events = data?.events ?? []
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Events & Courses" />
      <FlatList
        data={events}
        keyExtractor={e => e.id}
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing && !!data} onRefresh={reload} colors={[C.tealDark]} />}
        renderItem={({ item }) => <View style={{ backgroundColor: '#fff', borderRadius: R.card, padding: 14 }}><EventRow e={item} /></View>}
        ListEmptyComponent={
          !data ? (error ? <Card><Text style={{ color: C.body }}>{error}</Text></Card> : <View style={{ gap: 8 }}>{[0, 1, 2].map(i => <Skeleton key={i} style={{ height: 110, borderRadius: R.card }} />)}</View>)
            : <Card><Text style={{ color: C.body, fontSize: 15 }}>No upcoming events or courses yet.</Text></Card>
        }
        ListFooterComponent={
          <Pressable onPress={() => { tap(); openLink('/events/new') }} style={{ paddingVertical: 16, alignItems: 'center' }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: C.tealDark }}>Running a Course or Event? List It on the Website</Text>
          </Pressable>
        }
      />
    </SafeAreaView>
  )
}
