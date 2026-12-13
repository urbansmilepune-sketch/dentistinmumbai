// Home (App Home v2, 3 Dec 2026, approved mockup app-home-feed/mockup.html):
// 1. the clinic card in full (today, Open today, Post a case) and the Today,
//    Requests, Unpaid and More boxes: it stays on top (Ashish, 3 Dec 2026)
// 2. "Ask or share something" box
// 3. topic tabs: For You, Following, Cases, Digital Dentistry, Materials,
//    Trending Topics, Events (4 Dec 2026: Lab Work and Practice tabs replaced).
//    Every tab but For You opens with its own "add yours" prompt.
// 4. one calm feed: posts on any topic, cases, recommendations, dentists to
//    follow and events and courses near you.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { TogetherCards } from '../../components/TogetherCards'
import { HomeJobsCard } from '../../components/HomeJobsCard'
import { HomeMdsCard } from '../../components/HomeMdsCard'
import { Alert, FlatList, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, Button, Card, Skeleton, tap } from '../../components/ui'
import { FeedCard } from '../../components/FeedCard'
import { PostCard } from '../../components/PostCard'
import { FeedSkeleton } from '../../components/FeedSkeleton'
import { EventRow } from '../../components/EventRow'
import { patchFollowing, useHome } from '../../lib/useHome'
import { send } from '../../lib/api'
import { openDentist } from '../../lib/links'
import { greeting, normSlot, rupees, slot } from '../../lib/format'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { C, R } from '../../lib/theme'
import type { FeedItem, HomeData, HomeEvent } from '../../lib/types'

type Tab = 'for-you' | 'following' | 'cases' | 'digital' | 'product' | 'trending' | 'events'
const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'for-you', label: 'For You' },
  { key: 'following', label: 'Following' },
  { key: 'cases', label: 'Cases' },
  { key: 'digital', label: 'Digital Dentistry' },
  { key: 'product', label: 'Materials' },
  { key: 'trending', label: 'Trending Topics' },
  { key: 'events', label: 'Events' },
]

type Row =
  | { kind: 'item'; key: string; item: FeedItem }
  | { kind: 'suggest'; key: string }
  | { kind: 'events'; key: string; events: HomeEvent[]; full: boolean }
  | { kind: 'cases-link'; key: string }
  | { kind: 'prompt'; key: string }
  | { kind: 'empty'; key: string }

// The "add your own" prompt at the top of each tab (4 Dec 2026, Ashish).
const PROMPT: Partial<Record<Tab, { title?: string; text: string; button: string; go: () => void; more?: { button: string; go: () => void } }>> = {
  following: { text: 'See more from colleagues you trust.', button: 'Find Dentists to Follow', go: () => router.navigate('/dentists') },
  cases: { text: 'Share a case and get opinions from colleagues.', button: 'Post a Case', go: () => router.push('/post') },
  digital: { text: 'Scanners, CAD/CAM, 3D printing, digital workflows: ask or share.', button: 'Share on Digital Dentistry', go: () => router.push({ pathname: '/update', params: { topic: 'digital' } }) },
  product: { title: 'Dental Material and Equipment', text: 'Which material or equipment do you trust? Ask or recommend one.', button: 'Ask or Recommend', go: () => router.push({ pathname: '/update', params: { topic: 'product' } }),
    more: { button: 'Products Dentists Recommend', go: () => router.push('/products') } },
  trending: { text: 'Posts dentists are liking and replying to in the last two weeks.', button: 'Start a Discussion', go: () => router.push('/update') },
  events: { text: 'Running a course or event? Dentists here can find it.', button: 'List Your Course or Event', go: () => router.push('/event-new') },
}

const EMPTY: Partial<Record<Tab, string>> = {
  following: 'Follow dentists to see their posts and cases here.',
  events: 'No upcoming events or courses yet.',
  trending: 'Nothing trending in the last two weeks yet.',
}

