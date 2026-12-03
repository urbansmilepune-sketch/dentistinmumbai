// Treatment plans for one patient: make a new plan (steps from the clinic's
// treatments and fees, tooth numbers, cost), send it to the patient on
// WhatsApp, record their answer, tick off sittings, and make a bill from it.
// Same plans as the dashboard's Treatment plan page.
import { useCallback, useState } from 'react'
import { Alert, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../../components/ui'
import { TopBar, BarIcon } from '../../components/TopBar'
import { showActions } from '../../components/ActionSheet'
import { api, send } from '../../lib/api'
import { shortDate, whatsappUrl } from '../../lib/clinic'
import { clearHomeMemory } from '../../lib/useHome'
import { C, R } from '../../lib/theme'

interface Step { id: string; n: number; name: string; teeth: string | null; cost: number; status: string }
interface Plan { id: string; title: string; status: string; notes: string | null; created: string; total: number; steps: Step[]; done: number }
interface Treatment { name: string; perTooth: boolean; fee: number }
interface Data { patient: { id: string; name: string; phone: string | null }; clinic: string; plans: Plan[]; treatments: Treatment[] }
interface Draft { key: number; name: string; teeth: string; cost: string }

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`
const PLAN: Record<string, { label: string; bg: string; fg: string }> = {
  draft: { label: 'Draft', bg: '#F3F4F6', fg: '#374151' },
  presented: { label: 'Patient said later', bg: '#DBEAFE', fg: '#1D4ED8' },
  accepted: { label: 'Agreed', bg: '#DCFCE7', fg: '#166534' },
  declined: { label: 'Declined', bg: '#FEE2E2', fg: '#991B1B' },
  in_progress: { label: 'In progress', bg: '#FEF3C7', fg: '#92400E' },
  completed: { label: 'Completed', bg: '#E0E7FF', fg: '#4338CA' },
}
const STEP_LABEL: Record<string, string> = { pending: 'To do', scheduled: 'Booked', completed: 'Done', skipped: 'Skipped' }
let seq = 1

export default function PlansForPatient() {
  const { patientId, add } = useLocalSearchParams<{ patientId: string; add?: string }>()
  const [d, setD] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [creating, setCreating] = useState(add === '1')
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [addFor, setAddFor] = useState<string | null>(null)
  const [one, setOne] = useState<Draft>({ key: 0, name: '', teeth: '', cost: '' })
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try { setD(await api<Data>(`/api/app/treatment-plans?patientId=${patientId}`)); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [patientId])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const replace = (p: Plan | null) => { if (p) setD(x => x && { ...x, plans: x.plans.map(o => o.id === p.id ? p : o) }) }
  const feeOf = (name: string) => d?.treatments.find(t => t.name === name)?.fee || 0

  async function act(plan: Plan, body: Record<string, unknown>, what: string) {
    setBusy(plan.id)
    try {
      const r = await send<{ plan: Plan | null; bill?: { no: string; total: number } }>(`/api/app/treatment-plans/${plan.id}`, body)
      replace(r.plan); tap(); clearHomeMemory()
      return r
    } catch (e) { Alert.alert(`Could not ${what}`, (e as Error).message); return null }
    finally { setBusy(null) }
  }

  async function create() {
    const steps = drafts.map(s => ({ name: s.name.trim(), teeth: s.teeth, cost: Number(s.cost.replace(/[^\d]/g, '')) || 0 }))
    if (steps.some(s => !s.name)) return Alert.alert('Type a treatment for each step')
    if (!steps.length) return Alert.alert('Add at least one treatment')
    setBusy('new')
    try {
      await send('/api/app/treatment-plans', { patientId, title: title.trim() || 'Treatment plan', notes: notes.trim(), steps })
      tap(); setCreating(false); setTitle(''); setNotes(''); setDrafts([]); clearHomeMemory()
      await load()
    } catch (e) { Alert.alert('Could not save the plan', (e as Error).message) }
    finally { setBusy(null) }
  }

  async function addStep(plan: Plan) {
    if (!one.name.trim()) return Alert.alert('Type the treatment')
    const r = await act(plan, { action: 'addStep', step: { name: one.name.trim(), teeth: one.teeth, cost: Number(one.cost.replace(/[^\d]/g, '')) || 0 } }, 'add the step')
    if (r) { setAddFor(null); setOne({ key: 0, name: '', teeth: '', cost: '' }) }
  }

  function sendToPatient(plan: Plan) {
    if (!d?.patient.phone) return Alert.alert('No phone number', 'Add the patient’s mobile number first.')
    const lines = plan.steps.map(s => `${s.n}. ${s.name}${s.teeth ? ` (tooth ${s.teeth})` : ''}${s.cost ? `: ${inr(s.cost)}` : ''}`)
    const msg = [`Hello ${d.patient.name}, here is your treatment plan from ${d.clinic || 'our clinic'}:`, '', `*${plan.title}*`, ...lines, '', `Total: ${inr(plan.total)}`, plan.notes ? `\n${plan.notes}` : '', '', 'Reply here to book your first sitting.'].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n')
    Linking.openURL(`${whatsappUrl(d.patient.phone)}?text=${encodeURIComponent(msg)}`)
  }

  function planMenu(plan: Plan) {
    tap()
    const status = (s: string, label: string) => ({ text: label, onPress: () => { act(plan, { action: 'status', status: s }, 'update the plan') } })
    showActions({
      title: plan.title, message: `${PLAN[plan.status]?.label || plan.status} · ${inr(plan.total)}`,
      options: [
        { text: 'Send to patient on WhatsApp', onPress: () => sendToPatient(plan) },
        ...(plan.status !== 'accepted' && plan.status !== 'in_progress' && plan.status !== 'completed' ? [status('accepted', 'Patient agreed')] : []),
        ...(plan.status === 'draft' || plan.status === 'accepted' ? [status('presented', 'Patient said later')] : []),
        ...(plan.status !== 'declined' && plan.status !== 'completed' ? [status('declined', 'Patient declined')] : []),
        ...(plan.status === 'declined' ? [status('draft', 'Back to draft')] : []),
        { text: 'Add a step', onPress: () => { setAddFor(plan.id); setOne({ key: 0, name: '', teeth: '', cost: '' }) } },
        { text: 'Make a bill from this plan', onPress: () => Alert.alert('Make a bill?', `An unpaid bill of ${inr(plan.steps.filter(s => s.status !== 'skipped').reduce((a, s) => a + s.cost, 0))} for this plan’s steps.`, [
          { text: 'Not now', style: 'cancel' },
          { text: 'Make bill', onPress: async () => { const r = await act(plan, { action: 'bill' }, 'make the bill'); if (r?.bill) Alert.alert('Bill made', `${r.bill.no} · ${inr(r.bill.total)} · unpaid. Find it in Bills.`) } },
        ]) },
        { text: 'Delete plan', destructive: true, onPress: () => Alert.alert('Delete this plan?', 'This cannot be undone.', [
          { text: 'Keep', style: 'cancel' },
          { text: 'Delete', style: 'destructive', onPress: async () => {
            try { await send(`/api/app/treatment-plans/${plan.id}`, undefined, 'DELETE'); clearHomeMemory(); setD(x => x && { ...x, plans: x.plans.filter(p => p.id !== plan.id) }) }
            catch (e) { Alert.alert('Could not delete', (e as Error).message) }
          } },
        ]) },
      ],
    })
  }

  function stepMenu(plan: Plan, s: Step) {
    tap()
    const to = (status: string, label: string) => ({ text: label, onPress: () => { act(plan, { action: 'step', stepId: s.id, status }, 'update the step') } })
    showActions({
      title: `${s.n}. ${s.name}`, message: [s.teeth ? `Tooth ${s.teeth}` : null, s.cost ? inr(s.cost) : null, STEP_LABEL[s.status]].filter(Boolean).join(' · '),
      options: [
        ...(s.status !== 'completed' ? [to('completed', 'Mark done')] : []),
        ...(s.status === 'pending' ? [to('scheduled', 'Mark as booked')] : []),
        ...(s.status !== 'pending' ? [to('pending', 'Back to to-do')] : []),
        ...(s.status !== 'skipped' ? [to('skipped', 'Skip this step')] : []),
        { text: 'Remove step', destructive: true, onPress: () => { act(plan, { action: 'deleteStep', stepId: s.id }, 'remove the step') } },
      ],
    })
  }

  const pickTreatment = (t: Treatment) => { tap(); setDrafts(x => [...x, { key: seq++, name: t.name, teeth: '', cost: t.fee ? String(t.fee) : '' }]) }
  const total = drafts.reduce((a, s) => a + (Number(s.cost.replace(/[^\d]/g, '')) || 0), 0)

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title={d ? `Plans · ${d.patient.name}` : 'Treatment plans'} right={<BarIcon name="add" label="New plan" onPress={() => setCreating(c => !c)} />} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
      >
        {error && !d ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try again" kind="ghost" onPress={load} /></Card>
          : !d ? [0, 1].map(i => <Skeleton key={i} style={{ height: 140, borderRadius: R.card }} />)
          : (
            <>
              {creating ? (
                <Card style={{ gap: 10 }}>
                  <Text style={st.h}>New treatment plan</Text>
                  <TextInput value={title} onChangeText={setTitle} placeholder="Plan name (e.g. Full mouth rehab)" placeholderTextColor={C.faint} style={st.input} maxLength={160} />
                  <Text style={st.label}>Tap to add treatments</Text>
                  <View style={st.wrap}>
                    {d.treatments.map(t => <Chip key={t.name} label={t.fee ? `${t.name} · ${inr(t.fee)}` : t.name} onPress={() => pickTreatment(t)} />)}
                    <Chip label="+ Other" onPress={() => { tap(); setDrafts(x => [...x, { key: seq++, name: '', teeth: '', cost: '' }]) }} />
                  </View>
                  {drafts.map((s, i) => (
                    <View key={s.key} style={st.draft}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text style={st.num}>{i + 1}</Text>
                        <TextInput value={s.name} onChangeText={v => setDrafts(x => x.map(o => o.key === s.key ? { ...o, name: v } : o))} placeholder="Treatment" placeholderTextColor={C.faint} style={[st.input, { flex: 1 }]} maxLength={160} />
                        <Pressable hitSlop={8} onPress={() => setDrafts(x => x.filter(o => o.key !== s.key))} accessibilityLabel="Remove step"><Ionicons name="close-circle" size={22} color={C.faint} /></Pressable>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 8, paddingLeft: 30 }}>
                        <TextInput value={s.teeth} onChangeText={v => setDrafts(x => x.map(o => o.key === s.key ? { ...o, teeth: v } : o))} placeholder="Tooth (e.g. 36, 37)" placeholderTextColor={C.faint} style={[st.input, { flex: 1 }]} maxLength={80} />
                        <TextInput value={s.cost} onChangeText={v => setDrafts(x => x.map(o => o.key === s.key ? { ...o, cost: v } : o))} placeholder="₹ Cost" placeholderTextColor={C.faint} style={[st.input, { width: 110 }]} keyboardType="number-pad" maxLength={9} />
                      </View>
                      {feeOf(s.name) && d.treatments.find(t => t.name === s.name)?.perTooth ? <Text style={[st.sub, { paddingLeft: 30 }]}>{inr(feeOf(s.name))} is per tooth. Change the cost for more teeth.</Text> : null}
                    </View>
                  ))}
                  <TextInput value={notes} onChangeText={setNotes} placeholder="Note for the patient (optional)" placeholderTextColor={C.faint} style={[st.input, { minHeight: 64, textAlignVertical: 'top', paddingTop: 10 }]} multiline maxLength={2000} />
                  {drafts.length ? <Text style={st.total}>Total {inr(total)}</Text> : null}
                  <Button label="Save plan" busy={busy === 'new'} onPress={create} />
                  <Button label="Cancel" kind="ghost" onPress={() => setCreating(false)} />
                </Card>
              ) : null}

              {d.plans.length === 0 && !creating ? (
                <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 24 }}>
                  <Ionicons name="clipboard-outline" size={32} color={C.faint} />
                  <Text style={{ color: C.body, fontSize: 15, textAlign: 'center' }}>No treatment plans yet for {d.patient.name}.</Text>
                  <Button label="Make a plan" kind="ghost" onPress={() => setCreating(true)} />
                </Card>
              ) : null}

              {d.plans.map(plan => {
                const meta = PLAN[plan.status] || PLAN.draft
                return (
                  <Card key={plan.id} style={{ gap: 8, opacity: busy === plan.id ? 0.6 : 1 }}>
                    <Pressable onPress={() => planMenu(plan)} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={st.h}>{plan.title}</Text>
                        <Text style={st.sub}>{shortDate(plan.created)} · {plan.steps.length ? `${plan.done} of ${plan.steps.length} done · ` : ''}{inr(plan.total)}</Text>
                      </View>
                      <Text style={[st.pill, { backgroundColor: meta.bg, color: meta.fg }]}>{meta.label}</Text>
                      <Ionicons name="ellipsis-vertical" size={18} color={C.mute} />
                    </Pressable>
                    {plan.steps.map(s => (
                      <Pressable key={s.id} onPress={() => stepMenu(plan, s)} style={st.step}>
                        <Ionicons name={s.status === 'completed' ? 'checkmark-circle' : s.status === 'skipped' ? 'remove-circle-outline' : s.status === 'scheduled' ? 'calendar-outline' : 'ellipse-outline'} size={20} color={s.status === 'completed' ? '#16A34A' : C.mute} />
                        <View style={{ flex: 1 }}>
                          <Text style={[st.stepName, s.status === 'skipped' && { textDecorationLine: 'line-through', color: C.mute }]}>{s.name}</Text>
                          {s.teeth ? <Text style={st.sub}>Tooth {s.teeth}</Text> : null}
                        </View>
                        <Text style={st.cost}>{s.cost ? inr(s.cost) : ''}</Text>
                      </Pressable>
                    ))}
                    {plan.notes ? <Text style={st.sub}>{plan.notes}</Text> : null}
                    {addFor === plan.id ? (
                      <View style={{ gap: 8, paddingTop: 4 }}>
                        <View style={st.wrap}>{d.treatments.map(t => <Chip key={t.name} label={t.name} on={one.name === t.name} onPress={() => setOne(o => ({ ...o, name: t.name, cost: t.fee ? String(t.fee) : o.cost }))} />)}</View>
                        <TextInput value={one.name} onChangeText={v => setOne(o => ({ ...o, name: v }))} placeholder="Treatment" placeholderTextColor={C.faint} style={st.input} maxLength={160} />
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <TextInput value={one.teeth} onChangeText={v => setOne(o => ({ ...o, teeth: v }))} placeholder="Tooth" placeholderTextColor={C.faint} style={[st.input, { flex: 1 }]} maxLength={80} />
                          <TextInput value={one.cost} onChangeText={v => setOne(o => ({ ...o, cost: v }))} placeholder="₹ Cost" placeholderTextColor={C.faint} style={[st.input, { width: 110 }]} keyboardType="number-pad" maxLength={9} />
                        </View>
                        <Button label="Add step" busy={busy === plan.id} onPress={() => addStep(plan)} />
                        <Button label="Cancel" kind="ghost" onPress={() => setAddFor(null)} />
                      </View>
                    ) : (
                      <View style={{ flexDirection: 'row', gap: 8, paddingTop: 2 }}>
                        <Button label="Send on WhatsApp" kind="light" style={{ flex: 1 }} icon={<Ionicons name="logo-whatsapp" size={17} color={C.whatsapp} />} onPress={() => sendToPatient(plan)} />
                        {plan.status !== 'completed' && plan.status !== 'declined'
                          ? <Button label="Book sitting" kind="light" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/walkin', params: { name: d.patient.name, phone: d.patient.phone || '' } })} />
                          : null}
                      </View>
                    )}
                  </Card>
                )
              })}
            </>
          )}
      </ScrollView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  h: { fontSize: 16, fontWeight: '800', color: C.ink },
  label: { fontSize: 12.5, fontWeight: '800', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.4 },
  sub: { fontSize: 13, color: C.mute, marginTop: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 46, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 15.5, color: C.ink },
  draft: { gap: 6, paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  num: { width: 22, fontSize: 15, fontWeight: '800', color: C.mute, textAlign: 'center' },
  total: { fontSize: 16, fontWeight: '800', color: C.ink, textAlign: 'right' },
  pill: { fontSize: 11.5, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  stepName: { fontSize: 15, fontWeight: '600', color: C.ink },
  cost: { fontSize: 14.5, fontWeight: '700', color: C.ink },
})
