// Applicants for one job (4 Dec 2026, job-posts/mockup.html screens 8-10):
// New / Shortlisted / Not Suitable. Message opens the private chat; Not
// Suitable sends a polite note. The clinic can pause, renew, edit or close
// the job (filled on dentistIN, filled elsewhere, no longer hiring).
import { useCallback, useMemo, useState } from 'react'
import { Alert, FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Avatar, Button, Card, Chip, Skeleton, tap } from '../../components/ui'
import { TopBar, BarIcon } from '../../components/TopBar'
import { showActions } from '../../components/ActionSheet'
import { api, send } from '../../lib/api'
import { openDentist } from '../../lib/links'
import { C, R } from '../../lib/theme'
import { niceDate, type Applicant, type Job } from '../../lib/jobs'
import { webUrl } from '../../lib/config'

interface Data { job: Job; applicants: Applicant[]; closeReasons: Array<{ slug: string; label: string }> }
type Tab = 'new' | 'shortlisted' | 'not_suitable'
const TABS: Array<[Tab, string]> = [['new', 'New'], ['shortlisted', 'Shortlisted'], ['not_suitable', 'Not Suitable']]
const tabOf = (s: string): Tab => (s === 'shortlisted' || s === 'hired' || s === 'accepted' || s === 'completed' ? 'shortlisted' : s === 'not_suitable' || s === 'closed' ? 'not_suitable' : 'new')

