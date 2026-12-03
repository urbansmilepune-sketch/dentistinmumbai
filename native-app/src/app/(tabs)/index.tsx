// Home: today's next patient first, quick tiles, then the community feed.
import { useEffect, useMemo, useState } from 'react'
import { FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../../components/ui'
import { FeedCard } from '../../components/FeedCard'
import { FeedSkeleton } from '../../components/FeedSkeleton'
import { useHome } from '../../lib/useHome'
import { webUrl } from '../../lib/config'
import { greeting, rupees, slot } from '../../lib/format'
import { C, R } from '../../lib/theme'
import type { FeedItem, HomeData } from '../../lib/types'

type Tab = 'following' | 'all'

function firstName(name: string): string {
  const parts = name.replace(/^Dr\.?\s*/i, '').split(/\s+/)
  return `Dr. ${parts[0] ?? ''}`.trim()
}

function TodayCard({ data }: { data: HomeData }) {
  const t = data.today
  const next = t.next
  return (
    <View style={st.today}>
      <Text style={st.todayHi}>{greeting()}, {firstName(data.me.name)} · {t.total} {t.total === 1 ? 'patient' : 'patients'} today</Text>
      {next ? (
        <>
          <Text style={st.todayBig} numberOfLines={2}>Next: {slot(next.time)} {next.patientName}</Text>
          {next.treatment ? <Text style={st.todaySub}>{next.treatment}</Text> : null}
        </>
      ) : (
        <Text style={st.todayBig}>{t.total ? 'All of today’s patients are seen' : 'No appointments today'}</Text>
      )}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
        <Button label="Open today" kind="teal" style={{ flex: 1 }} onPress={() => router.navigate('/clinic')} />
        <Button label="Post a case" kind="onDark" onPress={() => router.push('/create')} />
      </View>
    </View>
  )
}

function Tiles({ data }: { data: HomeData }) {
  const items: Array<{ label: string; value: React.ReactNode; tone?: 'amber'; onPress: () => void }> = [
    { label: 'Today', value: <Text style={st.tileNum}>{data.today.total}</Text>, onPress: () => router.navigate('/clinic') },
    { label: 'Requests', value: <Text style={[st.tileNum, data.clinic.requests > 0 && { color: C.amberInk }]}>{data.clinic.requests}</Text>, tone: data.clinic.requests > 0 ? 'amber' : undefined, onPress: () => router.navigate({ pathname: '/clinic', params: { view: 'requests' } }) },
    { label: 'Unpaid', value: <Text style={[st.tileNum, { fontSize: 15 }]}>{rupees(data.today.unpaidAmount)}</Text>, onPress: () => router.push('/bills') },
    { label: 'Ask', value: <Ionicons name="sparkles-outline" size={22} color={C.tealDark} />, onPress: () => router.push('/ask') },
  ]
  return (
    <View style={st.tiles}>
      {items.map(i => (
        <Pressable key={i.label} style={st.tileWrap} onPress={() => { tap(); i.onPress() }}>
          <View style={[st.tile, i.tone === 'amber' && { backgroundColor: C.amberSoft, borderColor: C.amberSoft }]}>{i.value}</View>
          <Text style={st.tileLabel}>{i.label}</Text>
        </Pressable>
      ))}
    </View>
  )
}

function HomeSkeleton() {
  return (
    <View style={{ gap: 12 }}>
      <Skeleton style={{ height: 150, borderRadius: R.card }} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[0, 1, 2, 3].map(i => <Skeleton key={i} style={{ flex: 1, height: 56, borderRadius: 14 }} />)}
      </View>
      <FeedSkeleton />
    </View>
  )
}

