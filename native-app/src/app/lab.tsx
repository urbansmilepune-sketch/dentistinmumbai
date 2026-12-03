// Lab work: crowns, bridges, dentures sent to the lab. See what is due back,
// move a case along (in progress, ready, delivered, remake), call or WhatsApp
// the lab, and add a new case.
import { useCallback, useState } from 'react'
import { Alert, FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar, BarIcon } from '../components/TopBar'
import { showActions } from '../components/ActionSheet'
import { api, send } from '../lib/api'
import { addDays, shortDate, whatsappUrl } from '../lib/clinic'
import { C, R } from '../lib/theme'

interface Lab { id: string; workType: string; status: string; labName: string | null; labPhone: string | null; teeth: string | null; shade: string | null; sent: string | null; expected: string | null; returned: string | null; cost: number | null; notes: string | null; patientId: string | null; patientName: string | null; phone: string | null }
interface Pt { id: string; name: string; phone: string | null }
const STATUS: Record<string, { label: string; bg: string; fg: string }> = {
  sent: { label: 'Sent', bg: C.amberSoft, fg: C.amberInk },
  in_progress: { label: 'In Progress', bg: '#DBEAFE', fg: '#1D4ED8' },
  ready: { label: 'Ready', bg: '#DCFCE7', fg: '#166534' },
  delivered: { label: 'Delivered', bg: '#E5E7EB', fg: '#374151' },
  remake: { label: 'Remake', bg: C.redSoft, fg: '#991B1B' },
}
const WORK = ['Crown', 'Bridge', 'Denture (Full)', 'Denture (Partial)', 'Veneer', 'Inlay / Onlay', 'Aligner Set', 'Night Guard', 'Implant Crown']
const RETURN: Array<[string, number]> = [['3 days', 3], ['5 days', 5], ['1 week', 7], ['2 weeks', 14]]

