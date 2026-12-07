// One job (4 Dec 2026, job-posts/mockup.html screens 5-6): the details, and
// Apply: your profile + a short note go to the clinic as a private chat.
// Your number is shared only if you tick it. The clinic sees Applicants.
import { useCallback, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, Button, Card, Skeleton, tap } from '../../components/ui'
import { TopBar, BarIcon } from '../../components/TopBar'
import { showActions } from '../../components/ActionSheet'
import { api, send } from '../../lib/api'
import { openDentist } from '../../lib/links'
import { webUrl } from '../../lib/config'
import { C, R } from '../../lib/theme'
import type { Job } from '../../lib/jobs'

interface Data {
  job: Job; isOwner: boolean
  applied: { status: string; conversationId: string | null; at: string } | null
  canApply: boolean; applyReason: string | null
}
const REPORT = ['Asks dentists for money', 'Fake or misleading', 'Not a dental job', 'Something else']

export default function JobScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [applying, setApplying] = useState(false)
  const [note, setNote] = useState('')
  const [sharePhone, setSharePhone] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    api<Data>(`/api/jobs/${encodeURIComponent(String(id))}`).then(d => { setData(d); setError(null) }).catch(e => setError((e as Error).message))
  }, [id])
  useFocusEffect(load)

  async function apply() {
    if (!data) return
    setBusy(true)
    try {
      const r = await send<{ conversationId: string | null }>(`/api/jobs/${data.job.id}/apply`, { note: note.trim(), sharePhone })
      setApplying(false)
      Alert.alert('Applied', `${data.job.clinicName} has your profile and note. Their reply comes in Messages.`, [
        { text: 'OK', onPress: load },
        ...(r.conversationId ? [{ text: 'Open Chat', onPress: () => router.push({ pathname: '/chat/[id]', params: { id: r.conversationId! } }) }] : []),
      ])
    } catch (e) { Alert.alert('Could not apply', (e as Error).message) } finally { setBusy(false) }
  }

  function report() {
    if (!data) return
    showActions({
      title: 'Report this job',
      message: 'Our team checks every report. The clinic isn’t told who reported.',
      options: REPORT.map(r => ({ text: r, destructive: r !== 'Something else', onPress: async () => {
        try { await send(`/api/jobs/${data.job.id}/report`, { reason: r }); Alert.alert('Thanks', 'We’ll look at this job.') } catch (e) { Alert.alert('Could not report', (e as Error).message) }
      } })),
    })
  }

  const j = data?.job
  const share = () => j && Share.share({ message: `${j.title} at ${j.clinicName}, ${j.place}. ${j.payLine}. ${webUrl(j.href)}` })

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Job" right={j ? <BarIcon name="share-outline" label="Share" onPress={share} /> : undefined} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {error && !data ? <Card style={{ gap: 10 }}><Text style={st.body}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
            : !j ? <><Skeleton style={{ height: 180, borderRadius: R.card }} /><Skeleton style={{ height: 140, borderRadius: R.card }} /></>
            : <>
              <Card style={{ gap: 6 }}>
                {!j.open && <Text style={st.closed}>{j.status === 'filled' ? 'Position filled' : j.status === 'paused' ? 'Paused by the clinic' : 'No longer taking applications'}</Text>}
                <Text style={st.title}>{j.title}</Text>
                <Text style={st.clinic}>{j.clinicName} · {j.place}</Text>
                <Text style={st.pay}>{j.payLine}</Text>
                <View style={st.facts}>
                  <Fact icon="calendar-outline" text={j.daysLine} />
                  <Fact icon="time-outline" text={j.hoursLine} />
                  <Fact icon="briefcase-outline" text={`${j.jobTypeLabel} · ${j.experienceLabel}`} />
                  <Fact icon="medical-outline" text={j.specialtyLabel} />
                </View>
                <Text style={st.hint}>Posted {j.postedAgo}{j.applicants ? ` · ${j.applicants} applied` : ''}</Text>
              </Card>
              {!!j.about && <Card><Text style={st.h}>About the Job</Text><Text style={st.body}>{j.about}</Text></Card>}
              <Pressable onPress={() => { tap(); openDentist(j.poster.slug) }}>
                <Card style={st.poster}>
                  <Avatar name={j.poster.name} photo={j.poster.photo} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={st.posterName}>{j.poster.name}{j.poster.verified ? '  ✓' : ''}</Text>
                    <Text style={st.hint}>Posted by the clinic owner</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={C.faint} />
                </Card>
              </Pressable>

              {data!.isOwner ? (
                <Button label={`See Applicants (${j.applicants})`} onPress={() => router.push({ pathname: '/job-applicants/[id]', params: { id: j.id } })} />
              ) : data!.applied ? (
                <Card style={{ gap: 10, backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }}>
                  <Text style={st.h}>You applied{data!.applied.status === 'shortlisted' ? ' · Shortlisted' : ''}</Text>
                  {data!.applied.conversationId && <Button label="Open Chat" onPress={() => router.push({ pathname: '/chat/[id]', params: { id: data!.applied!.conversationId! } })} />}
                </Card>
              ) : applying ? (
                <Card style={{ gap: 10 }}>
                  <Text style={st.h}>Apply to {j.clinicName}</Text>
                  <Text style={st.hint}>They see your dentistIN profile and this note in a private chat.</Text>
                  <TextInput value={note} onChangeText={setNote} multiline maxLength={1000} placeholder="A short note: your experience, when you can start…" placeholderTextColor={C.faint} style={[st.input, { minHeight: 100, textAlignVertical: 'top', paddingTop: 10 }]} />
                  <View style={st.switchRow}>
                    <Text style={[st.body, { flex: 1 }]}>Share my phone number with this clinic</Text>
                    <Switch value={sharePhone} onValueChange={setSharePhone} />
                  </View>
                  <Button label="Send Application" busy={busy} onPress={apply} />
                  <Button label="Cancel" kind="ghost" onPress={() => setApplying(false)} />
                </Card>
              ) : data!.canApply ? (
                <Button label="Apply" onPress={() => setApplying(true)} />
              ) : (
                <Card><Text style={st.body}>{data!.applyReason}</Text></Card>
              )}
              <Text style={[st.hint, { textAlign: 'center' }]}>dentistIN never charges dentists to apply. If a clinic asks for money, report it.</Text>
              {!data!.isOwner && <Pressable onPress={report} hitSlop={8} style={{ alignSelf: 'center', padding: 6 }}><Text style={st.report}>Report This Job</Text></Pressable>}
            </>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

function Fact({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return <View style={st.fact}><Ionicons name={icon} size={16} color={C.mute} /><Text style={st.factText}>{text}</Text></View>
}

const st = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '800', color: C.ink },
  clinic: { fontSize: 15, color: C.body },
  pay: { fontSize: 17, fontWeight: '800', color: '#15803D', marginTop: 2 },
  facts: { gap: 6, marginTop: 6 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  factText: { fontSize: 14.5, color: C.body, flex: 1 },
  closed: { alignSelf: 'flex-start', backgroundColor: '#FEF3C7', color: '#92400E', fontSize: 12.5, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  h: { fontSize: 15.5, fontWeight: '800', color: C.ink, marginBottom: 4 },
  body: { color: C.body, fontSize: 15, lineHeight: 21 },
  hint: { color: C.mute, fontSize: 13 },
  poster: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  posterName: { fontSize: 15, fontWeight: '700', color: C.ink },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink, backgroundColor: '#fff' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  report: { color: '#B91C1C', fontSize: 13.5, fontWeight: '600' },
})
