// A dentist's profile inside the app (4 Dec 2026). Before this, tapping a
// name opened the website. GET /api/app/dentists/<slug>.
import { useCallback, useState } from 'react'
import { Alert, Linking, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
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
  /** What Others See (4 Dec 2026). Missing from older website builds. */
  showCounts?: boolean
  messageNote?: string | null
  hidden?: { cases: boolean; posts: boolean }
  posts?: Array<{ id: string; body: string; topic: string | null; replies: number; createdAt: string }>
  /** You blocked this dentist: only name and an Unblock button show. */
  blockedByMe?: boolean
  /** Missing from website builds before 4 Dec 2026. */
  details?: {
    clinic: string | null; area: string | null; experience: number | null; degree: string | null
    specialties: string[]; languages: string[]; college: string | null
    openToWork: { roles: string[]; place: string | null } | null; memberSince: string | null
    timings?: string[]; fee?: number | null; phone?: string | null
  }
  /** Fuller profile, same sections as the website (7 Dec 2026). Missing from older website builds. */
  more?: More
}

interface Person { name: string; slug: string | null; photo: string | null }
interface More {
  trust: Array<{ n: number; label: string }>
  badges: Array<{ label: string; sub: string; bg: string; color: string }>
  communities: Array<{ slug: string; name: string; role: string; members: number }>
  thanks: Array<{ id: string; note: string; at: string; from: Person }>
  trained: Array<Person & { id: string; note: string | null }>
  teachers: Array<Person & { id: string }>
  doesMost: Array<{ label: string; count: number }>
  articles: Array<{ title: string; url: string }>
  publications: string | null
  hospitalAffiliations: string | null
  /** Tag Colleagues (9 Dec 2026): cases and posts colleagues tagged them in. */
  tagged?: Array<{ tagId: string; kind: 'case' | 'post'; id: string; title: string; by: string; pending: boolean; hidden: boolean }>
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