/** Liked and replied to in the last 14 days, most first. */
function trending(feed: FeedItem[]): FeedItem[] {
  const since = Date.now() - 14 * 86400e3
  const score = (it: FeedItem) => it.type === 'case' ? it.likes + it.replies * 2 : it.type === 'post' ? (it.likes ?? 0) + it.replyCount * 2 : 0
  return feed.filter(it => new Date(it.createdAt).getTime() >= since && score(it) > 0).sort((a, b) => score(b) - score(a)).slice(0, 20)
}

function firstName(name: string): string {
  const parts = name.replace(/^Dr\.?\s*/i, '').split(/\s+/)
  return `Dr. ${parts[0] ?? ''}`.trim()
}

/** India date and time now, as "YYYY-MM-DD" and minutes since midnight. */
function istNow(): { date: string; mins: number } {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000)
  return { date: d.toISOString().slice(0, 10), mins: d.getUTCHours() * 60 + d.getUTCMinutes() }
}

/** An appointment that started more than 30 minutes ago is not "Next" (even
 * from a Home that was saved earlier in the day). */
function upcoming(next: HomeData['today']['next']): HomeData['today']['next'] {
  if (!next) return null
  const n = normSlot(next.time)
  if (!n) return null
  const [h, m] = n.split(':').map(Number)
  return h * 60 + m >= istNow().mins - 30 ? next : null
}

const TODAY_CLOSED = 'din-today-closed'

/** The dentist closed the Today card: hidden for the rest of the day. */
function useTodayClosed(): [boolean, () => void] {
  const [closed, setClosed] = useState(false)
  useEffect(() => { AsyncStorage.getItem(TODAY_CLOSED).then(v => { if (v === istNow().date) setClosed(true) }).catch(() => {}) }, [])
  const close = useCallback(() => { setClosed(true); AsyncStorage.setItem(TODAY_CLOSED, istNow().date).catch(() => {}) }, [])
  return [closed, close]
}

function TodayCard({ data, onClose }: { data: HomeData; onClose: () => void }) {
  const t = data.today
  const next = upcoming(t.next)
  return (
    <View style={st.today}>
      <Pressable onPress={() => { tap(); onClose() }} hitSlop={10} style={st.todayClose} accessibilityRole="button" accessibilityLabel="Close for today">
        <Ionicons name="close" size={20} color="#B9DDF6" />
      </Pressable>
      <Text style={[st.todayHi, { paddingRight: 28 }]}>{greeting()}, {firstName(data.me.name)} · {t.total} {t.total === 1 ? 'patient' : 'patients'} today</Text>
      {next ? (
        <>
          <Text style={st.todayBig} numberOfLines={2}>Next: {slot(next.time)} {next.patientName}</Text>
          {next.treatment ? <Text style={st.todaySub}>{next.treatment}</Text> : null}
        </>
      ) : (
        <Text style={st.todayBig}>{t.total ? 'No more appointments today' : 'No appointments today'}</Text>
      )}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
        {/* The Today tile below already opens the day; this button starts the next patient's visit. */}
        {next?.patientId ? (
          <Button label="Start Visit" kind="teal" style={{ flex: 1 }} onPress={() => router.push(`/visit/${next.patientId}`)} />
        ) : (
          <Button label="Open Clinic" kind="teal" style={{ flex: 1 }} onPress={() => router.navigate({ pathname: '/clinic', params: { view: 'today' } })} />
        )}
        <Button label="Post a Case" kind="onDark" onPress={() => router.push('/post')} />
      </View>
    </View>
  )
}

