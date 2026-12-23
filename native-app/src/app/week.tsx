// Your Week (Phase 4, Dec 2026): the same as dentistinindia.in/week. Views,
// followers, likes and replies in the last 7 days against the week before,
// your most-viewed case, then everyone behind those numbers with one-tap
// Follow Back, and Invite a Colleague with your own link.
import { useCallback, useState } from 'react'
import { FlatList, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { openDentist } from '../lib/links'
import { C, R } from '../lib/theme'
import { count } from '../lib/format'

type Tab = 'viewed' | 'followed' | 'liked' | 'replied'
interface Person { id: string; name: string; slug: string; photo: string | null; line: string; at: string; caseTitle: string | null; caseId: string | null; snippet: string | null; following: boolean }
type Counts = { views: number; followers: number; likes: number; replies: number; helpful: number }
interface Week {
  label: string; now: Counts; prev: Counts; good: boolean; isNew: boolean
  topCase: { title: string; id: string | null; views: number } | null
  privateViewers: number
  viewed: Person[]; followed: Person[]; liked: Person[]; replied: Person[]
  invite: { link: string; message: string; joined: number } | null
}

const TABS: Array<[Tab, string]> = [['viewed', 'Viewed'], ['followed', 'Followed'], ['liked', 'Liked'], ['replied', 'Replied']]
const EMPTY: Record<Tab, string> = {
  viewed: 'No dentist has opened your cases in the last 7 days yet. Posting a case is the quickest way to change that.',
  followed: 'No new followers in the last 7 days.',
  liked: 'No likes in the last 7 days.',
  replied: 'No replies in the last 7 days.',
}

function ago(iso: string): string {
  const h = Math.floor((Date.now() - Date.parse(iso)) / 3600000)
  if (h < 1) return 'just now'
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  return d === 1 ? 'yesterday' : `${d}d ago`
}

export default function YourWeek() {
  const [data, setData] = useState<Week | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [tab, setTab] = useState<Tab | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try { setData(await api<Week>('/api/app/week')); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const counts: Record<Tab, number> = data
    ? { viewed: data.viewed.length + data.privateViewers, followed: data.now.followers, liked: data.now.likes, replied: data.now.replies }
    : { viewed: 0, followed: 0, liked: 0, replied: 0 }
  const shown: Tab = tab ?? (TABS.find(t => counts[t[0]] > 0)?.[0] ?? 'viewed')
  const people = data ? data[shown] : []

  async function follow(p: Person) {
    setBusy(p.id)
    try {
      const r = await send<{ following: boolean }>(`/api/professional/${p.slug}/follow`)
      tap()
      setData(d => d && ({ ...d, ...Object.fromEntries(TABS.map(([k]) => [k, d[k].map(x => x.id === p.id ? { ...x, following: r.following } : x)])) }))
    } catch { /* the button stays as it was */ }
    finally { setBusy(null) }
  }

  const stat = (n: number, prev: number, label: string) => {
    const diff = n - prev
    return (
      <View style={st.stat}>
        <Text style={st.statN}>{n.toLocaleString('en-IN')}</Text>
        <Text style={st.statL}>{label}</Text>
        {diff !== 0 && !data?.isNew ? <Text style={[st.diff, { color: diff > 0 ? '#86EFAC' : '#FCA5A5' }]}>{diff > 0 ? '▲' : '▼'} {Math.abs(diff)}</Text> : <Text style={st.diff}> </Text>}
      </View>
    )
  }

  const header = data ? (
    <View style={{ gap: 12, marginBottom: 4 }}>
      <View style={st.card}>
        <Text style={st.label}>{data.label}</Text>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
          {stat(data.now.views, data.prev.views, 'Case views')}
          {stat(data.now.followers, data.prev.followers, 'New followers')}
          {stat(data.now.likes, data.prev.likes, 'Likes')}
          {stat(data.now.replies, data.prev.replies, 'Replies')}
        </View>
        {data.topCase ? (
          <Pressable onPress={() => { if (data.topCase?.id) { tap(); router.push({ pathname: '/case/[id]', params: { id: data.topCase.id } }) } }} style={st.top}>
            <Text style={st.topL}>Most viewed this week · {count(data.topCase.views, 'view')}</Text>
            <Text style={st.topT} numberOfLines={2}>{data.topCase.title}</Text>
          </Pressable>
        ) : null}
      </View>
      {data.invite ? (
        <Card style={{ gap: 8 }}>
          <Text style={st.h}>Invite a Colleague</Text>
          <Text style={st.sub}>{data.invite.joined ? `${data.invite.joined} dentist${data.invite.joined === 1 ? ' has' : 's have'} joined with your link.` : 'Share your week with a colleague. Your link shows they came from you.'}</Text>
          <Button label="Share on WhatsApp or SMS" kind="ghost" onPress={() => { tap(); Share.share({ message: data.invite!.message }).catch(() => {}) }} />
        </Card>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {TABS.map(([k, l]) => <Chip key={k} label={`${l} ${counts[k]}`} on={shown === k} onPress={() => { tap(); setTab(k) }} />)}
      </ScrollView>
      {shown === 'viewed' && data.privateViewers > 0 ? <Text style={st.sub}>{data.privateViewers} more viewed with their name hidden.</Text> : null}
    </View>
  ) : null

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Your Week" />
      <FlatList
        data={data ? people : []}
        keyExtractor={p => `${shown}:${p.id}`}
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          error && !data ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
            : !data ? <View style={{ gap: 8 }}>{[0, 1, 2].map(i => <Skeleton key={i} style={{ height: i ? 70 : 170, borderRadius: R.card }} />)}</View>
            : shown === 'viewed' && data.privateViewers > 0 ? null
            : <Card style={{ gap: 10 }}>
                <Text style={{ color: C.body, fontSize: 14.5, lineHeight: 20 }}>{EMPTY[shown]}</Text>
                {shown === 'viewed' ? <Button label="Post a Case" kind="ghost" onPress={() => router.push('/post')} /> : null}
              </Card>
        }
        renderItem={({ item: p }) => (
          <View style={st.row}>
            <Pressable onPress={() => openDentist(p.slug)}><Avatar name={p.name} photo={p.photo} size={42} /></Pressable>
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <Text style={st.name} numberOfLines={1} onPress={() => openDentist(p.slug)}>{p.name}</Text>
              {p.line ? <Text style={st.sub} numberOfLines={1}>{p.line}</Text> : null}
              {p.caseTitle && p.caseId ? (
                <Text style={st.caseLink} numberOfLines={1} onPress={() => { tap(); router.push({ pathname: '/case/[id]', params: { id: p.caseId! } }) }}>
                  {shown === 'viewed' ? 'Viewed' : shown === 'liked' ? 'Liked' : 'On'} “{p.caseTitle}” · {ago(p.at)}
                </Text>
              ) : <Text style={st.sub}>{ago(p.at)}</Text>}
              {p.snippet ? <Text style={st.snippet} numberOfLines={2}>“{p.snippet}”</Text> : null}
            </View>
            {p.following
              ? <Text style={st.following}>Following</Text>
              : <Pressable onPress={() => follow(p)} disabled={busy === p.id} style={st.followBtn} accessibilityLabel={`Follow ${p.name}`}>
                  <Ionicons name="person-add-outline" size={14} color="#fff" />
                  <Text style={st.followT}>{shown === 'followed' ? 'Follow Back' : 'Follow'}</Text>
                </Pressable>}
          </View>
        )}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  card: { backgroundColor: C.navy, borderRadius: R.card, padding: 14 },
  label: { color: '#B9DDF6', fontSize: 12.5, fontWeight: '700' },
  stat: { flex: 1 },
  statN: { color: '#fff', fontSize: 22, fontWeight: '800' },
  statL: { color: '#CBD5E1', fontSize: 11.5, marginTop: 1 },
  diff: { color: '#CBD5E1', fontSize: 11.5, fontWeight: '700', marginTop: 2 },
  top: { marginTop: 12, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: 10, gap: 2 },
  topL: { color: '#B9DDF6', fontSize: 12, fontWeight: '700' },
  topT: { color: '#fff', fontSize: 14.5, fontWeight: '700' },
  h: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  sub: { fontSize: 13, color: C.mute },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: R.card, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  name: { fontSize: 15, fontWeight: '700', color: C.ink },
  caseLink: { fontSize: 13, color: C.tealDark, fontWeight: '600' },
  snippet: { fontSize: 13.5, color: C.body, marginTop: 2 },
  following: { fontSize: 12, fontWeight: '700', color: C.tealDark, backgroundColor: C.tealSoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, overflow: 'hidden' },
  followBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.teal, paddingHorizontal: 10, minHeight: 34, borderRadius: 999 },
  followT: { color: '#fff', fontSize: 12.5, fontWeight: '800' },
})
