// Consent forms: pick a form (English, Hindi or Marathi where there is one),
// pick the patient, check the text, then send it on WhatsApp or record it as
// signed on paper. Past forms show below; mark one signed when the patient
// replies "I CONSENT".
import { useCallback, useMemo, useState } from 'react'
import { Alert, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { showActions } from '../components/ActionSheet'
import { api, send } from '../lib/api'
import { shortDate, whatsappUrl } from '../lib/clinic'
import { C, R } from '../lib/theme'

interface Tpl { id: string; type: string; title: string; text: string; language: string; group: string; /** The clinic's own wording (7 Dec 2026). */ own?: boolean }
interface Form { id: string; title: string; name: string; phone: string | null; status: string; date: string }
interface Data { clinic: { doctor: string; clinic: string; phone: string }; templates: Tpl[]; forms: Form[] }
interface Pt { id: string; name: string; phone: string | null }
const LANG: Record<string, string> = { en: 'English', hi: 'हिंदी', mr: 'मराठी' }

export default function Consent() {
  // Opened from a patient's file (Phase 2, Dec 2026): that patient is filled in.
  const from = useLocalSearchParams<{ patientId?: string; name?: string; phone?: string }>()
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [group, setGroup] = useState<string | null>(null)
  const [tpl, setTpl] = useState<Tpl | null>(null)
  const [text, setText] = useState('')
  const [q, setQ] = useState(from.name || '')
  const [found, setFound] = useState<Pt[]>([])
  const fromPatient = { id: from.patientId || null, name: from.name || '', phone: from.phone || '' }
  const [patient, setPatient] = useState<{ id: string | null; name: string; phone: string }>(fromPatient)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { setData(await api('/api/app/consent')); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const groups = useMemo(() => {
    const m = new Map<string, Tpl[]>()
    for (const t of data?.templates ?? []) m.set(t.group, [...(m.get(t.group) || []), t])
    return [...m.entries()]
  }, [data])

  function pickGroup(g: string, versions: Tpl[]) {
    setGroup(g)
    const t = versions.find(v => v.language === 'en') || versions[0]
    setTpl(t); setText(t.text)
  }

  async function search(v: string) {
    setQ(v); setPatient(p => ({ ...p, id: null, name: v }))
    if (v.trim().length < 2) return setFound([])
    try { const r = await api<{ patients: Pt[] }>(`/api/app/patients?q=${encodeURIComponent(v.trim())}`); setFound(r.patients.slice(0, 5)) } catch { setFound([]) }
  }

  function waText(): string {
    const c = data!.clinic
    const date = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    return [`*CONSENT FORM — ${tpl!.title}*`, `_${c.clinic || 'Dental Clinic'}_`, '', `Patient: *${patient.name}*`, `Date: ${date}`, '', text, '',
      `By replying *"I CONSENT"* to this message, you (${patient.name}) confirm you have read and understood the above and give your informed consent.`, '',
      `— Dr. ${c.doctor || 'Your Dentist'}`, c.clinic, c.phone ? `📞 ${c.phone}` : ''].filter(Boolean).join('\n')
  }

  async function record(status: 'sent' | 'signed') {
    if (!tpl) return Alert.alert('Pick a consent form')
    if (patient.name.trim().length < 2) return Alert.alert('Add the patient’s name')
    if (status === 'sent' && patient.phone.replace(/\D/g, '').length < 10) return Alert.alert('Add the patient’s mobile number to send on WhatsApp')
    setBusy(true)
    try {
      await send('/api/app/consent', { patientId: patient.id, name: patient.name.trim(), phone: patient.phone.trim(), formType: tpl.type, title: tpl.title, text, status })
      if (status === 'sent') Linking.openURL(`${whatsappUrl(patient.phone)}?text=${encodeURIComponent(waText())}`)
      tap(); setGroup(null); setTpl(null); setText(''); setQ(from.name || ''); setPatient(fromPatient); await load()
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }

  // Change the wording for this clinic (7 Dec 2026, same as the dashboard's
  // Consent Forms > Templates): saved as the clinic's own copy.
  async function saveWording() {
    if (!tpl) return
    setBusy(true)
    try {
      await send('/api/app/consent/templates', { templateId: tpl.id, text })
      tap(); Alert.alert('Saved', 'Your clinic now uses this wording for this form.')
      setGroup(null); setTpl(null); setText(''); await load()
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }
  function resetWording() {
    if (!tpl?.own) return
    Alert.alert('Use the standard wording?', 'Your clinic’s own wording for this form will be removed.', [
      { text: 'Keep Mine', style: 'cancel' },
      { text: 'Use Standard', style: 'destructive', onPress: async () => {
        try { await send('/api/app/consent/templates', { templateId: tpl.id }, 'DELETE'); setGroup(null); setTpl(null); setText(''); await load() }
        catch (e) { Alert.alert('Could not change', (e as Error).message) }
      } },
    ])
  }

  function more(f: Form) {
    tap()
    showActions({ title: f.title, message: `${f.name} · ${shortDate(f.date)}`, options: [
      ...(f.status !== 'signed' ? [{ text: 'Mark Signed', onPress: async () => { try { await send(`/api/app/consent/${f.id}`, { status: 'signed' }); load() } catch (e) { Alert.alert('Could not update', (e as Error).message) } } }] : []),
      { text: 'Delete', destructive: true, onPress: async () => { try { await send(`/api/app/consent/${f.id}`, undefined, 'DELETE'); load() } catch (e) { Alert.alert('Could not delete', (e as Error).message) } } },
    ] })
  }

  const versions = groups.find(g => g[0] === group)?.[1] ?? []

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Consent Forms" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 28 }} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}>
        {error && !data ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
          : !data ? [0, 1].map(i => <Skeleton key={i} style={{ height: 140, borderRadius: R.card }} />) : (
          <>
            <Card style={{ gap: 10 }}>
              <Text style={st.h}>New Consent</Text>
              <View style={st.wrap}>{groups.map(([g, v]) => <Chip key={g} label={(v.find(x => x.language === 'en') || v[0]).title} on={group === g} onPress={() => pickGroup(g, v)} />)}</View>
              {tpl ? (
                <>
                  {versions.length > 1 ? <View style={st.wrap}>{versions.map(v => <Chip key={v.id} label={LANG[v.language] || v.language} on={tpl.id === v.id} onPress={() => { setTpl(v); setText(v.text) }} />)}</View> : null}
                  <TextInput value={text} onChangeText={setText} multiline style={[st.input, { minHeight: 160, maxHeight: 280, textAlignVertical: 'top', paddingTop: 10, fontSize: 14 }]} />
                  {text.trim() !== tpl.text.trim() ? <Button label="Save This Wording for My Clinic" kind="light" disabled={busy} onPress={saveWording} />
                    : tpl.own ? <Text style={st.sub} onPress={resetWording}>Your clinic’s own wording. <Text style={{ color: C.tealDark, fontWeight: '700' }}>Use Standard Wording</Text></Text> : null}
                  {patient.id ? (
                    <Pressable onPress={() => { setPatient({ id: null, name: '', phone: '' }); setQ('') }} style={st.picked}><Text style={st.name}>{patient.name}</Text><Ionicons name="close" size={18} color={C.mute} /></Pressable>
                  ) : (
                    <>
                      <TextInput value={q} onChangeText={search} placeholder="Patient name (search your patients)" placeholderTextColor={C.faint} style={st.input} />
                      {found.map(p => <Pressable key={p.id} onPress={() => { tap(); setPatient({ id: p.id, name: p.name, phone: p.phone || '' }); setFound([]) }} style={st.found}><Text style={st.name}>{p.name}</Text><Text style={st.sub}>{p.phone}</Text></Pressable>)}
                    </>
                  )}
                  <TextInput value={patient.phone} onChangeText={v => setPatient(p => ({ ...p, phone: v }))} placeholder="Mobile number" placeholderTextColor={C.faint} keyboardType="phone-pad" style={st.input} maxLength={15} />
                  <Button label="Send on WhatsApp" busy={busy} icon={<Ionicons name="logo-whatsapp" size={18} color="#fff" />} onPress={() => record('sent')} />
                  <Button label="Signed on Paper" kind="ghost" disabled={busy} onPress={() => record('signed')} />
                </>
              ) : <Text style={st.sub}>Pick a form to start.</Text>}
            </Card>
            <Text style={st.section}>Sent and Signed</Text>
            {data.forms.length === 0 ? <Card><Text style={{ color: C.body }}>No consent forms yet.</Text></Card> : data.forms.map(f => (
              <Pressable key={f.id} onPress={() => more(f)} style={st.row}>
                <View style={{ flex: 1 }}>
                  <Text style={st.name} numberOfLines={1}>{f.name}</Text>
                  <Text style={st.sub} numberOfLines={1}>{f.title} · {shortDate(f.date)}</Text>
                </View>
                <Text style={[st.pill, f.status === 'signed' ? { backgroundColor: '#DCFCE7', color: '#166534' } : { backgroundColor: C.amberSoft, color: C.amberInk }]}>{f.status === 'signed' ? 'Signed' : f.status === 'sent' ? 'Sent' : 'Pending'}</Text>
              </Pressable>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  h: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  section: { fontSize: 13, fontWeight: '800', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.4, paddingHorizontal: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink },
  picked: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.tealSoft, borderRadius: R.button, padding: 12 },
  found: { paddingVertical: 8, paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: R.card, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  name: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mute, marginTop: 1 },
  pill: { fontSize: 11.5, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
})