function Tiles({ data }: { data: HomeData }) {
  const items: Array<{ label: string; value: React.ReactNode; tone?: 'amber' | 'teal'; onPress: () => void }> = [
    { label: 'Today', value: <Text style={st.tileNum}>{data.today.total}</Text>, onPress: () => router.navigate({ pathname: '/clinic', params: { view: 'today' } }) },
    { label: 'Requests', value: <Text style={[st.tileNum, data.clinic.requests > 0 && { color: C.amberInk }]}>{data.clinic.requests}</Text>, tone: data.clinic.requests > 0 ? 'amber' : undefined, onPress: () => router.navigate({ pathname: '/clinic', params: { view: 'requests' } }) },
    { label: 'Unpaid', value: <Text style={[st.tileNum, { fontSize: 15 }]}>{rupees(data.today.unpaidAmount)}</Text>, onPress: () => router.push('/bills') },
    { label: 'More', value: <Ionicons name="grid-outline" size={22} color={C.tealDark} />, tone: 'teal', onPress: () => router.push('/more') },
  ]
  return (
    <View style={st.tiles}>
      {items.map(i => (
        <Pressable key={i.label} style={st.tileWrap} onPress={() => { tap(); i.onPress() }} accessibilityRole="button" accessibilityLabel={i.label}>
          <View style={[st.tile, i.tone === 'amber' && { backgroundColor: C.amberSoft, borderColor: C.amberSoft }, i.tone === 'teal' && { backgroundColor: '#EAF6FF', borderColor: '#B9DDF6' }]}>{i.value}</View>
          <Text style={st.tileLabel}>{i.label}</Text>
        </Pressable>
      ))}
    </View>
  )
}