export default function Home() {
  const { data, stale, refreshing, error, reload } = useHome()
  const [tab, setTab] = useState<Tab | null>(null)
  // A clinic team member starts on Clinic: Home is the dentist's feed.
  const staff = !!data?.staff
  useEffect(() => { if (staff) router.navigate('/clinic') }, [staff])
  const activeTab: Tab = tab ?? (data?.followingIds.length ? 'following' : 'all')

  const feed = useMemo<FeedItem[]>(() => {
    if (!data) return []
    if (activeTab === 'all') return data.feed
    const f = new Set(data.followingIds)
    return data.feed.filter(it => f.has(it.author.id) || (it.type === 'case' && it.pinned))
  }, [data, activeTab])

  const header = (
    <View style={{ gap: 12, paddingBottom: 12 }}>
      {stale && <Text style={st.stale}>Showing what was saved {new Date(stale).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} · updating</Text>}
      {error && !refreshing && (
        <Card style={{ backgroundColor: C.redSoft, borderColor: C.redSoft }}><Text style={{ color: '#991B1B', fontSize: 14 }}>{error}</Text></Card>
      )}
      {data ? (
        <>
          <TodayCard data={data} />
          <Tiles data={data} />
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            <Chip label="Following" on={activeTab === 'following'} onPress={() => setTab('following')} />
            <Chip label="All India" on={activeTab === 'all'} onPress={() => setTab('all')} />
          </View>
        </>
      ) : !error ? <HomeSkeleton /> : null}
    </View>
  )

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <View style={st.bar}>
        <View style={st.logo}><Ionicons name="happy-outline" size={18} color="#fff" /></View>
        <Text style={st.brand}>DentistIn</Text>
        <Pressable hitSlop={8} style={st.icon} onPress={() => { tap(); Linking.openURL(webUrl('/experts')) }} accessibilityLabel="Search dentists">
          <Ionicons name="search" size={22} color={C.ink} />
        </Pressable>
        {data?.messagesOn ? (
          <Pressable hitSlop={8} style={st.icon} onPress={() => { tap(); setTimeout(reload, 1500); router.push('/inbox') }} accessibilityLabel={data.messagesUnread ? `Messages, ${data.messagesUnread} unread` : 'Messages'}>
            <Ionicons name="chatbubble-ellipses-outline" size={23} color={C.ink} />
            {data.messagesUnread ? <View style={st.dot}><Text style={st.dotText}>{data.messagesUnread > 99 ? '99+' : data.messagesUnread}</Text></View> : null}
          </Pressable>
        ) : null}
        <Pressable hitSlop={8} style={st.icon} onPress={() => { tap(); if (data) setTimeout(reload, 1500); router.push('/alerts') }} accessibilityLabel="Alerts">
          <Ionicons name="notifications-outline" size={23} color={C.ink} />
          {data?.alertsUnseen ? <View style={st.dot}><Text style={st.dotText}>{data.alertsUnseen > 99 ? '99+' : data.alertsUnseen}</Text></View> : null}
        </Pressable>
      </View>
      <FlatList
        data={data ? feed : []}
        keyExtractor={it => `${it.type}-${it.id}`}
        renderItem={({ item }) => <FeedCard item={item} />}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        ListHeaderComponent={header}
        ListEmptyComponent={data ? (
          <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 24 }}>
            <Text style={{ fontSize: 15, color: C.body, textAlign: 'center' }}>
              {activeTab === 'following' ? 'Follow dentists to see their cases here.' : 'No posts yet.'}
            </Text>
            {activeTab === 'following' && <Button label="See all of India" kind="ghost" onPress={() => setTab('all')} />}
          </Card>
        ) : null}
        contentContainerStyle={{ padding: 12, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing && !!data} onRefresh={reload} colors={[C.tealDark]} tintColor={C.tealDark} />}
        initialNumToRender={4}
        windowSize={7}
        removeClippedSubviews
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  logo: { width: 30, height: 30, borderRadius: 9, backgroundColor: C.tealDark, alignItems: 'center', justifyContent: 'center' },
  brand: { flex: 1, fontSize: 20, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  icon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 4, right: 2, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: '#fff' },
  dotText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  stale: { fontSize: 12.5, color: C.mute, textAlign: 'center' },
  today: { backgroundColor: C.navy, borderRadius: R.card, padding: 16 },
  todayHi: { color: '#99F6E4', fontSize: 13, fontWeight: '600' },
  todayBig: { color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 6, letterSpacing: -0.3, lineHeight: 27 },
  todaySub: { color: '#CBD5E1', fontSize: 14, marginTop: 2 },
  tiles: { flexDirection: 'row', gap: 8 },
  tileWrap: { flex: 1, alignItems: 'center', gap: 4 },
  tile: { alignSelf: 'stretch', height: 56, borderRadius: 14, backgroundColor: '#fff', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  tileNum: { fontSize: 19, fontWeight: '800', color: C.ink },
  tileLabel: { fontSize: 12, fontWeight: '600', color: C.body },
})
