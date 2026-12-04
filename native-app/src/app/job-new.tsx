// Post a Job / Edit Job (4 Dec 2026, job-posts/mockup.html screens 2-3).
// Role, specialisation, experience, working days + hours, salary range
// (or Negotiable). The clinic's name and area come from the profile. No phone
// numbers in the post: dentists reply by private message.
import { useEffect, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { showActions } from '../components/ActionSheet'
import { api, send } from '../lib/api'
import { C, R } from '../lib/theme'
import { JOB_TIMES, WEEK, type Job, type JobOptions } from '../lib/jobs'

const nice = (t: string) => { const [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'PM' : 'AM'; const h12 = h % 12 || 12; return `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${ap}` }
const UNIT_HINT: Record<string, string> = { month: '₹ a month', visit: '₹ a visit', day: '₹ a day', share: '% of treatment' }

export default function JobNew() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const editing = !!id
  const [opt, setOpt] = useState<JobOptions | null>(null)
  const [blocked, setBlocked] = useState<string | null>(null)
  const [f, setF] = useState({
    role: '', specialty: 'general', experience: 'any', jobType: 'full_time',
    workDays: [1, 2, 3, 4, 5, 6] as number[], startTime: '10:00', endTime: '19:00',
    payUnit: 'month', payMin: '', payMax: '', negotiable: false, about: '', whatsappAlerts: true,
  })
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF(x => ({ ...x, [k]: v }))

  useEffect(() => {
    api<{ options: JobOptions; canPost?: boolean; postReason?: string | null }>('/api/jobs?limit=1').then(d => {
      setOpt(d.options)
      if (!editing && !d.canPost) setBlocked(d.postReason || 'Only dentists with a clinic can post jobs.')
    }).catch(e => setBlocked((e as Error).message))
    if (editing) {
      api<{ job: Job; isOwner: boolean }>(`/api/jobs/${encodeURIComponent(String(id))}`).then(({ job: j, isOwner }) => {
        if (!isOwner) return setBlocked('You can only edit your own jobs.')
        setF({
          role: j.role, specialty: j.specialty, experience: j.experience, jobType: j.jobType,
          workDays: j.workDays, startTime: j.startTime.slice(0, 5), endTime: j.endTime.slice(0, 5),
          payUnit: j.payUnit, payMin: String(j.payMin), payMax: String(j.payMax), negotiable: j.negotiable,
          about: j.about || '', whatsappAlerts: j.whatsappAlerts,
        })
      }).catch(e => setBlocked((e as Error).message))
    }
  }, [editing, id])

  const toggleDay = (d: number) => set('workDays', f.workDays.includes(d) ? f.workDays.filter(x => x !== d) : [...f.workDays, d])
  const pickTime = (k: 'startTime' | 'endTime') => showActions({
    title: k === 'startTime' ? 'Starts at' : 'Ends at',
    options: JOB_TIMES.map(t => ({ text: nice(t), onPress: () => set(k, t) })),
  })

  async function submit() {
    if (!f.role) return Alert.alert('Pick a role')
    if (!f.workDays.length) return Alert.alert('Pick the working days')
    if (!Number(f.payMin) || !Number(f.payMax)) return Alert.alert('Add the salary range', 'Jobs with pay get far more replies. You can also tick Negotiable.')
    setBusy(true)
    const body = { ...f, payMin: Number(f.payMin), payMax: Number(f.payMax) }
    try {
      if (editing) {
        await send(`/api/jobs/${id}`, body, 'PATCH')
        router.back()
      } else {
        const r = await send<{ job: Job; matched?: number }>('/api/jobs', body)
        const n = r.matched || 0
        Alert.alert('Job Posted', n ? `${n} Open to Work dentist${n === 1 ? '' : 's'} nearby will get one alert about it. Applicants come to My Jobs and Messages.` : 'It’s live on DentistIn. Applicants come to My Jobs and Messages.', [
          { text: 'OK', onPress: () => router.replace({ pathname: '/job/[id]', params: { id: r.job.id } }) },
        ])
      }
    } catch (e) { Alert.alert('Could not save', (e as Error).message) } finally { setBusy(false) }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title={editing ? 'Edit Job' : 'Post a Job'} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {blocked ? <Card><Text style={st.body}>{blocked}</Text></Card>
            : !opt ? <Skeleton style={{ height: 300, borderRadius: R.card }} />
            : <>
              <Card style={{ gap: 8 }}>
                <Text style={st.label}>Role</Text>
                <View style={st.wrap}>{opt.roles.map(r => <Chip key={r.slug} label={r.label} on={f.role === r.slug} onPress={() => set('role', r.slug)} />)}</View>
                <Text style={st.label}>Specialisation</Text>
                <View style={st.wrap}>{opt.specialties.map(r => <Chip key={r.slug} label={r.label} on={f.specialty === r.slug} onPress={() => set('specialty', r.slug)} />)}</View>
                <Text style={st.label}>Experience</Text>
                <View style={st.wrap}>{opt.experience.map(r => <Chip key={r.slug} label={r.label} on={f.experience === r.slug} onPress={() => set('experience', r.slug)} />)}</View>
              </Card>
              <Card style={{ gap: 8 }}>
                <Text style={st.label}>Working Time</Text>
                <View style={st.wrap}>{opt.jobTypes.map(r => <Chip key={r.slug} label={r.label} on={f.jobType === r.slug} onPress={() => set('jobType', r.slug)} />)}</View>
                <View style={st.days}>
                  {WEEK.map(w => (
                    <Pressable key={w.d} onPress={() => { tap(); toggleDay(w.d) }} style={[st.day, f.workDays.includes(w.d) && st.dayOn]} accessibilityLabel={w.l}>
                      <Text style={[st.dayText, f.workDays.includes(w.d) && { color: '#fff' }]}>{w.l.slice(0, 2)}</Text>
                    </Pressable>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <Pressable style={st.time} onPress={() => pickTime('startTime')}><Ionicons name="time-outline" size={16} color={C.mute} /><Text style={st.timeText}>{nice(f.startTime)}</Text></Pressable>
                  <Text style={st.hint}>to</Text>
                  <Pressable style={st.time} onPress={() => pickTime('endTime')}><Ionicons name="time-outline" size={16} color={C.mute} /><Text style={st.timeText}>{nice(f.endTime)}</Text></Pressable>
                </View>
              </Card>
              <Card style={{ gap: 8 }}>
                <Text style={st.label}>Salary Range</Text>
                <View style={st.wrap}>{opt.payUnits.map(r => <Chip key={r.slug} label={r.label} on={f.payUnit === r.slug} onPress={() => set('payUnit', r.slug)} />)}</View>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <TextInput value={f.payMin} onChangeText={v => set('payMin', v.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="From" placeholderTextColor={C.faint} style={[st.input, { flex: 1 }]} maxLength={8} />
                  <Text style={st.hint}>to</Text>
                  <TextInput value={f.payMax} onChangeText={v => set('payMax', v.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="Up to" placeholderTextColor={C.faint} style={[st.input, { flex: 1 }]} maxLength={8} />
                </View>
                <Text style={st.hint}>{UNIT_HINT[f.payUnit] || ''}</Text>
                <View style={st.switchRow}><Text style={[st.body, { flex: 1 }]}>Negotiable</Text><Switch value={f.negotiable} onValueChange={v => set('negotiable', v)} /></View>
              </Card>
              <Card style={{ gap: 8 }}>
                <Text style={st.label}>About the Job (optional)</Text>
                <TextInput value={f.about} onChangeText={v => set('about', v)} multiline maxLength={1500} placeholder="Patients a day, equipment, what you expect…" placeholderTextColor={C.faint} style={[st.input, { minHeight: 110, textAlignVertical: 'top', paddingTop: 10 }]} />
                <Text style={st.hint}>No phone numbers here. Dentists reply by private message.</Text>
                <View style={st.switchRow}><Text style={[st.body, { flex: 1 }]}>WhatsApp me when someone applies</Text><Switch value={f.whatsappAlerts} onValueChange={v => set('whatsappAlerts', v)} /></View>
              </Card>
              <Button label={editing ? 'Save Changes' : 'Post Job'} busy={busy} onPress={submit} />
              {!editing && <Text style={[st.hint, { textAlign: 'center' }]}>Free. Stays up 30 days. Open to Work dentists nearby get one alert.</Text>}
            </>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  label: { fontSize: 14, fontWeight: '800', color: C.ink, marginTop: 2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  body: { color: C.body, fontSize: 15, lineHeight: 21 },
  hint: { color: C.mute, fontSize: 13 },
  days: { flexDirection: 'row', gap: 6, justifyContent: 'space-between' },
  day: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: '#CBD5E1', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  dayOn: { backgroundColor: C.tealDark, borderColor: C.tealDark },
  dayText: { fontSize: 13.5, fontWeight: '700', color: C.ink },
  time: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, backgroundColor: '#fff' },
  timeText: { fontSize: 16, color: C.ink, fontWeight: '600' },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink, backgroundColor: '#fff' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
})
