// Dentist jobs (4 Dec 2026, job-posts/mockup.html screen 4): open jobs, your
// city first. Your Open to Work status sits on top; My Jobs and Post a Job
// for clinics. Same data as dentistinindia.in/jobs.
import { useCallback, useState } from 'react'
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar, BarIcon } from '../components/TopBar'
import { JobRow } from '../components/JobRow'
import { api } from '../lib/api'
import { C, R } from '../lib/theme'
import type { Job, JobOptions } from '../lib/jobs'

interface Data {
  enabled: boolean; jobs: Job[]; cities: Array<{ slug: string; name: string; count: number }>; options: JobOptions
  myCity?: string | null; canPost?: boolean; postReason?: string | null
}
interface Otw { allowed: boolean; open: boolean; roles: string[]; place: string; visibility: string }

export default function Jobs() {
  const [city, setCity] = useState<string | null | undefined>(undefined) // undefined = not chosen yet (my city)
  const [role, setRole] = useState<string | null>(null)
  const [data, setData] = useState<Data | null>(null)
  const [otw, setOtw] = useState<Otw | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (c: string | null | undefined, r: string | null) => {
    try {
      const p = new URLSearchParams()
      if (r) p.set('role', r)
      // First load: no city filter, then default to my city if it has jobs.
      if (c) p.set('city', c)
      const [d, o] = await Promise.all([
        api<Data>(`/api/jobs?${p.toString()}`),
        api<Otw>('/api/me/open-to-work').catch(() => null),
      ])
      if (c === undefined && d.myCity && d.cities.some(x => x.slug === d.myCity)) {
        setCity(d.myCity)
        const mine = await api<Data>(`/api/jobs?${new URLSearchParams({ ...(r ? { role: r } : {}), city: d.myCity }).toString()}`)
        setData(mine)
      } else {
        if (c === undefined) setCity(null)
        setData(d)
      }
      setOtw(o)
      setError(null)
    } catch (e) { setError((e as Error).message) } finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load(city, role) }, [load, city, role]))

  const pickCity = (c: string | null) => { setCity(c); setData(d => d && { ...d, jobs: [] }) }
  const pickRole = (r: string | null) => { setRole(cur => (cur === r ? null : r)); setData(d => d && { ...d, jobs: [] }) }

  const header = (
    <View style={{ gap: 10, marginBottom: 4 }}>
      {otw?.allowed && (
        <Pressable onPress={() => { tap(); router.push('/otw-settings') }} style={[st.otw, otw.open && st.otwOn]}>
          <Ionicons name={otw.open ? 'checkmark-circle' : 'briefcase-outline'} size={22} color={otw.open ? '#15803D' : C.mute} />
          <View style={{ flex: 1 }}>
            <Text style={st.otwTitle}>{otw.open ? 'You’re Open to Work' : 'Looking for a job?'}</Text>
            <Text style={st.hint}>{otw.open ? `${otw.roles.join(', ') || 'Any role'}${otw.place ? ` · ${otw.place}` : ''} · ${otw.visibility === 'hidden' ? 'Hidden' : 'Clinic owners only'}` : 'Turn on Open to Work to get one alert a day for jobs near you.'}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.faint} />
        </Pressable>
      )}
    </View>
  )

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Jobs" right={<BarIcon name="briefcase-outline" label="My Jobs" onPress={() => router.push('/my-jobs')} />} />
      {/* Find a Job / Post a Job switch (Ashish, 10 Dec 2026, jobs-highlight screen 3).
          Post a Job opens the form, which explains if you have no clinic yet. */}
      <View style={st.segWrap}>
        <View style={st.seg}>
          <View style={[st.segBtn, st.segOn]} accessibilityRole="tab" accessibilityState={{ selected: true }}><Text style={[st.segText, { color: C.tealDark }]}>Find a Job</Text></View>
          <Pressable style={st.segBtn} accessibilityRole="tab" accessibilityState={{ selected: false }} onPress={() => { tap(); router.push('/job-new') }}>
            <Text style={[st.segText, { color: C.orange }]}>Post a Job</Text>
          </Pressable>
        </View>
      </View>
      <View style={{ backgroundColor: '#fff' }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
          <Chip label="All Cities" on={city === null} onPress={() => pickCity(null)} />
          {(data?.cities || []).map(c => <Chip key={c.slug} label={`${c.name} · ${c.count}`} on={city === c.slug} onPress={() => pickCity(c.slug)} />)}
          <View style={st.sep} />
          {(data?.options.roles || []).map(r => <Chip key={r.slug} label={r.label} on={role === r.slug} onPress={() => pickRole(r.slug)} />)}
        </ScrollView>
      </View>
      <FlatList
        data={data?.enabled ? data.jobs : []}
        keyExtractor={j => j.id}
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        ListHeaderComponent={data?.enabled ? header : null}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(city, role) }} colors={[C.tealDark]} tintColor={C.tealDark} />}
        ListEmptyComponent={
          error ? <Card style={{ gap: 10 }}><Text style={st.body}>{error}</Text><Button label="Try Again" kind="ghost" onPress={() => load(city, role)} /></Card>
            : !data ? <View style={{ gap: 8 }}>{[0, 1, 2].map(i => <Skeleton key={i} style={{ height: 120, borderRadius: R.card }} />)}</View>
            : !data.enabled ? <Card><Text style={st.body}>Dentist jobs open soon. Turn on Open to Work on your profile and we’ll tell you when one near you opens.</Text></Card>
            : <Card><Text style={st.body}>No open jobs here yet. Try All Cities, or turn on Open to Work and we’ll tell you when one opens.</Text></Card>
        }
        renderItem={({ item }) => <JobRow job={item} />}
        ListFooterComponent={data?.enabled && data.jobs.length ? <Text style={[st.hint, { textAlign: 'center', marginTop: 8 }]}>dentistIN never charges dentists to apply.</Text> : null}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  chips: { gap: 8, padding: 12, alignItems: 'center' },
  segWrap: { backgroundColor: '#fff', paddingHorizontal: 12, paddingTop: 10 },
  seg: { flexDirection: 'row', backgroundColor: C.line, borderRadius: 12, padding: 4 },
  segBtn: { flex: 1, minHeight: 42, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#fff', elevation: 1, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
  segText: { fontSize: 15, fontWeight: '800' },
  sep: { width: 1, height: 22, backgroundColor: C.line, marginHorizontal: 2 },
  body: { color: C.body, fontSize: 15, lineHeight: 21 },
  hint: { color: C.mute, fontSize: 13 },
  otw: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: R.card, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, padding: 14, minHeight: 64 },
  otwOn: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
  otwTitle: { fontSize: 15, fontWeight: '800', color: C.ink },
})
