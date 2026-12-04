// A dentist's profile inside the app (4 Dec 2026). Before this, tapping a
// name opened the website. GET /api/app/dentists/<slug>.
import { useCallback, useState } from 'react'
import { Alert, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Image } from 'expo-image'
import { Avatar, Button, Card, Skeleton, tap } from '../../components/ui'
import { TopBar, BarIcon } from '../../components/TopBar'
import { timeAgo } from '../../components/FeedCard'
import { api, send } from '../../lib/api'
import { patchFollowing } from '../../lib/useHome'
import { C, R } from '../../lib/theme'

interface Profile {
  id: string; slug: string; name: string; photo: string | null; line: string; city: string | null
  student: boolean; verified: boolean; qualifications: string | null; bio: string | null; skills: string[]
  stats: { cases: number; followers: number; following: number; helpful: number }
  following: boolean; self: boolean; canMessage: boolean
  cases: Array<{ id: string; title: string; specialty: string | null; replies: number; likes: number; createdAt: string; photo: string | null }>
  webUrl: string
}

export default function DentistProfile() {
  const { slug } = useLocalSearchParams<{ slug: string }>()
  const [data, setData] = useState<Profile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { setData(await api<Profile>(`/api/app/dentists/${encodeURIComponent(String(slug))}`)); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [slug])
  useFocusEffect(useCallback(() => { load() }, [load]))

  async function follow() {
    if (!data) return
    const was = data.following
    setBusy(true)
    setData(d => d && { ...d, following: !was, stats: { ...d.stats, followers: d.stats.followers + (was ? -1 : 1) } })
    try {
      const r = await send<{ following: boolean }>(`/api/professional/${data.slug}/follow`)
      patchFollowing(data.id, r.following)
      tap()
    } catch (e) {
      setData(d => d && { ...d, following: was, stats: { ...d.stats, followers: d.stats.followers + (was ? 1 : -1) } })
      Alert.alert('Could not follow', (e as Error).message)
    } finally { setBusy(false) }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title={data?.name || 'Profile'} right={data ? <BarIcon name="share-social-outline" label="Share Profile" onPress={() => Share.share({ message: `${data.name} on DentistIn: ${data.webUrl}` }).catch(() => {})} /> : undefined} />
      <ScrollView contentContainerStyle={{ paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}>
        {error && !data ? (
          <Card style={{ gap: 10, margin: 12 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
        ) : !data ? (
          <View style={{ padding: 12, gap: 12 }}><Skeleton style={{ height: 200, borderRadius: R.card }} /><Skeleton style={{ height: 120, borderRadius: R.card }} /></View>
        ) : (
          <>
            <View style={st.head}>
              <Avatar name={data.name} photo={data.photo} size={76} />
              <Text style={st.name}>{data.name}</Text>
              <Text style={st.line}>{[data.line, data.city].filter(Boolean).join(' · ')}</Text>
              {data.student ? <Text style={st.student}>Student</Text> : data.verified ? <Text style={st.verified}>Registration Checked ✓</Text> : null}
              <View style={st.stats}>
                <Stat n={data.stats.cases} l="Cases" />
                <Stat n={data.stats.followers} l="Followers" />
                <Stat n={data.stats.following} l="Following" />
                <Stat n={data.stats.helpful} l="Helpful" />
              </View>
              {data.self ? null : (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 14, alignSelf: 'stretch' }}>
                  <Button label={data.following ? 'Following' : 'Follow'} kind={data.following ? 'ghost' : 'primary'} style={{ flex: 1 }} disabled={busy} onPress={follow} />
                  {data.canMessage ? <Button label="Message" kind="ghost" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: 'new', to: data.slug } })} /> : null}
                </View>
              )}
            </View>
            <View style={{ padding: 12, gap: 12 }}>
              {data.bio || data.skills.length || data.qualifications ? (
                <Card style={{ gap: 8 }}>
                  <Text style={st.h}>About</Text>
                  {data.qualifications ? <Text style={st.sub}>{data.qualifications}</Text> : null}
                  {data.bio ? <Text style={st.body}>{data.bio}</Text> : null}
                  {data.skills.length ? <View style={st.wrap}>{data.skills.map(s => <Text key={s} style={st.skill}>{s}</Text>)}</View> : null}
                </Card>
              ) : null}
              <Text style={st.section}>Cases</Text>
              {data.cases.length === 0 ? <Card><Text style={{ color: C.body }}>No cases shared yet.</Text></Card> : data.cases.map(c => (
                <Pressable key={c.id} style={st.case} onPress={() => { tap(); router.push({ pathname: '/case/[id]', params: { id: c.id } }) }}>
                  {c.photo ? <Image source={{ uri: c.photo }} style={st.thumb} contentFit="cover" /> : <View style={[st.thumb, { backgroundColor: C.bg }]} />}
                  <View style={{ flex: 1 }}>
                    <Text style={st.caseTitle} numberOfLines={2}>{c.title}</Text>
                    <Text style={st.sub} numberOfLines={1}>{[c.specialty, timeAgo(c.createdAt), c.replies ? `${c.replies} ${c.replies === 1 ? 'reply' : 'replies'}` : null].filter(Boolean).join(' · ')}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

function Stat({ n, l }: { n: number; l: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ fontSize: 18, fontWeight: '800', color: C.ink }}>{n}</Text>
      <Text style={{ fontSize: 12.5, color: C.mute }}>{l}</Text>
    </View>
  )
}

const st = StyleSheet.create({
  head: { backgroundColor: '#fff', alignItems: 'center', padding: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  name: { fontSize: 21, fontWeight: '800', color: C.ink, marginTop: 10, textAlign: 'center' },
  line: { fontSize: 14, color: C.mute, marginTop: 2, textAlign: 'center' },
  verified: { fontSize: 13, color: C.tealDark, fontWeight: '700', marginTop: 4 },
  student: { marginTop: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, backgroundColor: '#DBEAFE', color: '#1D4ED8', fontSize: 12, fontWeight: '700', overflow: 'hidden' },
  stats: { flexDirection: 'row', marginTop: 14, alignSelf: 'stretch' },
  h: { fontSize: 16, fontWeight: '800', color: C.ink },
  sub: { fontSize: 13, color: C.mute },
  body: { fontSize: 14.5, color: C.body, lineHeight: 21 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  skill: { fontSize: 12.5, fontWeight: '700', color: C.tealDark, backgroundColor: '#EAF6FF', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  section: { fontSize: 13, fontWeight: '800', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.4, paddingHorizontal: 4 },
  case: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: '#fff', borderRadius: R.card, padding: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  thumb: { width: 60, height: 60, borderRadius: 10 },
  caseTitle: { fontSize: 15, fontWeight: '700', color: C.ink },
})