export default function LabWork() {
  const [data, setData] = useState<{ today: string; cases: Lab[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [tab, setTab] = useState<'open' | 'all'>('open')
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ workType: 'Crown', labName: '', labPhone: '', teeth: '', shade: '', days: 7, cost: '' })
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Pt[]>([])
  const [patient, setPatient] = useState<Pt | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { setData(await api('/api/app/lab')); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  async function search(text: string) {
    setQ(text)
    if (text.trim().length < 2) return setFound([])
    try { const r = await api<{ patients: Pt[] }>(`/api/app/patients?q=${encodeURIComponent(text.trim())}`); setFound(r.patients.slice(0, 5)) } catch { setFound([]) }
  }

  const today = data?.today ?? ''
  const open = data?.cases.filter(c => c.status !== 'delivered') ?? []
  const list = tab === 'open' ? open : data?.cases ?? []
  // Remember the last lab used, so the next case is quicker.
  const lastLab = data?.cases.find(c => c.labName)

  async function save() {
    setBusy(true)
    try {
      await send('/api/app/lab', {
        patientId: patient?.id, workType: form.workType, labName: form.labName || lastLab?.labName, labPhone: form.labPhone || lastLab?.labPhone,
        teeth: form.teeth, shade: form.shade, sentDate: today, expectedDate: addDays(today, form.days), cost: form.cost,
      })
      tap(); setAdding(false); setPatient(null); setQ(''); setFound([]); setForm(f => ({ ...f, teeth: '', shade: '', cost: '' })); await load()
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }

  async function move(c: Lab, status: string) {
    try { await send(`/api/app/lab/${c.id}`, { status }); tap(); load() }
    catch (e) { Alert.alert('Could not update', (e as Error).message) }
  }

  function more(c: Lab) {
    tap()
    const next = Object.keys(STATUS).filter(s => s !== c.status)
    showActions({
      title: `${c.workType}${c.patientName ? ` · ${c.patientName}` : ''}`,
      message: [c.labName, c.teeth ? `Tooth ${c.teeth}` : null, c.shade ? `Shade ${c.shade}` : null].filter(Boolean).join(' · ') || undefined,
      options: [
        ...next.map(s => ({ text: `Mark ${STATUS[s].label.toLowerCase()}`, onPress: () => move(c, s) })),
        ...(c.labPhone ? [{ text: 'Call the Lab', onPress: () => Linking.openURL(`tel:${c.labPhone}`) }, { text: 'WhatsApp the Lab', onPress: () => Linking.openURL(`${whatsappUrl(c.labPhone!)}?text=${encodeURIComponent(`Hello, checking on the ${c.workType}${c.patientName ? ` for ${c.patientName}` : ''}${c.teeth ? ` (tooth ${c.teeth})` : ''}. When will it be ready?`)}`) }] : []),
        ...(c.patientId ? [{ text: 'Patient File', onPress: () => router.push(`/patient/${c.patientId}`) }] : []),
        { text: 'Delete Case', destructive: true, onPress: () => Alert.alert('Delete this lab case?', '', [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { try { await send(`/api/app/lab/${c.id}`, undefined, 'DELETE'); load() } catch (x) { Alert.alert('Could not delete', (x as Error).message) } } }]) },
      ],
    })
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Lab Work" right={<BarIcon name="add" label="New Lab Case" onPress={() => setAdding(a => !a)} />} />
      <FlatList
        data={data ? list : []}
        keyExtractor={c => c.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 2 }}>
            {adding ? (
              <Card style={{ gap: 10 }}>
                <Text style={st.h}>New Lab Case</Text>
                {patient ? (
                  <Pressable onPress={() => setPatient(null)} style={st.picked}><Text style={st.name}>{patient.name}</Text><Ionicons name="close" size={18} color={C.mute} /></Pressable>
                ) : (
                  <>
                    <TextInput value={q} onChangeText={search} placeholder="Patient name or phone (optional)" placeholderTextColor={C.faint} style={st.input} />
                    {found.map(p => <Pressable key={p.id} onPress={() => { tap(); setPatient(p); setFound([]) }} style={st.found}><Text style={st.name}>{p.name}</Text><Text style={st.sub}>{p.phone}</Text></Pressable>)}
                  </>
                )}
                <View style={st.wrap}>{WORK.map(w => <Chip key={w} label={w} on={form.workType === w} onPress={() => setForm(f => ({ ...f, workType: w }))} />)}</View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput value={form.teeth} onChangeText={v => setForm(f => ({ ...f, teeth: v }))} placeholder="Tooth e.g. 36" placeholderTextColor={C.faint} style={[st.input, { flex: 1 }]} maxLength={60} />
                  <TextInput value={form.shade} onChangeText={v => setForm(f => ({ ...f, shade: v }))} placeholder="Shade e.g. A2" placeholderTextColor={C.faint} style={[st.input, { flex: 1 }]} maxLength={20} />
                </View>
                <TextInput value={form.labName} onChangeText={v => setForm(f => ({ ...f, labName: v }))} placeholder={lastLab?.labName ? `Lab: ${lastLab.labName}` : 'Lab name'} placeholderTextColor={C.faint} style={st.input} maxLength={120} />
                <TextInput value={form.labPhone} onChangeText={v => setForm(f => ({ ...f, labPhone: v }))} placeholder={lastLab?.labPhone ? `Lab phone: ${lastLab.labPhone}` : 'Lab phone'} placeholderTextColor={C.faint} keyboardType="phone-pad" style={st.input} maxLength={20} />
                <Text style={st.label}>Back In</Text>
                <View style={st.wrap}>{RETURN.map(([l, n]) => <Chip key={l} label={l} on={form.days === n} onPress={() => setForm(f => ({ ...f, days: n }))} />)}</View>
                <TextInput value={form.cost} onChangeText={v => setForm(f => ({ ...f, cost: v.replace(/[^\d]/g, '') }))} placeholder="Lab cost ₹ (optional)" placeholderTextColor={C.faint} keyboardType="number-pad" style={st.input} maxLength={8} />
                <Button label="Save, Sent Today" busy={busy} onPress={save} />
              </Card>
            ) : null}
            {data ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Chip label={`At the lab · ${open.length}`} on={tab === 'open'} onPress={() => setTab('open')} />
                <Chip label={`All · ${data.cases.length}`} on={tab === 'all'} onPress={() => setTab('all')} />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          error ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
            : !data ? <View style={{ gap: 8 }}>{[0, 1, 2].map(i => <Skeleton key={i} style={{ height: 70, borderRadius: R.card }} />)}</View>
            : <Card style={{ alignItems: 'center', paddingVertical: 22 }}><Text style={{ color: C.body, fontSize: 15 }}>{tab === 'open' ? 'Nothing at the lab right now.' : 'No lab cases yet.'}</Text></Card>
        }
        renderItem={({ item: c }) => {
          const s = STATUS[c.status] ?? STATUS.sent
          const late = (c.status === 'sent' || c.status === 'in_progress') && !!c.expected && c.expected < today
          return (
            <Pressable onPress={() => more(c)} style={st.row}>
              <View style={{ flex: 1 }}>
                <Text style={st.name} numberOfLines={1}>{c.workType}{c.teeth ? ` · ${c.teeth}` : ''}</Text>
                <Text style={st.sub} numberOfLines={1}>{[c.patientName, c.labName].filter(Boolean).join(' · ') || 'No patient linked'}</Text>
                {c.expected && c.status !== 'delivered' ? <Text style={[st.sub, late && { color: C.red, fontWeight: '700' }]}>{late ? 'Late, was due ' : 'Due '}{shortDate(c.expected)}</Text> : null}
              </View>
              <Text style={[st.pill, { backgroundColor: s.bg, color: s.fg }]}>{s.label}</Text>
            </Pressable>
          )
        }}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  h: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  label: { fontSize: 13, fontWeight: '700', color: C.mute },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink },
  picked: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.tealSoft, borderRadius: R.button, padding: 12 },
  found: { paddingVertical: 8, paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: R.card, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  name: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mute, marginTop: 1 },
  pill: { fontSize: 11.5, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
})