  // Block / Unblock (4 Dec 2026). Blocking hides their cases, posts and
  // replies from you, stops messages and following both ways. They aren't told.
  function block() {
    if (!data) return
    Alert.alert(`Block ${data.name}?`, 'You won’t see their cases, posts or replies, and you can’t message each other. They aren’t told. You can unblock them anytime.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: async () => {
        try { await send('/api/dentist-blocks', { dentistId: data.id }); patchFollowing(data.id, false); tap(); load() }
        catch (e) { Alert.alert('Could not block', (e as Error).message) }
      } },
    ])
  }
  async function unblock() {
    if (!data) return
    setBusy(true)
    try { await send('/api/dentist-blocks', { dentistId: data.id }, 'DELETE'); tap(); await load() }
    catch (e) { Alert.alert('Could not unblock', (e as Error).message) }
    finally { setBusy(false) }
  }
  function more() {
    if (!data) return
    Alert.alert(data.name, undefined, [
      { text: 'Share Profile', onPress: () => Share.share({ message: `${data.name} on dentistIN: ${data.webUrl}` }).catch(() => {}) },
      data.blockedByMe ? { text: 'Unblock', onPress: unblock } : { text: 'Block', style: 'destructive', onPress: block },
      { text: 'Cancel', style: 'cancel' },
    ])
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title={data?.name || 'Profile'} right={!data ? undefined : data.self
        ? <BarIcon name="share-social-outline" label="Share Profile" onPress={() => Share.share({ message: `${data.name} on dentistIN: ${data.webUrl}` }).catch(() => {})} />
        : <BarIcon name="ellipsis-vertical" label="More: Share, Block" onPress={more} />} />
      <ScrollView contentContainerStyle={{ paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}>
        {error && !data ? (
          <Card style={{ gap: 10, margin: 12 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
        ) : !data ? (
          <View style={{ padding: 12, gap: 12 }}><Skeleton style={{ height: 200, borderRadius: R.card }} /><Skeleton style={{ height: 120, borderRadius: R.card }} /></View>
        ) : data.blockedByMe ? (
          <View style={st.head}>
            <Avatar name={data.name} photo={null} size={76} />
            <Text style={st.name}>{data.name}</Text>
            <Text style={[st.line, { marginTop: 8 }]}>You blocked this dentist. You don’t see their cases, posts or replies, and you can’t message each other.</Text>
            <Button label="Unblock" kind="ghost" style={{ marginTop: 14, alignSelf: 'stretch' }} disabled={busy} onPress={unblock} />
          </View>
        ) : (
          <>
            <View style={st.head}>
              <Avatar name={data.name} photo={data.photo} size={76} />
              <Text style={st.name}>{data.name}</Text>
              <Text style={st.line}>{[data.line, data.city].filter(Boolean).join(' · ')}</Text>
              {data.student ? <Text style={st.student}>Student</Text> : data.verified ? <Text style={st.verified}>Registration Checked ✓</Text> : null}
              {data.showCounts === false ? null : (
                <View style={st.stats}>
                  <Stat n={data.stats.cases} l="Cases" />
                  <Stat n={data.stats.followers} l="Followers" />
                  <Stat n={data.stats.following} l="Following" />
                  <Stat n={data.stats.helpful} l="Helpful" />
                </View>
              )}
              {data.self ? (
                <Pressable style={st.selfNote} onPress={() => { tap(); router.push('/what-others-see') }} accessibilityRole="button">
                  <Ionicons name="eye-outline" size={16} color={C.tealDark} />
                  <Text style={st.selfNoteText}>This is how colleagues see you. Change it in What Others See.</Text>
                </Pressable>
              ) : (
                <>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 14, alignSelf: 'stretch' }}>
                    <Button label={data.following ? 'Following' : 'Follow'} kind={data.following ? 'ghost' : 'primary'} style={{ flex: 1 }} disabled={busy} onPress={follow} />
                    {data.canMessage ? <Button label="Message" kind="ghost" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: 'new', to: data.slug } })} /> : null}
                    {data.details?.phone ? <Button label="Call" kind="ghost" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${data.details?.phone}`).catch(() => {})} /> : null}
                  </View>
                  {data.messageNote ? <Text style={[st.sub, { marginTop: 8 }]}>{data.messageNote}</Text> : null}
                </>
              )}
            </View>
            <View style={{ padding: 12, gap: 12 }}>
              <About data={data} />
              {data.more ? <MoreSections m={data.more} self={data.self} student={data.student} /> : null}
              <Text style={st.section}>Cases</Text>
              {data.cases.length === 0 ? <Card><Text style={{ color: C.body }}>{data.hidden?.cases ? 'Cases are hidden.' : 'No cases shared yet.'}</Text></Card> : data.cases.map(c => (
                <Pressable key={c.id} style={st.case} onPress={() => { tap(); router.push({ pathname: '/case/[id]', params: { id: c.id } }) }}>
                  {c.photo ? <Image source={{ uri: c.photo }} style={st.thumb} contentFit="cover" /> : <View style={[st.thumb, { backgroundColor: C.bg }]} />}
                  <View style={{ flex: 1 }}>
                    <Text style={st.caseTitle} numberOfLines={2}>{c.title}</Text>
                    <Text style={st.sub} numberOfLines={1}>{[c.specialty, timeAgo(c.createdAt), c.replies ? `${c.replies} ${c.replies === 1 ? 'reply' : 'replies'}` : null].filter(Boolean).join(' · ')}</Text>
                  </View>
                </Pressable>
              ))}
              {data.posts ? <Text style={st.section}>Posts</Text> : null}
              {!data.posts ? null : data.posts.length === 0 ? <Card><Text style={{ color: C.body }}>{data.hidden?.posts ? 'Posts are hidden.' : 'No posts yet.'}</Text></Card> : data.posts.map(p => (
                <Pressable key={p.id} style={st.case} onPress={() => { tap(); router.push({ pathname: '/post-view/[id]', params: { id: p.id } }) }}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.caseTitle} numberOfLines={2}>{p.body}</Text>
                    <Text style={st.sub} numberOfLines={1}>{[p.topic, timeAgo(p.createdAt), p.replies ? `${p.replies} ${p.replies === 1 ? 'reply' : 'replies'}` : null].filter(Boolean).join(' · ')}</Text>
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

function Info({ icon, children }: { icon: keyof typeof Ionicons.glyphMap; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
      <Ionicons name={icon} size={18} color={C.mute} style={{ marginTop: 1 }} />
      <Text style={[st.body, { flex: 1 }]}>{children}</Text>
    </View>
  )
}

/** Clinic, experience, qualifications, specialties, languages, bio and skills. */
function About({ data }: { data: Profile }) {
  const d = data.details
  const since = d?.memberSince ? new Date(d.memberSince).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : null
  const qual = d?.degree || data.qualifications
  const rows = [
    d?.clinic ? <Info key="c" icon="business-outline">{[d.clinic, d.area].filter(Boolean).join(', ')}</Info> : null,
    d?.college ? <Info key="col" icon="school-outline">{d.college}</Info> : null,
    d?.experience ? <Info key="e" icon="briefcase-outline">{d.experience} {d.experience === 1 ? 'year' : 'years'} in practice</Info> : null,
    qual ? <Info key="q" icon="ribbon-outline">{qual}</Info> : null,
    d?.timings?.length ? <Info key="t" icon="time-outline">{d.timings.join('\n')}</Info> : null,
    d?.fee ? <Info key="f" icon="cash-outline">Consultation ₹{d.fee.toLocaleString('en-IN')}</Info> : null,
    d?.phone ? <Info key="p" icon="call-outline">{prettyPhone(d.phone)}</Info> : null,
    d?.languages.length ? <Info key="l" icon="chatbubbles-outline">Speaks {d.languages.join(', ')}</Info> : null,
    d?.openToWork ? <Info key="w" icon="hand-right-outline">Open to work{d.openToWork.roles.length ? `: ${d.openToWork.roles.join(', ')}` : ''}{d.openToWork.place ? ` · ${d.openToWork.place}` : ''}</Info> : null,
    since ? <Info key="s" icon="calendar-outline">On dentistIN since {since}</Info> : null,
  ].filter(Boolean)
  const chips = [...(d?.specialties ?? []), ...data.skills.filter(s => !(d?.specialties ?? []).includes(s))].slice(0, 8)
  return (
    <Card style={{ gap: 10 }}>
      <Text style={st.h}>About</Text>
      {data.bio ? <Text style={st.body}>{data.bio}</Text> : null}
      {rows}
      {chips.length ? <View style={st.wrap}>{chips.map(s => <Text key={s} style={st.skill}>{s}</Text>)}</View> : null}
      {!data.bio && !rows.length && !chips.length ? <Text style={st.sub}>{data.self ? 'Add your details in Edit Profile so colleagues know you.' : 'No details added yet.'}</Text> : null}
    </Card>
  )
}

function PersonRow({ p, note }: { p: Person; note?: string | null }) {
  return (
    <Pressable disabled={!p.slug} onPress={() => { if (p.slug) { tap(); router.push({ pathname: '/dentist/[slug]', params: { slug: p.slug } }) } }} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
      <Avatar name={p.name} photo={p.photo} size={34} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 14.5, fontWeight: '700', color: C.ink }}>{p.name}</Text>
        {note ? <Text style={st.body}>“{note}”</Text> : null}
      </View>
    </Pressable>
  )
}

/** Trust numbers, badges, communities, thank-you notes, teachers, what they do most, articles, publications. */
function MoreSections({ m, self, student }: { m: More; self: boolean; student: boolean }) {
  return (
    <>
      {m.trust.length ? (
        <Card style={{ gap: 8 }}>
          <Text style={st.h}>{student ? 'Activity on dentistIN' : 'Why Other Dentists Trust Them'}</Text>
          {m.trust.map(x => <Text key={x.label} style={st.body}><Text style={{ fontWeight: '800', color: C.tealDark }}>{x.n}</Text> {x.label}</Text>)}
        </Card>
      ) : null}
      {m.badges.length ? (
        <Card style={{ gap: 8 }}>
          <Text style={st.h}>Earned on dentistIN</Text>
          {m.badges.map(b => (
            <View key={b.label} style={{ backgroundColor: b.bg, borderRadius: 10, padding: 10 }}>
              <Text style={{ fontWeight: '800', color: b.color, fontSize: 14 }}>{b.label}</Text>
              <Text style={{ color: b.color, fontSize: 12.5 }}>{b.sub}</Text>
            </View>
          ))}
        </Card>
      ) : null}
      {m.communities.length ? (
        <Card style={{ gap: 8 }}>
          <Text style={st.h}>Communities</Text>
          {m.communities.map(c => (
            <Pressable key={c.slug} onPress={() => { tap(); router.push({ pathname: '/community/[slug]', params: { slug: c.slug } }) }}>
              <Text style={{ fontSize: 14.5, fontWeight: '700', color: C.ink }}>{c.role}, {c.name}</Text>
              <Text style={st.sub}>A community of {c.members} {c.members === 1 ? 'dentist' : 'dentists'}</Text>
            </Pressable>
          ))}
        </Card>
      ) : null}
      {m.thanks.length || self ? (
        <Card style={{ gap: 10, backgroundColor: '#FFFBEB' }}>
          <Text style={st.h}>Thank-You Notes from Colleagues</Text>
          {m.thanks.length === 0 ? <Text style={st.sub}>No notes yet. When your reply helps a colleague, they can tap Say Thanks and their note shows here.</Text>
            : m.thanks.map(t => <PersonRow key={t.id} p={t.from} note={t.note} />)}
        </Card>
      ) : null}
      {m.trained.length ? (
        <Card style={{ gap: 10 }}>
          <Text style={st.h}>{self ? 'Dentists You Trained' : 'Dentists They Trained'}</Text>
          {m.trained.map(t => <PersonRow key={t.id} p={t} note={t.note} />)}
        </Card>
      ) : null}
      {m.teachers.length || self ? (
        <Card style={{ gap: 10 }}>
          <Text style={st.h}>{self ? 'Teachers Who Trained You' : 'Trained By'}</Text>
          {m.teachers.map(t => <PersonRow key={t.id} p={t} />)}
          {self ? <Button label={m.teachers.length ? 'Edit My Teachers' : 'Tag a Teacher Who Trained You'} kind="ghost" onPress={() => router.push('/batch')} /> : null}
        </Card>
      ) : null}
      {m.tagged?.length || self ? (
        <Card style={{ gap: 10 }}>
          <Text style={st.h}>Tagged</Text>
          {!m.tagged?.length ? <Text style={st.sub}>When a colleague tags you in a case or post, it shows here.</Text>
            : m.tagged.map(t => (
              <Pressable key={t.tagId} onPress={() => { tap(); router.push(t.kind === 'case' ? { pathname: '/case/[id]', params: { id: t.id } } : { pathname: '/post-view/[id]', params: { id: t.id } }) }}>
                <Text style={{ fontSize: 14.5, fontWeight: '700', color: C.ink }}>{t.title}</Text>
                <Text style={st.sub}>{t.kind === 'case' ? 'Case' : 'Post'} by {t.by}{self && t.pending ? ' · Waiting for your OK' : self && t.hidden ? ' · Hidden from your profile' : ''}</Text>
              </Pressable>
            ))}
          {self ? <Button label="Tag Settings" kind="ghost" onPress={() => router.push('/tag-settings' as never)} /> : null}
        </Card>
      ) : null}
      {m.doesMost.length ? (
        <Card style={{ gap: 6 }}>
          <Text style={st.h}>{student ? 'What They Share Most' : 'What They Do Most'}</Text>
          {m.doesMost.map(x => (
            <View key={x.label} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={[st.body, { fontWeight: '600' }]}>{x.label}</Text>
              <Text style={st.sub}>{x.count} {x.count === 1 ? 'case' : 'cases'}</Text>
            </View>
          ))}
        </Card>
      ) : null}
      {m.articles.length ? (
        <Card style={{ gap: 8 }}>
          <Text style={st.h}>Articles for Patients</Text>
          {m.articles.map(a => <Text key={a.url} style={[st.body, { color: C.tealDark, fontWeight: '700' }]} onPress={() => Linking.openURL(a.url).catch(() => {})}>{a.title}</Text>)}
        </Card>
      ) : null}
      {m.publications ? <Card style={{ gap: 6 }}><Text style={st.h}>Courses, Talks and Publications</Text><Text style={st.body}>{m.publications}</Text></Card> : null}
      {m.hospitalAffiliations ? <Card style={{ gap: 6 }}><Text style={st.h}>Hospital Affiliations</Text><Text style={st.body}>{m.hospitalAffiliations}</Text></Card> : null}
    </>
  )
}

/** "+919822012345" → "98220 12345". */
function prettyPhone(p: string): string {
  const d = p.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : p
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
  selfNote: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 14, alignSelf: 'stretch', backgroundColor: '#EAF6FF', borderRadius: 10, padding: 10 },
  selfNoteText: { flex: 1, fontSize: 13, color: C.tealDark, fontWeight: '600' },
})