export default function JobApplicants() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('new')
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(() => {
    api<Data>(`/api/jobs/${id}/applicants`).then(d => { setData(d); setError(null) }).catch(e => setError((e as Error).message)).finally(() => setRefreshing(false))
  }, [id])
  useFocusEffect(load)

  const shown = useMemo(() => (data?.applicants || []).filter(a => tabOf(a.status) === tab), [data, tab])
  const count = (t: Tab) => (data?.applicants || []).filter(a => tabOf(a.status) === t).length

  async function mark(a: Applicant, action: 'shortlist' | 'not_suitable' | 'undo' | 'accept' | 'complete') {
    try {
      const r = await send<{ status: string }>(`/api/jobs/applications/${a.id}`, { action })
      setData(d => d && { ...d, applicants: d.applicants.map(x => (x.id === a.id ? { ...x, status: r.status } : x)) })
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
  }

  async function jobAct(action: 'pause' | 'resume' | 'renew' | 'close', extra: Record<string, unknown> = {}) {
    try { await send(`/api/jobs/${id}`, { action, ...extra }); load() } catch (e) { Alert.alert('Could not save', (e as Error).message) }
  }

  function close() {
    if (!data) return
    showActions({
      title: 'Close this job',
      message: 'Dentists still waiting get a polite note that the position is closed.',
      options: data.closeReasons.map(r => ({ text: r.label, onPress: () => {
        if (r.slug !== 'filled_here') return jobAct('close', { reason: r.slug })
        const pool = data.applicants.filter(a => a.status !== 'not_suitable')
        if (!pool.length) return jobAct('close', { reason: r.slug })
        showActions({
          title: 'Who did you hire?',
          options: [
            ...pool.map(a => ({ text: a.dentist.name, onPress: () => jobAct('close', { reason: r.slug, hiredId: a.dentist.id }) })),
            { text: 'Rather not say', onPress: () => jobAct('close', { reason: r.slug }) },
          ],
        })
      } })),
    })
  }

  function menu() {
    const j = data?.job
    if (!j) return
    showActions({
      title: j.title,
      options: [
        { text: 'View Job', onPress: () => router.push({ pathname: '/job/[id]', params: { id: j.id } }) },
        ...(j.status !== 'filled' && j.status !== 'closed' ? [{ text: 'Edit Job', onPress: () => router.push({ pathname: '/job-new', params: { id: j.id } }) }] : []),
        ...(j.status === 'open' ? [{ text: 'Pause (Stop New Applications)', onPress: () => jobAct('pause') }] : []),
        ...(j.status === 'paused' ? [{ text: 'Resume', onPress: () => jobAct('resume') }] : []),
        { text: j.status === 'open' || j.status === 'paused' ? 'Renew for 30 Days' : 'Reopen for 30 Days', onPress: () => jobAct('renew') },
        ...(j.status === 'open' || j.status === 'paused' ? [{ text: 'Close Job', destructive: true, onPress: close }] : []),
      ],
    })
  }

  const j = data?.job
  const obs = !!j?.observership
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title={obs ? 'Requests' : 'Applicants'} right={j ? <BarIcon name="ellipsis-horizontal" label="Job options" onPress={menu} /> : undefined} />
      {j && (
        <View style={st.head}>
          <Text style={st.title} numberOfLines={1}>{j.title}</Text>
          <Text style={st.hint}>{j.status === 'open' ? `Open · ${j.payLine}` : j.status === 'paused' ? 'Paused · not taking applications' : j.status === 'filled' ? 'Filled' : 'Closed'}</Text>
          <View style={st.tabs}>{TABS.map(([t, l]) => <Chip key={t} label={`${obs ? (t === 'new' ? 'Requests' : t === 'shortlisted' ? 'Accepted' : l) : l} · ${count(t)}`} on={tab === t} onPress={() => setTab(t)} />)}</View>
        </View>
      )}
      <FlatList
        data={shown}
        keyExtractor={a => a.id}
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} tintColor={C.tealDark} />}
        ListEmptyComponent={
          error ? <Card style={{ gap: 10 }}><Text style={st.body}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
            : !data ? <View style={{ gap: 8 }}>{[0, 1].map(i => <Skeleton key={i} style={{ height: 110, borderRadius: R.card }} />)}</View>
            : <Card><Text style={st.body}>{tab === 'new' ? (obs ? 'No requests yet. Share the observership with colleagues and students.' : 'No new applicants yet. Open to Work dentists nearby were told about this job.') : 'No one here yet.'}</Text></Card>
        }
        renderItem={({ item: a }) => (
          <Card style={{ gap: 8 }}>
            <Pressable style={st.who} onPress={() => { tap(); openDentist(a.dentist.slug) }}>
              <Avatar name={a.dentist.name} photo={a.dentist.photo} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={st.name}>{a.dentist.name}{a.dentist.verified ? '  ✓' : ''}</Text>
                {!!a.dentist.line && <Text style={st.hint} numberOfLines={2}>{a.dentist.line}</Text>}
                <Text style={st.hint}>{obs ? 'Asked' : 'Applied'} {a.ago}{a.status === 'hired' ? ' · Hired' : a.status === 'accepted' ? ' · Accepted' : a.status === 'completed' ? ' · Completed' : ''}</Text>
                {obs && !!a.startDate && <Text style={[st.hint, { color: C.ink, fontWeight: '700' }]}>Wants to start {niceDate(a.startDate)}</Text>}
              </View>
            </Pressable>
            {!!a.note && <Text style={st.note}>“{a.note}”</Text>}
            {!!a.dentist.phone && <Text style={st.hint}>Phone shared: {a.dentist.phone}</Text>}
            <View style={st.actions}>
              {a.conversationId && <Button label="Message" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: a.conversationId! } })} />}
              {obs && a.status === 'new' && <Button label="Accept" style={{ flex: 1 }} onPress={() => mark(a, 'accept')} />}
              {obs && a.status === 'accepted' && <Button label="Mark Completed" kind="ghost" style={{ flex: 1 }} onPress={() => Alert.alert('Mark completed?', `${a.dentist.name} gets a certificate and “Observed At” on their profile.`, [
                { text: 'Cancel', style: 'cancel' }, { text: 'Completed', onPress: () => mark(a, 'complete') },
              ])} />}
              {obs && a.status === 'completed' && <Button label="Certificate" kind="ghost" style={{ flex: 1 }} onPress={() => Linking.openURL(webUrl(`/observership/${a.id}`))} />}
              {!obs && tab === 'new' && <Button label="Shortlist" kind="ghost" style={{ flex: 1 }} onPress={() => mark(a, 'shortlist')} />}
              {tab === 'new' && <Button label="Not Suitable" kind="ghost" style={{ flex: 1 }} onPress={() => Alert.alert('Not suitable?', `${a.dentist.name} gets a polite note that you’ve moved ahead with others.`, [
                { text: 'Cancel', style: 'cancel' }, { text: 'Send', onPress: () => mark(a, 'not_suitable') },
              ])} />}
              {!obs && tab === 'shortlisted' && a.status !== 'hired' && <Button label="Move to New" kind="ghost" style={{ flex: 1 }} onPress={() => mark(a, 'undo')} />}
            </View>
          </Card>
        )}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  head: { backgroundColor: '#fff', paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  title: { fontSize: 17, fontWeight: '800', color: C.ink },
  tabs: { flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap' },
  body: { color: C.body, fontSize: 15, lineHeight: 21 },
  hint: { color: C.mute, fontSize: 13 },
  who: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  name: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  note: { fontSize: 14.5, color: C.body, lineHeight: 20, backgroundColor: C.bg, borderRadius: 10, padding: 10 },
  actions: { flexDirection: 'row', gap: 8 },
})
