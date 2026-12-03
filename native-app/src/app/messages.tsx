// Message patients: pick a ready message (reminder, offer, holiday, new
// service, follow-up, recall) or write your own, choose WhatsApp or email,
// and send to all patients or the ones you pick. {patient_name} is filled in
// for each patient. WhatsApp opens one chat at a time from the list.
// Uses the website's /api/dentist/communications/send.
import { useState } from 'react'
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { C, R } from '../lib/theme'

interface Pt { id: string; name: string; phone: string | null }
interface Link { patient_id: string; patient_name: string; url: string }
const READY: Array<[string, string]> = [
  ['Reminder', 'Hi {patient_name},\n\nThis is a friendly reminder of your upcoming appointment at {clinic_name}.\n\nPlease arrive 5 minutes early. If you need to reschedule, just reply to this message or call us on {clinic_phone}.\n\nSee you soon!\n— {dentist_name}'],
  ['Offer', 'Hi {patient_name},\n\nWe\'re running a limited-time offer at {clinic_name}. <Add details>\n\nCall {clinic_phone} to book your slot.\n\n— {dentist_name}'],
  ['Clinic closed', 'Dear {patient_name},\n\nPlease note that {clinic_name} will be closed on <date> for <reason>. We\'ll resume normal hours on <date>.\n\nFor emergencies during this period, call {clinic_phone}.\n\n— {dentist_name}'],
  ['New service', 'Hi {patient_name},\n\nWe\'ve just added <treatment name> at {clinic_name}. <What it does and who it helps>.\n\nIf you\'d like to know more or book a consultation, reply to this message or call {clinic_phone}.\n\n— {dentist_name}'],
  ['Follow-up', 'Hi {patient_name},\n\nHow are you feeling after your last visit at {clinic_name}? If you have any concerns, please reach out. We\'re here to help.\n\nCall {clinic_phone} or just reply to this message.\n\n— {dentist_name}'],
  ['Check-up due', 'Hi {patient_name},\n\nYour previous treatment at {clinic_name} is due for a follow-up review. Regular check-ups help us catch issues early and keep your smile healthy.\n\nPlease call {clinic_phone} to book a slot, or reply to this message.\n\n— {dentist_name}'],
]

