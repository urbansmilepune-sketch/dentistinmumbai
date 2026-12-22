// List Your Event or Course (Phase 4, Dec 2026): the free listing from
// dentistinindia.in/events/new, inside the app. Posts to the website's own
// /api/events, so the same checks apply and the team approves it before it
// goes live. Featured (paid alerts to dentists) stays on the website.
import { useEffect, useState } from 'react'
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { webUrl, IS_IOS } from '../lib/config'
import { C, R } from '../lib/theme'

interface Options { email: string; city: string | null; cities: Array<{ slug: string; name: string }>; topics: Array<{ slug: string; label: string }> }
const KINDS: Array<[string, string]> = [['conference', 'Conference'], ['exhibition', 'Exhibition'], ['seminar', 'Seminar / CDE'], ['study_club', 'Study Club']]
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function istToday(): string { return new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10) }
function addDays(iso: string, n: number): string { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n, 12)).toISOString().slice(0, 10) }
function nice(iso: string): string { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}` }

/** Day / month stepper; dates can't be typed wrong. */
function DateStep({ value, onChange, min }: { value: string; onChange: (v: string) => void; min: string }) {
  const shift = (n: number) => { const v = addDays(value, n); if (v >= min) { tap(); onChange(v) } }
  return (
    <View style={st.date}>
      <Pressable onPress={() => shift(-30)} hitSlop={6} style={st.dBtn} accessibilityLabel="Back a month"><Ionicons name="play-back" size={14} color={C.ink} /></Pressable>
      <Pressable onPress={() => shift(-1)} hitSlop={6} style={st.dBtn} accessibilityLabel="Back a day"><Ionicons name="chevron-back" size={18} color={C.ink} /></Pressable>
      <Text style={st.dText}>{nice(value)}</Text>
      <Pressable onPress={() => shift(1)} hitSlop={6} style={st.dBtn} accessibilityLabel="Forward a day"><Ionicons name="chevron-forward" size={18} color={C.ink} /></Pressable>
      <Pressable onPress={() => shift(30)} hitSlop={6} style={st.dBtn} accessibilityLabel="Forward a month"><Ionicons name="play-forward" size={14} color={C.ink} /></Pressable>
    </View>
  )
}

export default function EventNew() {
  const today = istToday()
  const [opt, setOpt] = useState<Options | null>(null)
  const [mode, setMode] = useState<'event' | 'course'>('event')
  const [f, setF] = useState({
    title: '', kind: 'seminar', topic: '', start: addDays(today, 14), end: '', online: false, city: '',
    organiser: '', fee: '', link: '', description: '', certificate: false, email: '', phone: '',
  })
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF(x => ({ ...x, [k]: v }))

  useEffect(() => {
    api<Options>('/api/app/event-options').then(o => {
      setOpt(o)
      setF(x => ({ ...x, email: x.email || o.email || '', city: x.city || (o.cities.some(c => c.slug === o.city) ? o.city! : '') }))
    }).catch(() => {})
  }, [])

  const course = mode === 'course'
  async function submit() {
    if (f.title.trim().length < 3) return Alert.alert(course ? 'Add the course name' : 'Add the event name')
    if (!f.online && !f.city) return Alert.alert('Pick the city, or mark it as online')
    if (f.link && !/^https?:\/\//.test(f.link.trim())) return Alert.alert('The link must start with https://')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return Alert.alert('Add a contact email', 'So the team can confirm the listing. It is not shown publicly.')
    setBusy(true)
    try {
      await send('/api/events', {
        title: f.title.trim(), kind: course ? 'course' : f.kind, topic: f.topic || null,
        starts_on: f.start, ends_on: f.end || null, is_online: f.online, country: 'India', city: f.online ? null : f.city,
        organiser: f.organiser.trim(), fee_text: f.fee.trim(), link: f.link.trim(), description: f.description.trim(),
        gives_certificate: f.certificate, email: f.email.trim(), phone: f.phone.trim(), plan: 'free',
      })
      tap(); setDone(true)
    } catch (e) { Alert.alert('Could not send', (e as Error).message) }
    finally { setBusy(false) }
  }

  if (done) return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar title="Listing Sent" />
      <View style={{ padding: 16, gap: 14 }}>
        <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 26 }}>
          <Ionicons name="checkmark-circle" size={44} color="#16A34A" />
          <Text style={st.h}>Thanks, we have your listing</Text>
          <Text style={[st.sub, { textAlign: 'center', fontSize: 14.5 }]}>The dentistIN team checks every listing, usually within a day. We will email {f.email.trim()} when it is live.</Text>
        </Card>
        <Button label="Done" onPress={() => router.back()} />
      </View>
    </SafeAreaView>
  )

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar title="List Your Event" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
          <Text style={st.intro}>Free to list. Our team checks every listing before it goes live, usually within a day.</Text>
          <View style={st.seg}>
            {([['event', 'Event'], ['course', 'Course']] as const).map(([k, l]) => (
              <Pressable key={k} onPress={() => { tap(); setMode(k) }} style={[st.segBtn, mode === k && st.segOn]}><Text style={[st.segText, mode === k && { color: C.ink }]}>{l}</Text></Pressable>
            ))}
          </View>

          <Card style={{ gap: 10 }}>
            <Text style={st.label}>{course ? 'Course Name' : 'Event Name'}</Text>
            <TextInput value={f.title} onChangeText={v => set('title', v)} placeholder={course ? 'e.g. Hands-on Rotary Endo Course' : 'e.g. IDA Pune Implant Seminar'} placeholderTextColor={C.faint} style={st.input} maxLength={160} />
            {!course ? <>
              <Text style={st.label}>Type</Text>
              <View style={st.wrap}>{KINDS.map(([k, l]) => <Chip key={k} label={l} on={f.kind === k} onPress={() => set('kind', k)} />)}</View>
            </> : null}
            <Text style={st.label}>Topic</Text>
            <View style={st.wrap}>{(opt?.topics ?? []).map(t => <Chip key={t.slug} label={t.label} on={f.topic === t.slug} onPress={() => set('topic', f.topic === t.slug ? '' : t.slug)} />)}</View>
          </Card>

          <Card style={{ gap: 10 }}>
            <Text style={st.label}>Start Date</Text>
            <DateStep value={f.start} min={today} onChange={v => setF(x => ({ ...x, start: v, end: x.end && x.end < v ? v : x.end }))} />
            {f.end ? <>
              <Text style={st.label}>End Date</Text>
              <DateStep value={f.end} min={f.start} onChange={v => set('end', v)} />
              <Pressable onPress={() => set('end', '')}><Text style={st.link}>One-day event, remove end date</Text></Pressable>
            </> : <Pressable onPress={() => set('end', addDays(f.start, 1))}><Text style={st.link}>+ Add an end date</Text></Pressable>}
            <View style={st.switchRow}>
              <Text style={[st.label, { flex: 1 }]}>Online</Text>
              <Switch value={f.online} onValueChange={v => set('online', v)} trackColor={{ true: C.teal, false: '#CBD5E1' }} thumbColor="#fff" />
            </View>
            {!f.online ? <>
              <Text style={st.label}>City</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {(opt?.cities ?? []).map(c => <Chip key={c.slug} label={c.name} on={f.city === c.slug} onPress={() => set('city', c.slug)} />)}
              </ScrollView>
              <Text style={st.sub}>Outside India? List it on the website.</Text>
            </> : null}
          </Card>

          <Card style={{ gap: 10 }}>
            <Text style={st.label}>{course ? 'Taught by' : 'Organiser'}</Text>
            <TextInput value={f.organiser} onChangeText={v => set('organiser', v)} placeholder={course ? 'e.g. Dr. Priya Shah' : 'e.g. IDA Pune branch'} placeholderTextColor={C.faint} style={st.input} maxLength={160} />
            <Text style={st.label}>Fee</Text>
            <TextInput value={f.fee} onChangeText={v => set('fee', v)} placeholder="e.g. Free, or ₹4,000" placeholderTextColor={C.faint} style={st.input} maxLength={80} />
            <Text style={st.label}>Link for Details or Registration</Text>
            <TextInput value={f.link} onChangeText={v => set('link', v)} placeholder="https://" placeholderTextColor={C.faint} style={st.input} maxLength={400} autoCapitalize="none" keyboardType="url" autoCorrect={false} />
            <Text style={st.label}>Short Description</Text>
            <TextInput value={f.description} onChangeText={v => set('description', v)} multiline placeholder="What dentists will learn, who it is for" placeholderTextColor={C.faint} style={[st.input, { minHeight: 90, textAlignVertical: 'top', paddingTop: 10 }]} maxLength={600} />
            <View style={st.switchRow}>
              <Text style={[st.label, { flex: 1 }]}>Gives a certificate</Text>
              <Switch value={f.certificate} onValueChange={v => set('certificate', v)} trackColor={{ true: C.teal, false: '#CBD5E1' }} thumbColor="#fff" />
            </View>
          </Card>

          <Card style={{ gap: 10 }}>
            <Text style={st.label}>Your Email (Not Shown Publicly)</Text>
            <TextInput value={f.email} onChangeText={v => set('email', v)} placeholder="you@example.com" placeholderTextColor={C.faint} style={st.input} maxLength={200} autoCapitalize="none" keyboardType="email-address" autoCorrect={false} />
            <Text style={st.label}>WhatsApp Number (Optional)</Text>
            <TextInput value={f.phone} onChangeText={v => set('phone', v.replace(/[^\d+ ]/g, ''))} placeholder="10-digit mobile" placeholderTextColor={C.faint} style={st.input} maxLength={20} keyboardType="phone-pad" />
          </Card>

          <Button label="Send for Checking" busy={busy} onPress={submit} />
          {/* Paid Featured listings aren't offered in the iPhone app (App Store rule 3.1.1). */}
          {!IS_IOS && <Pressable onPress={() => { tap(); Linking.openURL(webUrl('/events/new')) }} style={st.featured}>
            <View style={{ flex: 1 }}>
              <Text style={st.featT}>Want more dentists to see it?</Text>
              <Text style={st.sub}>Featured listings alert dentists in the cities you pick. Set it up on the website.</Text>
            </View>
            <Ionicons name="open-outline" size={18} color={C.tealDark} />
          </Pressable>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  intro: { fontSize: 14, color: C.body, lineHeight: 20, paddingHorizontal: 2 },
  h: { fontSize: 17, fontWeight: '800', color: C.ink },
  label: { fontSize: 14, fontWeight: '700', color: C.body },
  sub: { fontSize: 13, color: C.mute, lineHeight: 18 },
  link: { fontSize: 14, fontWeight: '700', color: C.tealDark },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink, backgroundColor: '#fff' },
  seg: { flexDirection: 'row', backgroundColor: '#E2E8F0', borderRadius: R.button, padding: 4 },
  segBtn: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  segOn: { backgroundColor: '#fff' },
  segText: { fontSize: 14.5, fontWeight: '700', color: C.mute },
  date: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, minHeight: 48, paddingHorizontal: 4 },
  dBtn: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' },
  dText: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700', color: C.ink },
  switchRow: { flexDirection: 'row', alignItems: 'center', minHeight: 40 },
  featured: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.tealSoft, borderRadius: R.card, padding: 14 },
  featT: { fontSize: 14.5, fontWeight: '800', color: C.tealDark },
})
