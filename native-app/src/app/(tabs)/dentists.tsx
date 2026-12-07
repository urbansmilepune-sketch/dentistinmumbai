// Dentists (App Home v2, 3 Dec 2026, approved mockup app-home-feed/mockup.html):
// everyone on dentistIN, so a dentist can see who else is here and follow
// them. Search by name or clinic, pick a city (or All India) and a specialty.
// Groups come from GET /api/app/dentists: Active this week, Near you,
// Followed by people you follow, New, then everyone. Real activity only.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Pressable, RefreshControl, ScrollView, SectionList, Share, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, Button, Chip, Skeleton, tap } from '../../components/ui'
import { api, send } from '../../lib/api'
import { webUrl } from '../../lib/config'
import { openDentist } from '../../lib/links'
import { SPECIALTIES } from '../../lib/specialties'
import { patchFollowing, useHome } from '../../lib/useHome'
import { MeButton } from '../../components/MeButton'
import { C } from '../../lib/theme'
import type { DentistListItem, DentistsResponse } from '../../lib/types'

function Person({ d, onFollow }: { d: DentistListItem; onFollow: (d: DentistListItem) => void }) {
  return (
    <Pressable style={st.row} onPress={() => { tap(); openDentist(d.slug) }} android_ripple={{ color: 'rgba(0,0,0,0.04)' }}>
      <Avatar name={d.name} photo={d.photo} size={48} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={st.name} numberOfLines={1}>{d.name}</Text>
          {d.verified && <Ionicons name="checkmark-circle" size={15} color={C.tealDark} accessibilityLabel="Registration checked" />}
        </View>
        {!!d.line && <Text style={st.sub} numberOfLines={1}>{d.line}</Text>}
        {!!d.sub && <Text style={st.sub} numberOfLines={1}>{d.sub}</Text>}
      </View>
      <Pressable onPress={() => { tap(); onFollow(d) }} style={[st.follow, d.following && st.followOn]} accessibilityRole="button" accessibilityLabel={d.following ? `Unfollow ${d.name}` : `Follow ${d.name}`}>
        <Text style={[st.followText, d.following && { color: C.mute }]}>{d.following ? 'Following' : 'Follow'}</Text>
      </Pressable>
    </Pressable>
  )
}

