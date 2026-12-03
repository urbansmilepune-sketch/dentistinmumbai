// Home (App Home v2, 3 Dec 2026, approved mockup app-home-feed/mockup.html):
// 1. the clinic card in full (today, Open today, Post a case) and the Today,
//    Requests, Unpaid and More boxes: it stays on top (Ashish, 3 Dec 2026)
// 2. "Ask or share something" box
// 3. topic tabs: For you, Following, Cases, Lab work, Products, Practice, Events
// 4. one calm feed: posts on any topic, cases, recommendations, dentists to
//    follow and events and courses near you.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, Button, Card, Skeleton, tap } from '../../components/ui'
import { FeedCard } from '../../components/FeedCard'
import { PostCard } from '../../components/PostCard'
import { FeedSkeleton } from '../../components/FeedSkeleton'
import { patchFollowing, patchHomeEvent, useHome } from '../../lib/useHome'
import { send } from '../../lib/api'
import { openDentist, openLink } from '../../lib/links'
import { greeting, rupees, slot } from '../../lib/format'
import { C, R } from '../../lib/theme'
import type { FeedItem, HomeData, HomeEvent } from '../../lib/types'

type Tab = 'for-you' | 'following' | 'cases' | 'lab' | 'product' | 'practice' | 'events'
const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'for-you', label: 'For You' },
  { key: 'following', label: 'Following' },
  { key: 'cases', label: 'Cases' },
  { key: 'lab', label: 'Lab Work' },
  { key: 'product', label: 'Products' },
  { key: 'practice', label: 'Practice' },
  { key: 'events', label: 'Events' },
]

type Row =
  | { kind: 'item'; key: string; item: FeedItem }
  | { kind: 'suggest'; key: string }
  | { kind: 'events'; key: string; events: HomeEvent[]; full: boolean }
  | { kind: 'cases-link'; key: string }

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
        <Button label="Today" kind="teal" style={{ flex: 1 }} onPress={() => router.navigate('/clinic')} />
        <Button label="Post a Case" kind="onDark" onPress={() => router.push('/post')} />
      </View>
    </View>
  )
}

function Tiles({ data }: { data: HomeData }) {
  const items: Array<{ label: string; value: React.ReactNode; tone?: 'amber' | 'teal'; onPress: () => void }> = [
    { label: 'Today', value: <Text style={st.tileNum}>{data.today.total}</Text>, onPress: () => router.navigate('/clinic') },
    { label: 'Requests', value: <Text style={[st.tileNum, data.clinic.requests > 0 && { color: C.amberInk }]}>{data.clinic.requests}</Text>, tone: data.clinic.requests > 0 ? 'amber' : undefined, onPress: () => router.navigate({ pathname: '/clinic', params: { view: 'requests' } }) },
    { label: 'Unpaid', value: <Text style={[st.tileNum, { fontSize: 15 }]}>{rupees(data.today.unpaidAmount)}</Text>, onPress: () => router.push('/bills') },
    { label: 'More', value: <Ionicons name="grid-outline" size={22} color={C.tealDark} />, tone: 'teal', onPress: () => router.push('/more') },
  ]
  return (
    <View style={st.tiles}>
      {items.map(i => (
        <Pressable key={i.label} style={st.tileWrap} onPress={() => { tap(); i.onPress() }} accessibilityRole="button" accessibilityLabel={i.label}>
          <View style={[st.tile, i.tone === 'amber' && { backgroundColor: C.amberSoft, borderColor: C.amberSoft }, i.tone === 'teal' && { backgroundColor: '#F0FDFA', borderColor: '#99F6E4' }]}>{i.value}</View>
          <Text style={st.tileLabel}>{i.label}</Text>
        </Pressable>
      ))}
    </View>
  )
}