export default function Messages() {
  const [message, setMessage] = useState('')
  const [subject, setSubject] = useState('')
  const [channel, setChannel] = useState<'whatsapp' | 'email'>('whatsapp')
  const [to, setTo] = useState<'all' | 'selected'>('selected')
  const [picked, setPicked] = useState<Pt[]>([])
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Pt[]>([])
  const [busy, setBusy] = useState(false)
  const [links, setLinks] = useState<Link[] | null>(null)
  const [opened, setOpened] = useState<string[]>([])

  async function search(v: string) {
    setQ(v)
    if (v.trim().length < 2) return setFound([])
    try { const r = await api<{ patients: Pt[] }>(`/api/app/patients?q=${encodeURIComponent(v.trim())}`); setFound(r.patients.slice(0, 6)) } catch { setFound([]) }
  }

  function go() {
    if (!message.trim()) return Alert.alert('Write the message first')
    if (channel === 'email' && !subject.trim()) return Alert.alert('Add a subject for the email')
    if (to === 'selected' && !picked.length) return Alert.alert('Pick at least one patient')
    if (to === 'all') {
      Alert.alert('Send to all patients?', 'Patients who asked not to get messages are left out.', [{ text: 'Not now', style: 'cancel' }, { text: 'Send', onPress: doSend }])
    } else doSend()
  }

  async function doSend() {
    setBusy(true)
    try {
      const r = await send<{ sent: number; failed: number; total: number; whatsapp_links?: Link[] }>('/api/dentist/communications/send', {
        mode: to === 'all' ? 'all' : picked.length === 1 ? 'individual' : 'selected',
        channel, subject: subject.trim(), message: message.trim(), patient_ids: picked.map(p => p.id),
      }, 'POST', 120_000)
      tap()
      if (channel === 'whatsapp') { setLinks(r.whatsapp_links || []); setOpened([]) }
      else Alert.alert('Emails sent', `${r.sent} of ${r.total} sent${r.failed ? `, ${r.failed} failed` : ''}.`)
    } catch (e) { Alert.alert('Could not send', (e as Error).message) }
    finally { setBusy(false) }
  }

  if (links) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
        <TopBar title="Send on WhatsApp" onBack={() => setLinks(null)} />
        <ScrollView contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}>
          <Text style={st.sub}>Tap each patient to open WhatsApp with the message ready, send it, and come back for the next. {opened.length} of {links.length} opened.</Text>
          {links.length === 0 ? <Card><Text style={{ color: C.body }}>None of these patients have a mobile number, or they asked not to get messages.</Text></Card> : links.map(l => (
            <Pressable key={l.patient_id} onPress={() => { tap(); setOpened(o => [...new Set([...o, l.patient_id])]); Linking.openURL(l.url) }} style={st.row}>
              <Text style={[st.name, { flex: 1 }]}>{l.patient_name || 'Patient'}</Text>
              <Ionicons name={opened.includes(l.patient_id) ? 'checkmark-circle' : 'logo-whatsapp'} size={22} color={opened.includes(l.patient_id) ? C.tealDark : C.whatsapp} />
            </Pressable>
          ))}
          <Button label="Done" onPress={() => { setLinks(null); setMessage(''); setPicked([]) }} />
        </ScrollView>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar title="Message Patients" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          <Card style={{ gap: 10 }}>
            <Text style={st.h}>Message</Text>
            <View style={st.wrap}>{READY.map(([l, body]) => <Chip key={l} label={l} onPress={() => setMessage(body)} />)}</View>
            <TextInput value={message} onChangeText={setMessage} placeholder="Write your message. {patient_name} becomes each patient's name." placeholderTextColor={C.faint} multiline style={[st.input, { minHeight: 150, textAlignVertical: 'top', paddingTop: 10 }]} maxLength={2000} />
            <Text style={st.sub}>Replace anything in &lt; &gt; before sending.</Text>
          </Card>
          <Card style={{ gap: 10 }}>
            <Text style={st.h}>Send by</Text>
            <View style={st.wrap}>
              <Chip label="WhatsApp" on={channel === 'whatsapp'} onPress={() => setChannel('whatsapp')} />
              <Chip label="Email" on={channel === 'email'} onPress={() => setChannel('email')} />
            </View>
            {channel === 'email' ? <TextInput value={subject} onChangeText={setSubject} placeholder="Email subject" placeholderTextColor={C.faint} style={st.input} maxLength={150} /> : null}
          </Card>
          <Card style={{ gap: 10 }}>
            <Text style={st.h}>To</Text>
            <View style={st.wrap}>
              <Chip label="Patients I pick" on={to === 'selected'} onPress={() => setTo('selected')} />
              <Chip label="All Patients" on={to === 'all'} onPress={() => setTo('all')} />
            </View>
            {to === 'selected' ? (
              <>
                {picked.map(p => (
                  <Pressable key={p.id} onPress={() => setPicked(x => x.filter(y => y.id !== p.id))} style={st.picked}>
                    <Text style={st.name}>{p.name}</Text><Ionicons name="close" size={18} color={C.mute} />
                  </Pressable>
                ))}
                <TextInput value={q} onChangeText={search} placeholder="Add a patient by name or phone" placeholderTextColor={C.faint} style={st.input} />
                {found.filter(p => !picked.some(x => x.id === p.id)).map(p => (
                  <Pressable key={p.id} onPress={() => { tap(); setPicked(x => [...x, p]); setQ(''); setFound([]) }} style={st.found}>
                    <Text style={st.name}>{p.name}</Text><Text style={st.sub}>{p.phone}</Text>
                  </Pressable>
                ))}
              </>
            ) : <Text style={st.sub}>Every patient with a {channel === 'email' ? 'email address' : 'mobile number'}, except those who asked not to get messages.</Text>}
          </Card>
        </ScrollView>
        <View style={st.foot}><Button label={channel === 'email' ? 'Send Email' : 'Get WhatsApp Messages Ready'} busy={busy} onPress={go} /></View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  h: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink },
  picked: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.tealSoft, borderRadius: R.button, padding: 12 },
  found: { paddingVertical: 8, paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: R.card, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  name: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mute },
  foot: { padding: 12, backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
})