export default function Dentists() {
  const home = useHome().data
  const staff = !!home?.staff
  useEffect(() => { if (staff) router.navigate('/clinic') }, [staff])
  const myCity = home?.me.citySlug ?? null
  const [scope, setScope] = useState<'city' | 'all'>('city')
  const [spec, setSpec] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [data, setData] = useState<DentistsResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const seq = useRef(0)
  // Home's search bar opens this tab ready to type (7 Dec 2026).
  const inputRef = useRef<TextInput>(null)
  const { focus } = useLocalSearchParams<{ focus?: string }>()
  useEffect(() => {
    if (focus !== '1') return
    setTimeout(() => { inputRef.current?.focus(); router.setParams({ focus: undefined }) }, 300)
  }, [focus])

  const load = useCallback(async (query: string) => {
    const n = ++seq.current
    setLoading(true)
    setError(null)
    const p = new URLSearchParams()
    if (query.trim().length >= 2) p.set('q', query.trim())
    p.set('city', scope === 'all' ? 'all' : myCity || '')
    if (spec) p.set('spec', spec)
    try {
      const r = await api<DentistsResponse>(`/api/app/dentists?${p.toString()}`)
      if (n === seq.current) setData(r)
    } catch (e) {
      if (n === seq.current) setError((e as Error).message)
    } finally {
      if (n === seq.current) setLoading(false)
    }
  }, [scope, spec, myCity])

  // Search waits for a short pause in typing.
  useEffect(() => {
    const t = setTimeout(() => load(q), q ? 350 : 0)
    return () => clearTimeout(t)
  }, [q, load])

  const toggleFollow = useCallback(async (d: DentistListItem) => {
    const flip = (on: boolean) => setData(cur => cur && ({ ...cur, sections: cur.sections.map(s => ({ ...s, items: s.items.map(x => (x.id === d.id ? { ...x, following: on } : x)) })) }))
    flip(!d.following)
    try {
      const r = await send<{ following: boolean }>(`/api/professional/${d.slug}/follow`)
      flip(r.following)
      patchFollowing(d.id, r.following)
    } catch (e) {
      flip(d.following)
      Alert.alert('Could not follow', (e as Error).message)
    }
  }, [])

  const sections = (data?.sections ?? []).map(s => ({ key: s.key, title: s.title, data: s.items }))
  const cityLabel = home?.me.cityName || 'My city'

  const header = (
    <View style={{ backgroundColor: '#fff', paddingBottom: 10 }}>
      {data && (
        <Text style={st.count}>
          <Text style={{ fontWeight: '700', color: C.ink }}>{data.total} {data.total === 1 ? 'dentist' : 'dentists'}</Text>
          {data.cityName ? ` in ${data.cityName}` : ' across India'} on dentistIN{data.active ? ` · ${data.active} active this week` : ''}
        </Text>
      )}
    </View>
  )

  const footer = data ? (
    <View style={st.invite}>
      <Text style={st.inviteTitle}>Colleague not here yet?</Text>
      <Text style={st.inviteSub}>Invite them on WhatsApp. It takes a minute to join.</Text>
      <Button label="Invite a Colleague" onPress={() => Share.share({ message: `I'm on dentistIN, where dentists across India share cases, lab tips and product advice. Join me: ${webUrl('/claim')}` }).catch(() => {})} />
    </View>
  ) : null

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <View style={st.top}>
        {staff ? null : <MeButton size={34} />}
        <View style={st.search}>
          <Ionicons name="search" size={17} color={C.mute} />
          <TextInput ref={inputRef} value={q} onChangeText={setQ} placeholder="Name or clinic" placeholderTextColor={C.faint} style={st.input} returnKeyType="search" autoCorrect={false} />
          {!!q && <Pressable hitSlop={8} onPress={() => setQ('')} accessibilityLabel="Clear search"><Ionicons name="close-circle" size={18} color={C.faint} /></Pressable>}
        </View>
        {/* Dentist jobs (4 Dec 2026, job-posts/mockup.html screen 4). */}
        {staff ? null : (
          <Pressable onPress={() => { tap(); router.push('/jobs') }} style={st.jobsBtn} accessibilityLabel="Jobs" hitSlop={4}>
            <Ionicons name="briefcase-outline" size={18} color={C.tealDark} />
            <Text style={st.jobsText}>Jobs</Text>
          </Pressable>
        )}
      </View>
      <View style={{ backgroundColor: '#fff' }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
          {myCity ? <Chip label={cityLabel} on={scope === 'city'} onPress={() => setScope('city')} /> : null}
          <Chip label="All India" on={scope === 'all' || !myCity} onPress={() => setScope('all')} />
          <View style={st.sep} />
          {SPECIALTIES.filter(s => s.slug !== 'general').map(s => (
            <Chip key={s.slug} label={s.label} on={spec === s.slug} onPress={() => setSpec(cur => (cur === s.slug ? null : s.slug))} />
          ))}
        </ScrollView>
      </View>
      {!data && !error ? (
        <View style={{ padding: 16, gap: 14 }}>
          {[0, 1, 2, 3, 4].map(i => <Skeleton key={i} style={{ height: 52, borderRadius: 12 }} />)}
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(d, i) => `${d.id}-${i}`}
          renderItem={({ item }) => <Person d={item} onFollow={toggleFollow} />}
          renderSectionHeader={({ section }) => <Text style={st.secHead}>{section.title}</Text>}
          stickySectionHeadersEnabled={false}
          ListHeaderComponent={header}
          ListFooterComponent={footer}
          ListEmptyComponent={error ? <Text style={st.empty}>{error}</Text> : <Text style={st.empty}>{q ? `No dentist called “${q}” here. Try All India.` : 'No dentists here yet.'}</Text>}
          refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={() => load(q)} colors={[C.tealDark]} tintColor={C.tealDark} />}
          contentContainerStyle={{ paddingBottom: 28 }}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={12}
        />
      )}
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  jobsBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, minHeight: 40, borderRadius: 999, backgroundColor: '#EAF6FF' },
  jobsText: { fontSize: 14, fontWeight: '700', color: C.tealDark },
  top: { backgroundColor: '#fff', paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  search: { flex: 1, height: 42, borderRadius: 10, backgroundColor: C.bg, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  input: { flex: 1, fontSize: 16, color: C.ink, paddingVertical: 0 },
  chips: { gap: 8, paddingHorizontal: 12, paddingBottom: 10, alignItems: 'center' },
  sep: { width: StyleSheet.hairlineWidth, height: 22, backgroundColor: C.line, marginHorizontal: 2 },
  count: { fontSize: 13.5, color: C.body, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  secHead: { fontSize: 13.5, fontWeight: '700', color: C.body, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.bg },
  name: { fontSize: 15, fontWeight: '700', color: C.ink, flexShrink: 1 },
  sub: { fontSize: 12.5, color: C.mute, marginTop: 1 },
  follow: { minWidth: 92, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: C.tealDark, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  followOn: { borderColor: '#CBD5E1' },
  followText: { fontSize: 14, fontWeight: '700', color: C.tealDark },
  empty: { fontSize: 15, color: C.body, textAlign: 'center', padding: 28 },
  invite: { margin: 12, marginTop: 20, padding: 16, borderRadius: 16, backgroundColor: '#fff', gap: 8, alignItems: 'stretch' },
  inviteTitle: { fontSize: 16, fontWeight: '700', color: C.ink, textAlign: 'center' },
  inviteSub: { fontSize: 13.5, color: C.mute, textAlign: 'center', marginBottom: 4 },
})