function Composer({ data }: { data: HomeData }) {
  const go = (params?: Record<string, string>) => { tap(); router.push({ pathname: '/update', params }) }
  return (
    <View style={st.block}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Avatar name={data.me.name} photo={data.me.photo} size={38} />
        <Pressable style={st.field} onPress={() => go()} accessibilityRole="button" accessibilityLabel="Ask or share something with dentists">
          <Text style={st.fieldText}>Ask or share something with dentists</Text>
        </Pressable>
      </View>
      <View style={st.tools}>
        <Pressable style={st.tool} onPress={() => go({ photo: '1' })} hitSlop={6}><Ionicons name="image-outline" size={19} color={C.tealDark} /><Text style={st.toolText}>Photo</Text></Pressable>
        <Pressable style={st.tool} onPress={() => go({ poll: '1' })} hitSlop={6}><Ionicons name="stats-chart-outline" size={18} color="#B45309" /><Text style={st.toolText}>Poll</Text></Pressable>
        <Pressable style={st.tool} onPress={() => { tap(); router.push('/post') }} hitSlop={6}><Ionicons name="medical-outline" size={19} color="#4338CA" /><Text style={st.toolText}>Case</Text></Pressable>
      </View>
    </View>
  )
}

function TopicTabs({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={st.tabsBar} contentContainerStyle={{ paddingHorizontal: 16, gap: 20 }}>
      {TABS.map(t => (
        <Pressable key={t.key} onPress={() => { tap(); setTab(t.key) }} style={[st.tabBtn, tab === t.key && st.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: tab === t.key }}>
          <Text style={[st.tabText, tab === t.key && st.tabTextOn]}>{t.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  )
}

function Suggestions({ data }: { data: HomeData }) {
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [followed, setFollowed] = useState<Record<string, boolean>>({})
  const list = data.suggestions.filter(s => !hidden.has(s.slug))
  if (!list.length) return null
  async function follow(slug: string) {
    const was = !!followed[slug]
    setFollowed(f => ({ ...f, [slug]: !was }))
    try {
      const r = await send<{ following: boolean }>(`/api/professional/${slug}/follow`)
      setFollowed(f => ({ ...f, [slug]: r.following }))
    } catch (e) {
      setFollowed(f => ({ ...f, [slug]: was }))
      Alert.alert('Could not follow', (e as Error).message)
    }
  }
  return (
    <View style={st.block}>
      <View style={st.secHead}>
        <Text style={st.secTitle}>Dentists you may know</Text>
        <Pressable hitSlop={8} onPress={() => { tap(); router.navigate('/dentists') }}><Text style={st.secLink}>See All</Text></Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {list.map(s => (
          <View key={s.slug} style={st.sug}>
            <Pressable style={st.sugX} hitSlop={8} onPress={() => { tap(); setHidden(h => new Set(h).add(s.slug)) }} accessibilityLabel={`Hide ${s.name}`}>
              <Ionicons name="close" size={16} color={C.faint} />
            </Pressable>
            <Pressable onPress={() => { tap(); openDentist(s.slug) }} style={{ alignItems: 'center' }}>
              <Avatar name={s.name} photo={s.photo} size={60} />
              <Text style={st.sugName} numberOfLines={2}>{s.name}</Text>
              <Text style={st.sugLine} numberOfLines={2}>{s.line}</Text>
            </Pressable>
            <Pressable onPress={() => { tap(); follow(s.slug) }} style={[st.outline, followed[s.slug] && st.outlineOn]} accessibilityRole="button">
              <Text style={[st.outlineText, followed[s.slug] && { color: C.mute }]}>{followed[s.slug] ? 'Following' : 'Follow'}</Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </View>
  )
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

function EventRow({ e }: { e: HomeEvent }) {
  const [on, setOn] = useState(e.interested)
  useEffect(() => { setOn(e.interested) }, [e.interested])
  const [, m, d] = e.date.split('-').map(Number)
  async function interested() {
    const was = on
    setOn(!was)
    try {
      await send(`/api/events/${e.id}/interest`, { going: false, remind: !was })
      patchHomeEvent(e.id, !was)
    } catch (err) {
      setOn(was)
      Alert.alert('Could not save', (err as Error).message)
    }
  }
  const going = e.followingGoing.length
    ? `${e.followingGoing[0]}${e.followingGoing.length > 1 ? ` and ${e.followingGoing.length - 1} more you follow` : ' from people you follow'} interested`
    : e.interestedCount ? `${e.interestedCount} ${e.interestedCount === 1 ? 'dentist' : 'dentists'} interested` : null
  return (
    <Pressable style={st.ev} onPress={() => { tap(); openLink(e.href) }} accessibilityRole="button" accessibilityLabel={e.title}>
      <View style={st.date}>
        <Text style={st.dateM}>{MONTHS[(m || 1) - 1]}</Text>
        <Text style={st.dateD}>{d || ''}</Text>
      </View>
      <View style={{ flex: 1 }}>
        {e.featured && <Text style={st.featured}>Featured</Text>}
        <Text style={st.evTitle} numberOfLines={2}>{e.title}</Text>
        <Text style={st.meta} numberOfLines={1}>{[e.kindLabel, e.place, e.fee].filter(Boolean).join(' · ')}</Text>
        {going && <Text style={[st.meta, { marginTop: 3 }]}>{going}</Text>}
        <Pressable onPress={() => { tap(); interested() }} style={[st.outline, { alignSelf: 'flex-start', paddingHorizontal: 18, marginTop: 8 }, on && st.outlineOn]} accessibilityRole="button">
          <Text style={[st.outlineText, on && { color: C.mute }]}>{on ? 'Interested ✓' : 'Interested'}</Text>
        </Pressable>
      </View>
    </Pressable>
  )
}

function EventsBlock({ events, full }: { events: HomeEvent[]; full: boolean }) {
  return (
    <View style={st.block}>
      <View style={st.secHead}>
        <Text style={st.secTitle}>{full ? 'Events and Courses' : 'Events Near You'}</Text>
        <Pressable hitSlop={8} onPress={() => { tap(); openLink('/events') }}><Text style={st.secLink}>All Events</Text></Pressable>
      </View>
      <View style={{ gap: 16 }}>
        {(full ? events : events.slice(0, 2)).map(e => <EventRow key={e.id} e={e} />)}
      </View>
      {full && (
        <Pressable onPress={() => { tap(); openLink('/events/new') }} style={{ marginTop: 16 }}>
          <Text style={st.secLink}>Running a course or event? List it</Text>
        </Pressable>
      )}
    </View>
  )
}

function HomeSkeleton() {
  return (
    <View style={{ gap: 12, padding: 12 }}>
      <Skeleton style={{ height: 150, borderRadius: R.card }} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[0, 1, 2, 3].map(i => <Skeleton key={i} style={{ flex: 1, height: 56, borderRadius: 14 }} />)}
      </View>
      <FeedSkeleton />
    </View>
  )
}

function matches(it: FeedItem, tab: Tab, following: Set<string>): boolean {
  if (tab === 'for-you') return true
  if (tab === 'following') return following.has(it.author.id) || (it.type === 'case' && it.pinned)
  if (tab === 'cases') return it.type === 'case' || (it.type === 'post' && it.topic === 'case')
  if (tab === 'product') return (it.type === 'post' && (it.topic === 'product' || !!it.productCategoryLabel)) || (it.type === 'rec' && it.itemKind === 'product')
  if (tab === 'events') return false
  return it.type === 'post' && it.topic === tab
}

export default function Home() {
  const { data, stale, refreshing, error, reload } = useHome()
  const [tab, setTab] = useState<Tab>('for-you')
  // A clinic team member starts on Clinic: Home is the dentist's feed.
  const staff = !!data?.staff
  useEffect(() => { if (staff) router.navigate('/clinic') }, [staff])
  const following = useMemo(() => new Set(data?.followingIds ?? []), [data])

  const followAuthor = useCallback(async (slug: string, id: string) => {
    patchFollowing(id, true)
    try {
      const r = await send<{ following: boolean }>(`/api/professional/${slug}/follow`)
      patchFollowing(id, r.following)
    } catch (e) {
      patchFollowing(id, false)
      Alert.alert('Could not follow', (e as Error).message)
    }
  }, [])

  const rows = useMemo<Row[]>(() => {
    if (!data) return []
    const events = data.events ?? []
    if (tab === 'events') return events.length ? [{ kind: 'events', key: 'events-full', events, full: true }] : []
    const items: Row[] = data.feed.filter(it => matches(it, tab, following)).map(it => ({ kind: 'item', key: `${it.type}-${it.id}`, item: it }))
    if (tab === 'for-you') {
      if (data.suggestions.length) items.splice(Math.min(1, items.length), 0, { kind: 'suggest', key: 'suggest' })
      if (events.length) items.splice(Math.min(4, items.length), 0, { kind: 'events', key: 'events', events, full: false })
    }
    if (tab === 'cases') items.push({ kind: 'cases-link', key: 'cases-link' })
    return items
  }, [data, tab, following])

  const renderRow = useCallback(({ item: row }: { item: Row }) => {
    if (!data) return null
    if (row.kind === 'suggest') return <Suggestions data={data} />
    if (row.kind === 'events') return <EventsBlock events={row.events} full={row.full} />
    if (row.kind === 'cases-link') return (
      <Pressable style={[st.block, { alignItems: 'center' }]} onPress={() => { tap(); router.navigate('/cases') }}>
        <Text style={st.secLink}>All Cases by Specialty</Text>
      </Pressable>
    )
    const it = row.item
    if (it.type === 'post') return <PostCard item={it} following={following.has(it.author.id)} onFollow={followAuthor} />
    return <FeedCard item={it} flat />
  }, [data, following, followAuthor])

  const empty = tab === 'following' ? 'Follow dentists to see their posts and cases here.'
    : tab === 'events' ? 'No upcoming events or courses yet.'
    : tab === 'for-you' ? 'No posts yet. Be the first to ask or share something.'
    : 'Nothing here yet. Ask or share something on this topic.'

  const header = (
    <View>
      {stale && <Text style={st.stale}>Showing what was saved {new Date(stale).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} · updating</Text>}
      {error && !refreshing && (
        <Card style={{ backgroundColor: C.redSoft, borderColor: C.redSoft, margin: 12, marginBottom: 0 }}><Text style={{ color: '#991B1B', fontSize: 14 }}>{error}</Text></Card>
      )}
      {data ? (
        <>
          {/* Dental students have no clinic: no Today card or clinic tiles. */}
          {data.me.student || data.me.noClinic ? null : (
          <View style={{ padding: 12, gap: 12 }}>
            <TodayCard data={data} />
            <Tiles data={data} />
          </View>
          )}
          <Composer data={data} />
          <TopicTabs tab={tab} setTab={setTab} />
        </>
      ) : !error ? <HomeSkeleton /> : null}
    </View>
  )

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <View style={st.bar}>
        <Pressable hitSlop={6} onPress={() => { tap(); router.navigate('/me') }} accessibilityLabel="Me">
          {data ? <Avatar name={data.me.name} photo={data.me.photo} size={32} /> : <View style={st.logo}><Ionicons name="happy-outline" size={18} color="#fff" /></View>}
        </Pressable>
        <Pressable style={st.search} onPress={() => { tap(); router.navigate('/dentists') }} accessibilityRole="search" accessibilityLabel="Search dentists">
          <Ionicons name="search" size={17} color={C.mute} />
          <Text style={st.searchText} numberOfLines={1}>Search Dentists</Text>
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
        data={rows}
        keyExtractor={r => r.key}
        renderItem={renderRow}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        ListHeaderComponent={header}
        ListEmptyComponent={data ? (
          <View style={[st.block, { alignItems: 'center', gap: 10, paddingVertical: 24 }]}>
            <Text style={{ fontSize: 15, color: C.body, textAlign: 'center' }}>{empty}</Text>
            {tab === 'following' && <Button label="Find Dentists to Follow" kind="ghost" onPress={() => router.navigate('/dentists')} />}
          </View>
        ) : null}
        ListFooterComponent={data && rows.length ? <Text style={st.end}>You're all caught up</Text> : null}
        contentContainerStyle={{ paddingBottom: 20 }}
        refreshControl={<RefreshControl refreshing={refreshing && !!data} onRefresh={reload} colors={[C.tealDark]} tintColor={C.tealDark} />}
        initialNumToRender={4}
        windowSize={7}
        removeClippedSubviews
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  logo: { width: 32, height: 32, borderRadius: 9, backgroundColor: C.tealDark, alignItems: 'center', justifyContent: 'center' },
  search: { flex: 1, height: 38, borderRadius: 10, backgroundColor: C.bg, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  searchText: { fontSize: 14.5, color: C.mute },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 3, right: 1, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: '#fff' },
  dotText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  stale: { fontSize: 12.5, color: C.mute, textAlign: 'center', paddingTop: 8 },
  today: { backgroundColor: C.navy, borderRadius: R.card, padding: 16 },
  todayHi: { color: '#99F6E4', fontSize: 13, fontWeight: '600' },
  todayBig: { color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 6, letterSpacing: -0.3, lineHeight: 27 },
  todaySub: { color: '#CBD5E1', fontSize: 14, marginTop: 2 },
  tiles: { flexDirection: 'row', gap: 8 },
  tileWrap: { flex: 1, alignItems: 'center', gap: 4 },
  tile: { alignSelf: 'stretch', height: 56, borderRadius: 14, backgroundColor: '#fff', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  tileNum: { fontSize: 19, fontWeight: '800', color: C.ink },
  tileLabel: { fontSize: 12, fontWeight: '600', color: C.body },
  block: { backgroundColor: '#fff', paddingHorizontal: 16, paddingVertical: 14 },
  field: { flex: 1, height: 42, borderRadius: 21, borderWidth: 1, borderColor: '#CBD5E1', justifyContent: 'center', paddingHorizontal: 16 },
  fieldText: { fontSize: 14.5, color: C.mute },
  tools: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 12 },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4, paddingHorizontal: 8 },
  toolText: { fontSize: 13.5, fontWeight: '600', color: C.body },
  tabsBar: { backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line, marginTop: 8, marginBottom: 8, flexGrow: 0 },
  tabBtn: { paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: C.tealDark },
  tabText: { fontSize: 14.5, fontWeight: '500', color: C.mute },
  tabTextOn: { color: C.ink, fontWeight: '700' },
  secHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  secTitle: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  secLink: { fontSize: 14, fontWeight: '700', color: C.tealDark },
  sug: { width: 148, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, borderRadius: 12, padding: 12, paddingTop: 16, alignItems: 'center', gap: 4 },
  sugX: { position: 'absolute', top: 6, right: 6, zIndex: 1 },
  sugName: { fontSize: 14, fontWeight: '700', color: C.ink, textAlign: 'center', marginTop: 8 },
  sugLine: { fontSize: 12, color: C.mute, textAlign: 'center', minHeight: 32, marginTop: 2 },
  outline: { alignSelf: 'stretch', height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: C.tealDark, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  outlineOn: { borderColor: '#CBD5E1' },
  outlineText: { fontSize: 14, fontWeight: '700', color: C.tealDark },
  ev: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  date: { width: 50, borderRadius: 10, borderWidth: 1, borderColor: C.line, overflow: 'hidden', alignItems: 'center' },
  dateM: { alignSelf: 'stretch', textAlign: 'center', backgroundColor: C.tealDark, color: '#fff', fontSize: 10.5, fontWeight: '700', paddingVertical: 2 },
  dateD: { fontSize: 19, fontWeight: '800', color: C.ink, paddingVertical: 4 },
  featured: { alignSelf: 'flex-start', fontSize: 11, fontWeight: '700', color: C.amberInk, backgroundColor: C.amberSoft, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', marginBottom: 4 },
  evTitle: { fontSize: 15, fontWeight: '700', color: C.ink },
  meta: { fontSize: 12.5, color: C.mute },
  end: { textAlign: 'center', color: C.mute, fontSize: 12.5, paddingVertical: 16 },
})