// The post box (8 Dec 2026, Ashish picked option B of the mockup): one bright
// blue card so it stands out on Home and invites dentists to post.
function Composer({ data }: { data: HomeData }) {
  const go = (params?: Record<string, string>) => { tap(); router.push({ pathname: '/update', params }) }
  const tools: Array<{ label: string; icon: keyof typeof Ionicons.glyphMap; params: Record<string, string> }> = [
    { label: 'Photo', icon: 'image-outline', params: { photo: '1' } },
    { label: 'Poll', icon: 'stats-chart-outline', params: { poll: '1' } },
    { label: 'Digital', icon: 'hardware-chip-outline', params: { topic: 'digital' } },
  ]
  return (
    <View style={st.compWrap}>
      <View style={st.comp}>
        <Text style={st.compTitle} maxFontSizeMultiplier={1.3}>Ask or Share with Dentists</Text>
        <Text style={st.compSub} maxFontSizeMultiplier={1.3}>A case, a product, lab work, anything.</Text>
        <Pressable style={st.field} onPress={() => go()} accessibilityRole="button" accessibilityLabel="Ask or share something with dentists">
          <Avatar name={data.me.name} photo={data.me.photo} size={34} />
          <Text style={st.fieldText} numberOfLines={1}>Write something…</Text>
          <View style={st.postBtn}><Text style={st.postBtnText}>Post</Text></View>
        </Pressable>
        <View style={st.tools}>
          {tools.map(x => (
            <Pressable key={x.label} style={st.tool} onPress={() => go(x.params)} accessibilityRole="button" accessibilityLabel={x.label}>
              <Ionicons name={x.icon} size={18} color="#fff" />
              <Text style={st.toolText} maxFontSizeMultiplier={1.2}>{x.label}</Text>
            </Pressable>
          ))}
        </View>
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
        <Text style={st.secTitle}>Dentists You May Know</Text>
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

function EventsBlock({ events, full }: { events: HomeEvent[]; full: boolean }) {
  return (
    <View style={st.block}>
      <View style={st.secHead}>
        <Text style={st.secTitle}>{full ? 'Events and Courses' : 'Events Near You'}</Text>
        <Pressable hitSlop={8} onPress={() => { tap(); router.push('/events') }}><Text style={st.secLink}>All Events</Text></Pressable>
      </View>
      <View style={{ gap: 16 }}>
        {(full ? events : events.slice(0, 2)).map(e => <EventRow key={e.id} e={e} />)}
      </View>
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
  if (tab === 'following') return following.has(it.author.id)
  if (tab === 'cases') return it.type === 'case' || (it.type === 'post' && it.topic === 'case')
  if (tab === 'product') return (it.type === 'post' && (it.topic === 'product' || !!it.productCategoryLabel)) || (it.type === 'rec' && it.itemKind === 'product')
  if (tab === 'events' || tab === 'trending') return false
  return it.type === 'post' && it.topic === tab
}

export default function Home() {
  const { data, stale, refreshing, error, reload } = useHome()
  const [todayClosed, closeToday] = useTodayClosed()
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
    const top: Row[] = PROMPT[tab] ? [{ kind: 'prompt', key: `prompt-${tab}` }] : []
    if (tab === 'events') return [...top, events.length ? { kind: 'events', key: 'events-full', events, full: true } : { kind: 'empty', key: 'empty' }]
    const list = tab === 'trending' ? trending(data.feed) : data.feed.filter(it => matches(it, tab, following))
    const items: Row[] = list.map(it => ({ kind: 'item', key: `${it.type}-${it.id}`, item: it }))
    if (tab === 'for-you') {
      if (data.suggestions.length) items.splice(Math.min(1, items.length), 0, { kind: 'suggest', key: 'suggest' })
      if (events.length) items.splice(Math.min(4, items.length), 0, { kind: 'events', key: 'events', events, full: false })
    }
    if (tab === 'cases') items.push({ kind: 'cases-link', key: 'cases-link' })
    if (!list.length && tab !== 'for-you') items.unshift({ kind: 'empty', key: 'empty' })
    return [...top, ...items]
  }, [data, tab, following])

  const renderRow = useCallback(({ item: row }: { item: Row }) => {
    if (!data) return null
    if (row.kind === 'suggest') return <Suggestions data={data} />
    if (row.kind === 'prompt') {
      const p = PROMPT[tab]!
      return (
        <View style={[st.block, { gap: 10 }]}>
          {p.title ? <Text style={{ fontSize: 16, fontWeight: '800', color: C.ink }}>{p.title}</Text> : null}
          <Text style={{ fontSize: 14.5, color: C.body }}>{p.text}</Text>
          <Button label={p.button} kind={tab === 'following' || tab === 'events' ? 'ghost' : 'primary'} onPress={() => { tap(); p.go() }} />
          {p.more ? <Button label={p.more.button} kind="ghost" onPress={() => { tap(); p.more!.go() }} /> : null}
        </View>
      )
    }
    if (row.kind === 'empty') return (
      <Text style={st.emptyNote}>{EMPTY[tab] ?? 'Nothing here yet. Be the first to share something.'}</Text>
    )
    if (row.kind === 'events') return <EventsBlock events={row.events} full={row.full} />
    if (row.kind === 'cases-link') return (
      <Pressable style={[st.block, { alignItems: 'center' }]} onPress={() => { tap(); router.navigate('/cases') }}>
        <Text style={st.secLink}>All Cases by Specialty</Text>
      </Pressable>
    )
    const it = row.item
    if (it.type === 'post') return <PostCard item={it} following={following.has(it.author.id)} onFollow={followAuthor} />
    return <FeedCard item={it} flat />
  }, [data, following, followAuthor, tab])

  const empty = 'No posts yet. Be the first to ask or share something.'

  const header = (
    <View>
      {stale && <Text style={st.stale}>Showing what was saved {new Date(stale).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} · updating</Text>}
      {error && !refreshing && (
        <Card style={{ backgroundColor: C.redSoft, borderColor: C.redSoft, margin: 12, marginBottom: 0, gap: 10 }}>
          <Text style={{ color: '#991B1B', fontSize: 15, fontWeight: '700' }}>{data ? 'Could not refresh' : 'Could not load Home'}</Text>
          {/* The code in brackets helps support; keep it, but smaller. */}
          <Text style={{ color: '#991B1B', fontSize: 13.5 }}>{error.replace(/\s*\([^)]*\)\s*$/, '')}</Text>
          {/\(([^)]+)\)\s*$/.test(error) ? <Text style={{ color: '#B91C1C', fontSize: 11.5 }}>Code: {error.match(/\(([^)]+)\)\s*$/)![1]}</Text> : null}
          <Button label="Try Again" kind="ghost" onPress={reload} />
        </Card>
      )}
      {data ? (
        <>
          {/* Dental students have no clinic: no Today card or clinic tiles. */}
          {data.me.student || data.me.noClinic ? null : (
          <View style={{ padding: 12, gap: 12 }}>
            {todayClosed ? null : <TodayCard data={data} onClose={closeToday} />}
            <Tiles data={data} />
          </View>
          )}
          {/* Jobs card right under the clinic card (Ashish, 10 Dec 2026). */}
          {data.staff ? null : <View style={data.me.student || data.me.noClinic || data.mds ? { paddingTop: 12 } : null}><HomeMdsCard data={data} /><HomeJobsCard data={data} /></View>}
          {data.staff ? null : <TogetherCards />}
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
          {data ? <Avatar name={data.me.name} photo={data.me.photo} size={32} /> : <Image source={require('../../../assets/icon.png')} style={st.logo} accessibilityLabel="dentistIN" />}
        </Pressable>
        <Pressable style={st.search} onPress={() => { tap(); router.navigate({ pathname: '/dentists', params: { focus: '1' } }) }} accessibilityRole="search" accessibilityLabel="Search dentists">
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
  emptyNote: { fontSize: 14, color: C.mute, textAlign: 'center', paddingVertical: 14, paddingHorizontal: 16 },
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  logo: { width: 32, height: 32, borderRadius: 9 },
  search: { flex: 1, height: 38, borderRadius: 10, backgroundColor: C.bg, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  searchText: { fontSize: 14.5, color: C.mute },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 3, right: 1, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: '#fff' },
  dotText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  stale: { fontSize: 12.5, color: C.mute, textAlign: 'center', paddingTop: 8 },
  today: { backgroundColor: C.navy, borderRadius: R.card, padding: 16 },
  todayClose: { position: 'absolute', top: 10, right: 10, zIndex: 1, padding: 4 },
  todayHi: { color: '#B9DDF6', fontSize: 13, fontWeight: '600' },
  todayBig: { color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 6, letterSpacing: -0.3, lineHeight: 27 },
  todaySub: { color: '#CBD5E1', fontSize: 14, marginTop: 2 },
  tiles: { flexDirection: 'row', gap: 8 },
  tileWrap: { flex: 1, alignItems: 'center', gap: 4 },
  tile: { alignSelf: 'stretch', height: 56, borderRadius: 14, backgroundColor: '#fff', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  tileNum: { fontSize: 19, fontWeight: '800', color: C.ink },
  tileLabel: { fontSize: 12, fontWeight: '600', color: C.body },
  block: { backgroundColor: '#fff', paddingHorizontal: 16, paddingVertical: 14 },
  compWrap: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 12 },
  comp: { backgroundColor: C.teal, borderRadius: 18, padding: 16, shadowColor: C.teal, shadowOpacity: 0.28, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
  compTitle: { fontSize: 19, fontWeight: '800', color: '#fff' },
  compSub: { fontSize: 13.5, color: 'rgba(255,255,255,0.88)', marginTop: 2, marginBottom: 12 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, borderRadius: 14, backgroundColor: '#fff', paddingLeft: 10, paddingRight: 8 },
  fieldText: { flex: 1, fontSize: 15, color: C.mute },
  postBtn: { backgroundColor: C.orange, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 14 },
  postBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  tools: { flexDirection: 'row', gap: 8, marginTop: 12 },
  tool: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  toolText: { fontSize: 14.5, fontWeight: '700', color: '#fff' },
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
