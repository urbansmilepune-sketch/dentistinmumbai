// DentistIn Contests (5 Dec 2026, mockup screens 3 and 5): My Contest
// Dashboard (rank, likes, gap to the next place, Ask For Likes on my own
// WhatsApp) and the leaderboard with list chips (All India, my city, Endo,
// Prostho, Ortho, Implant, Female, Male, Students). Replaces Grow in the
// bottom bar when CONTESTS_ENABLED is on. Same data as dentistinindia.in/contests.
import { useCallback, useState } from 'react'
import { Alert, FlatList, Image, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { C } from '../lib/theme'
import { webUrl } from '../lib/config'

interface Row {
  rank: number; entryId: string; title: string; name: string; cityName: string | null
  likes: number; gap: number | null; mine: boolean; liked: boolean; photo: string | null; caseId: string | null
}
interface Data {
  enabled: boolean
  types: Array<{ slug: string; name: string }>
  type: { slug: string; name: string; reward_text: string | null } | null
  contest: { label: string; daysLeft: number; entriesOpen: boolean; likesOpen: boolean } | null
  tracks: Array<{ key: string; label: string }>
  track: string
  rows: Row[]; total: number; awarded: boolean
  me: { entryId: string; rank: number; likes: number; behind: number | null; asksLeft: number } | null
  eligibility: { verified: boolean; followers: number; canEnter: boolean; canLike: boolean; missing: string | null } | null
  rules: { minFollowers: number; maxAsks: number; minTrackEntries: number }
}

const GREEN = '#16A34A'
interface Candidate { id: string; name: string; cityName: string | null }

export default function Contests() {
  const [type, setType] = useState<string | null>(null)
  const [track, setTrack] = useState<string | null>(null)
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [asking, setAsking] = useState(false)
  const [liking, setLiking] = useState<string | null>(null)
  const [picker, setPicker] = useState<{ people: Candidate[] | null; picked: string[] } | null>(null)

  const load = useCallback(async (ty: string | null, tr: string | null) => {
    try {
      const p = new URLSearchParams()
      if (ty) p.set('type', ty)
      if (tr) p.set('track', tr)
      setData(await api<Data>(`/api/contests?${p.toString()}`))
      setError(null)
    } catch (e) { setError((e as Error).message) } finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load(type, track) }, [load, type, track]))

  // WhatsApp: the dentist's own number, so no limit (Ashish, 5 Dec 2026).
  const share = async () => {
    if (!data?.me) return
    try {
      const r = await send<{ url: string }>(`/api/contests/entries/${data.me.entryId}/share`)
      await Linking.openURL(r.url)
    } catch (e) { Alert.alert('Share on WhatsApp', (e as Error).message) }
  }

  // Inside DentistIn: pick up to 5 colleagues per entry; each gets an alert.
  const openPicker = async () => {
    if (!data?.me) return
    setPicker({ people: null, picked: [] })
    try {
      const r = await api<{ asksLeft: number; candidates: Candidate[] }>(`/api/contests/entries/${data.me.entryId}/ask`)
      setPicker({ people: r.candidates, picked: [] })
      setData(d => d && d.me ? { ...d, me: { ...d.me, asksLeft: r.asksLeft } } : d)
    } catch (e) { setPicker(null); Alert.alert('Ask colleagues', (e as Error).message) }
  }
  const togglePick = (id: string) => setPicker(p => {
    if (!p) return p
    const left = data?.me?.asksLeft ?? 0
    return { ...p, picked: p.picked.includes(id) ? p.picked.filter(x => x !== id) : p.picked.length >= left ? p.picked : [...p.picked, id] }
  })
  const sendAsks = async () => {
    if (!data?.me || !picker?.picked.length) return
    setAsking(true)
    try {
      const r = await send<{ sent: number; asksLeft: number }>(`/api/contests/entries/${data.me.entryId}/ask`, { dentistIds: picker.picked })
      setData(d => d && d.me ? { ...d, me: { ...d.me, asksLeft: r.asksLeft } } : d)
      setPicker(null)
      Alert.alert('Ask colleagues', `Asked ${r.sent} ${r.sent === 1 ? 'colleague' : 'colleagues'} in DentistIn.`)
    } catch (e) { Alert.alert('Ask colleagues', (e as Error).message) } finally { setAsking(false) }
  }

  const like = async (r: Row) => {
    setLiking(r.entryId)
    try {
      const res = await send<{ liked: boolean }>(`/api/contests/entries/${r.entryId}/like`)
      setData(d => d && { ...d, rows: d.rows.map(x => x.entryId === r.entryId ? { ...x, liked: res.liked, likes: x.likes + (res.liked ? 1 : -1) } : x) })
    } catch (e) { Alert.alert('Like', (e as Error).message) } finally { setLiking(null) }
  }

  const c = data?.contest
  const trackName = data?.tracks.find(t => t.key === data.track)?.label || 'All India'

  const header = data && data.enabled && c ? (
    <View style={{ gap: 12, marginBottom: 6 }}>
      <View style={st.hero}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={st.heroTitle}>{data.type?.name} · {c.label}</Text>
          <Text style={st.heroPill}>{c.likesOpen ? `${c.daysLeft} ${c.daysLeft === 1 ? 'day' : 'days'} left` : 'Checking results'}</Text>
        </View>
        {data.me ? (
          <View style={st.meCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={st.hint}>Your rank in {trackName}</Text>
              <Text style={st.hint}>{data.me.likes} verified likes</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
              <Text style={st.rank}>#{data.me.rank}</Text>
              <Text style={{ fontSize: 14, color: C.body }}>of {data.total} entries</Text>
            </View>
            <Text style={st.gap}>{data.me.behind === null ? 'You are leading. Keep sharing.' : `${data.me.behind} ${data.me.behind === 1 ? 'like' : 'likes'} behind #${data.me.rank - 1}.`}</Text>
            {c.likesOpen && (
              <>
                <Pressable onPress={() => { tap(); share() }} style={st.ask} accessibilityRole="button">
                  <Ionicons name="logo-whatsapp" size={18} color="#fff" />
                  <Text style={st.askText}>Share On WhatsApp</Text>
                </Pressable>
                <Button kind="ghost" label={data.me.asksLeft > 0 ? `Ask Colleagues In DentistIn · ${data.me.asksLeft} Left` : 'All 5 In-App Asks Used'} disabled={data.me.asksLeft <= 0} onPress={() => (picker ? setPicker(null) : openPicker())} />
                {picker ? (
                  <View style={{ gap: 6 }}>
                    {picker.people === null ? <Skeleton style={{ height: 44, borderRadius: 10 }} />
                      : picker.people.length === 0 ? <Text style={st.hint}>No verified colleagues to ask yet. Follow colleagues, or share on WhatsApp.</Text>
                      : (
                        <>
                          <Text style={st.hint}>Pick up to {data.me.asksLeft}. They get a DentistIn alert.</Text>
                          {picker.people.slice(0, 30).map(p => {
                            const on = picker.picked.includes(p.id)
                            return (
                              <Pressable key={p.id} onPress={() => { tap(); togglePick(p.id) }} style={st.pick} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                                <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? C.tealDark : C.faint} />
                                <Text style={{ flex: 1, fontSize: 14.5, color: C.ink }} numberOfLines={1}>{p.name}{p.cityName ? ` · ${p.cityName}` : ''}</Text>
                              </Pressable>
                            )
                          })}
                          <Button label={picker.picked.length ? `Send To ${picker.picked.length} ${picker.picked.length === 1 ? 'Colleague' : 'Colleagues'}` : 'Pick Colleagues'} busy={asking} disabled={!picker.picked.length} onPress={sendAsks} />
                        </>
                      )}
                  </View>
                ) : null}
              </>
            )}
          </View>
        ) : c.entriesOpen ? (
          <View style={st.meCard}>
            {data.eligibility && !data.eligibility.canEnter ? (
              <Text style={{ fontSize: 14, color: C.body, lineHeight: 20 }}>{data.eligibility.missing}</Text>
            ) : (
              <Text style={{ fontSize: 14, color: C.body, lineHeight: 20 }}>Enter one of this month’s cases or photos. Most likes from verified dentists wins.</Text>
            )}
            <Button label={data.eligibility?.verified === false ? 'Get Verified' : 'Enter This Month'} onPress={() => { if (data.eligibility?.verified === false) Linking.openURL(webUrl('/verify?next=/contests')).catch(() => {}); else router.push({ pathname: '/contest-enter', params: { type: data.type?.slug || '' } }) }} />
          </View>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
        {data.types.map(t => <Chip key={t.slug} label={t.name} on={t.slug === data.type?.slug} onPress={() => { setType(t.slug); setTrack(null) }} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
        {data.tracks.map(t => <Chip key={t.key} label={t.label} on={t.key === data.track} onPress={() => setTrack(t.key)} />)}
      </ScrollView>
    </View>
  ) : null

  const footer = data && data.enabled && c ? (
    <View style={{ gap: 10, marginTop: 6 }}>
      <Text style={st.hint}>Verified likes only · {data.total} {data.total === 1 ? 'entry' : 'entries'}{data.awarded ? '' : ` · Awarded once this list has ${data.rules.minTrackEntries} entries`}</Text>
      <Card style={{ gap: 6, backgroundColor: '#F0F7FD' }}>
        <Text style={st.rulesTitle}>How Winners Are Picked</Text>
        <Text style={st.rule}>No judges. Most likes from dentists with the verification badge wins. Students count too.</Text>
        <Text style={st.rule}>To enter: the verification badge and {data.rules.minFollowers} followers.</Text>
        <Text style={st.rule}>Share your entry on WhatsApp as often as you like. Inside DentistIn you can ask up to {data.rules.maxAsks} colleagues per entry each month.</Text>
        <Text style={st.rule}>One like per dentist per entry, none on your own. A tie goes to the entry that got there first.</Text>
        {data.type?.reward_text ? <Text style={st.rule}>{data.type.reward_text}</Text> : null}
      </Card>
      <View style={st.privacy}>
        <Ionicons name="lock-closed-outline" size={16} color={C.mute} />
        <Text style={[st.hint, { flex: 1 }]}>Others see only name, city, entry and like count. Who liked, follower lists and contact details stay private.</Text>
      </View>
    </View>
  ) : null

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Contests" />
      {error && !data ? (
        <View style={{ padding: 14 }}><Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={() => load(type, track)} /></Card></View>
      ) : !data ? (
        <View style={{ padding: 14, gap: 10 }}>{[0, 1, 2, 3, 4].map(i => <Skeleton key={i} style={{ height: 72, borderRadius: 14 }} />)}</View>
      ) : !data.enabled ? (
        <View style={{ padding: 14 }}><Card><Text style={{ color: C.body, fontSize: 15, lineHeight: 22 }}>Contests open soon: Case of the Month and Dental Photo of the Month, for verified dentists across India.</Text></Card></View>
      ) : (
        <FlatList
          data={data.rows}
          keyExtractor={r => r.entryId}
          contentContainerStyle={{ padding: 14, paddingBottom: 40, gap: 8 }}
          ListHeaderComponent={header}
          ListFooterComponent={footer}
          ListEmptyComponent={<Card><Text style={{ color: C.body }}>No entries in this list yet. Be the first.</Text></Card>}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(type, track) }} colors={[C.tealDark]} />}
          renderItem={({ item: r }) => (
            <Pressable onPress={() => { if (r.caseId) { tap(); router.push(`/case/${r.caseId}`) } }} style={[st.row, r.mine && st.rowMine]} accessibilityLabel={`Rank ${r.rank}, ${r.title}, ${r.likes} likes`}>
              <Text style={[st.rowRank, r.rank <= 3 && { color: '#9A6700' }]}>{r.rank}</Text>
              {r.photo ? <Image source={{ uri: r.photo }} style={st.thumb} /> : <View style={st.thumb} />}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.rowTitle} numberOfLines={1}>{r.title}</Text>
                <Text style={st.hint} numberOfLines={1}>{r.mine ? 'You' : r.name}{r.cityName ? ` · ${r.cityName}` : ''}</Text>
              </View>
              <View style={{ alignItems: 'flex-end', minWidth: 52 }}>
                <Text style={st.rowLikes}>{r.likes}</Text>
                <Text style={st.hint}>{r.gap === null ? 'Leader' : `-${r.gap}`}</Text>
              </View>
              {!r.mine && c?.likesOpen && data.eligibility?.canLike ? (
                <Pressable onPress={() => { tap(); like(r) }} disabled={liking === r.entryId} hitSlop={8} style={st.likeBtn} accessibilityLabel={r.liked ? 'Unlike' : 'Like'} accessibilityState={{ selected: r.liked }}>
                  <Ionicons name={r.liked ? 'heart' : 'heart-outline'} size={22} color={r.liked ? C.red : C.mute} />
                </Pressable>
              ) : null}
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  hero: { backgroundColor: C.teal, borderRadius: 16, padding: 14, gap: 10 },
  heroTitle: { color: '#fff', fontSize: 16, fontWeight: '800', flex: 1 },
  heroPill: { color: '#fff', fontSize: 13, backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  meCard: { backgroundColor: '#fff', borderRadius: 14, padding: 14, gap: 8 },
  rank: { fontSize: 40, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  gap: { fontSize: 14, fontWeight: '700', color: '#15803D' },
  ask: { minHeight: 46, borderRadius: 10, backgroundColor: GREEN, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  askText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  chips: { gap: 8, paddingRight: 8 },
  hint: { fontSize: 13, color: C.mute },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 10 },
  rowMine: { borderColor: GREEN, borderWidth: 2, backgroundColor: '#ECFDF3' },
  rowRank: { width: 26, fontSize: 16, fontWeight: '800', color: C.body },
  thumb: { width: 48, height: 48, borderRadius: 8, backgroundColor: C.line },
  rowTitle: { fontSize: 14.5, fontWeight: '700', color: C.ink },
  rowLikes: { fontSize: 16, fontWeight: '800', color: C.ink },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  likeBtn: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  rulesTitle: { fontSize: 15, fontWeight: '800', color: C.ink },
  rule: { fontSize: 13.5, color: C.body, lineHeight: 19 },
  privacy: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', paddingHorizontal: 2 },
})
