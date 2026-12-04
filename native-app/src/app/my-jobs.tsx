// My Jobs (4 Dec 2026, job-posts/mockup.html screen 8): the clinic's own
// posts with new-applicant counts. Tap one for Applicants.
import { useCallback, useState } from 'react'
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api } from '../lib/api'
import { C, R } from '../lib/theme'
import type { Job } from '../lib/jobs'

type Mine = Job & { newApplicants: number }
interface Data { enabled: boolean; jobs: Mine[]; canPost?: boolean; postReason?: string | null }
const STATUS: Record<string, string> = { open: 'Open', paused: 'Paused', filled: 'Filled', closed: 'Closed' }

export default function MyJobs() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const load = useCallback(() => {
    api<Data>('/api/jobs/mine').then(d => { setData(d); setError(null) }).catch(e => setError((e as Error).message)).finally(() => setRefreshing(false))
  }, [])
  useFocusEffect(load)

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="My Jobs" />
      <FlatList
        data={data?.jobs ?? []}
        keyExtractor={j => j.id}
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} tintColor={C.tealDark} />}
        ListHeaderComponent={data?.canPost ? <Button label="Post a Job" style={{ marginBottom: 4 }} onPress={() => router.push('/job-new')} icon={<Ionicons name="add" size={20} color="#fff" />} /> : null}
        ListEmptyComponent={
          error ? <Card style={{ gap: 10 }}><Text style={st.body}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
            : !data ? <View style={{ gap: 8 }}>{[0, 1].map(i => <Skeleton key={i} style={{ height: 90, borderRadius: R.card }} />)}</View>
            : <Card><Text style={st.body}>{data.canPost ? 'You haven’t posted a job yet. Post one and Open to Work dentists nearby get one alert.' : data.postReason || 'Jobs you post show here.'}</Text></Card>
        }
        renderItem={({ item: j }) => (
          <Pressable onPress={() => { tap(); router.push({ pathname: '/job-applicants/[id]', params: { id: j.id } }) }}>
            <Card style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={st.title} numberOfLines={1}>{j.title}</Text>
                <Text style={[st.badge, j.open ? st.badgeOpen : null]}>{STATUS[j.status] || j.status}</Text>
              </View>
              <Text style={st.hint}>{j.payLine} · Posted {j.postedAgo}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                <Ionicons name="people-outline" size={16} color={C.mute} />
                <Text style={st.count}>{j.applicants} applied</Text>
                {j.newApplicants > 0 && <Text style={st.new}>{j.newApplicants} new</Text>}
                <View style={{ flex: 1 }} />
                <Ionicons name="chevron-forward" size={18} color={C.faint} />
              </View>
            </Card>
          </Pressable>
        )}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  body: { color: C.body, fontSize: 15, lineHeight: 21 },
  hint: { color: C.mute, fontSize: 13 },
  title: { flex: 1, fontSize: 16, fontWeight: '800', color: C.ink },
  badge: { fontSize: 12, fontWeight: '700', color: C.mute, backgroundColor: '#F1F5F9', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  badgeOpen: { color: '#15803D', backgroundColor: '#DCFCE7' },
  count: { fontSize: 14, color: C.body, fontWeight: '600' },
  new: { fontSize: 12, fontWeight: '800', color: '#fff', backgroundColor: '#DC2626', paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, overflow: 'hidden' },
})
