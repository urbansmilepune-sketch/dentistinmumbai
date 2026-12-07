// Start a visit: complaint, tooth, findings, done today, prescription, next
// visit. Saves the same records as the dashboard's visit screen, then offers
// the bill for today and a WhatsApp summary for the patient.
// Treatment plans are still made on the dashboard.
import { useEffect, useMemo, useState } from 'react'
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../../components/ui'
import { TopBar } from '../../components/TopBar'
import { DayStrip } from '../../components/DayStrip'
import { api, send } from '../../lib/api'
import { addDays, isPast, longDate, whatsappUrl, type ClinicDay } from '../../lib/clinic'
import { slot } from '../../lib/format'
import { homeChanged } from '../../lib/useHome'
import { C, R } from '../../lib/theme'

interface Medicine { name: string; dosage: string; frequency: string; duration: string; instructions?: string }
interface Template { name: string; medicines: Medicine[]; advice: string; notes: string[]; mine: boolean }
interface Setup {
  today: string
  patient: { id: string; name: string; phone: string | null; allergies: string | null }
  checkIn: string | null
  suggestedDiagnoses: string[]
  diagnoses: string[]
  treatmentsFor: Record<string, string[]>
  treatments: Array<{ name: string; perTooth: boolean; fee: number }>
  templates: Template[]
  consultationFee: number
}
interface Saved { visitId: string; apptId: string | null; closed?: number; bill: Array<{ name: string; amount: number }>; message: string; warnings: string[] }
interface Line { key: number; name: string; amount: string }

const QUADRANTS: Array<[string, number[]]> = [
  ['Upper right', [18, 17, 16, 15, 14, 13, 12, 11]],
  ['Upper left', [21, 22, 23, 24, 25, 26, 27, 28]],
  ['Lower right', [48, 47, 46, 45, 44, 43, 42, 41]],
  ['Lower left', [31, 32, 33, 34, 35, 36, 37, 38]],
]
const REMIND: Array<[string, number]> = [['1 week', 7], ['2 weeks', 14], ['1 month', 30], ['3 months', 91], ['6 months', 182]]
const PAY: Array<[string, string]> = [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['bank', 'Bank'], ['later', 'Pay Later']]
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v])

export default function Visit() {
  const { patientId } = useLocalSearchParams<{ patientId: string }>()
  const [setup, setSetup] = useState<Setup | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tries, setTries] = useState(0)

  const [complaint, setComplaint] = useState('')
  const [teeth, setTeeth] = useState<number[]>([])
  const [dx, setDx] = useState<string[]>([])
  const [done, setDone] = useState<string[]>([])
  const [rxName, setRxName] = useState<string | null>(null)
  const [meds, setMeds] = useState<Medicine[]>([])
  const [rxNotes, setRxNotes] = useState<string[]>([])
  const [advice, setAdvice] = useState('')
  const [newMed, setNewMed] = useState({ name: '', frequency: '', duration: '' })
  const [mode, setMode] = useState<'none' | 'book' | 'remind'>('none')
  const [nextDate, setNextDate] = useState<string | null>(null)
  const [nextTime, setNextTime] = useState<string | null>(null)
  const [day, setDay] = useState<ClinicDay | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [saved, setSaved] = useState<Saved | null>(null)
  const [reviewQueued, setReviewQueued] = useState(false)
  // Ask for a Review (7 Dec 2026): on by default; off for a patient in pain or unhappy.
  const [askReview, setAskReview] = useState(true)
  const [apptSent, setApptSent] = useState(false)
  const [lines, setLines] = useState<Line[]>([])
  const [discount, setDiscount] = useState('')
  const [method, setMethod] = useState<string | null>(null)
  const [billBusy, setBillBusy] = useState(false)
  const [billError, setBillError] = useState<string | null>(null)
  const [billDone, setBillDone] = useState<{ total: number; paid: boolean } | 'skipped' | null>(null)

  useEffect(() => {
    let live = true
    setLoadError(null)
    api<Setup>(`/api/app/visit?patientId=${encodeURIComponent(patientId)}`)
      .then(r => {
        if (!live) return
        setSetup(r)
        if (r.checkIn) setComplaint(r.checkIn)
        if (r.suggestedDiagnoses[0]) setDx([r.suggestedDiagnoses[0]])
      })
      .catch(e => { if (live) setLoadError((e as Error).message) })
    return () => { live = false }
  }, [patientId, tries])

  // Free times for "Book the next visit".
  useEffect(() => {
    if (mode !== 'book' || !nextDate) return
    let live = true
    setDay(null)
    api<ClinicDay>(`/api/app/clinic?date=${nextDate}`).then(r => { if (live) setDay(r) }).catch(() => {})
    return () => { live = false }
  }, [mode, nextDate])

  const suggested = useMemo(() => new Set(dx.flatMap(d => setup?.treatmentsFor[d] || [])), [dx, setup])
  const bookDays = useMemo(() => (setup ? Array.from({ length: 21 }, (_, i) => addDays(setup.today, i)) : []), [setup])

  function pickTemplate(t: Template) {
    if (rxName === t.name) { setRxName(null); setMeds([]); setRxNotes([]); setAdvice(''); return }
    setRxName(t.name)
    setMeds(t.medicines)
    setRxNotes(t.notes)
    setAdvice(t.advice)
  }

  function addMed() {
    const name = newMed.name.trim()
    if (!name) return
    const med: Medicine = { name, dosage: '', frequency: newMed.frequency.trim(), duration: newMed.duration.trim() }
    setMeds(m => [...m, med])
    if (!rxName) setRxName('Prescription')
    const a = (setup?.patient.allergies || '').toLowerCase()
    if (a && a.split(/[,;]/).some(w => w.trim().length > 3 && name.toLowerCase().includes(w.trim()))) {
      setRxNotes(n => [...n, `Check ${name}: allergy noted (${setup?.patient.allergies}).`])
    }
    setNewMed({ name: '', frequency: '', duration: '' })
  }

  async function save() {
    if (!setup) return
    setError(null)
    if (done.some(n => setup.treatments.find(t => t.name === n)?.perTooth) && !teeth.length) return setError('Tap the tooth for the treatment done today.')
    if (mode !== 'none' && !nextDate) return setError('Pick a day for the next visit.')
    if (mode === 'book' && !nextTime) return setError('Pick a time for the next visit.')
    setSaving(true)
    try {
      const r = await send<Saved>('/api/app/visit', {
        patientId, complaint, teeth, diagnoses: dx, done, medicines: meds, advice, rxName,
        next: { mode, date: nextDate, time: nextTime },
      })
      // Same follow-ups as the dashboard, best-effort.
      setReviewQueued(false); setApptSent(false)
      if (r.apptId) send<{ sent?: boolean }>(`/api/dentist/appointments/${r.apptId}/notify`).then(n => setApptSent(!!n?.sent)).catch(() => {})
      if (askReview) send<{ queued?: boolean }>('/api/dentist/review-requests/visit', { visit_id: r.visitId }).then(q => setReviewQueued(!!q?.queued)).catch(() => {})
      homeChanged()
      tap()
      setLines(r.bill.map((b, i) => ({ key: i, name: b.name, amount: b.amount ? String(b.amount) : '' })))
      setSaved(r)
    } catch (e) {
      Alert.alert('Could not save the visit', (e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const subtotal = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0)
  const disc = Math.min(Math.max(Number(discount) || 0, 0), subtotal)
  const total = subtotal - disc

  async function saveBill() {
    setBillError(null)
    const items = lines.filter(l => l.name.trim() || Number(l.amount) > 0)
    if (!items.length) return setBillError('Add at least one item, or tap Skip.')
    if (items.some(l => !l.name.trim())) return setBillError('Type a name for each item.')
    if (items.some(l => !(Number(l.amount) > 0))) return setBillError('Type an amount for each item, or remove it.')
    if (!method) return setBillError('Tap how the patient paid, or Pay later.')
    setBillBusy(true)
    try {
      const r = await send<{ total: number; paid: boolean }>('/api/app/bills', {
        patientId, items: items.map(l => ({ name: l.name.trim(), amount: Number(l.amount) })), discount: disc, method,
      })
      homeChanged()
      tap()
      setBillDone({ total: r.total, paid: r.paid })
    } catch (e) {
      setBillError((e as Error).message)
    } finally {
      setBillBusy(false)
    }
  }

  function whatsapp() {
    if (!saved || !setup?.patient.phone) return
    let msg = saved.message
    if (billDone && billDone !== 'skipped') {
      const items = lines.filter(l => Number(l.amount) > 0).map(l => `${l.name} ${inr(Number(l.amount))}`).join(', ')
      msg += `\nToday's bill: ${items}.${disc > 0 ? ` Discount ${inr(disc)}.` : ''} ${billDone.paid ? `Paid ${inr(billDone.total)}. Thank you.` : `Amount due ${inr(billDone.total)}.`}`
    }
    Linking.openURL(`${whatsappUrl(setup.patient.phone)}?text=${encodeURIComponent(msg)}`)
  }

  if (loadError && !setup) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
        <TopBar title="Visit" />
        <View style={{ padding: 12 }}>
          <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{loadError}</Text><Button label="Try Again" kind="ghost" onPress={() => setTries(n => n + 1)} /></Card>
        </View>
      </SafeAreaView>
    )
  }
  if (!setup) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
        <TopBar title="Visit" />
        <View style={{ padding: 12, gap: 12 }}>{[80, 120, 160, 140].map((h, i) => <Skeleton key={i} style={{ height: h, borderRadius: R.card }} />)}</View>
      </SafeAreaView>
    )
  }

  const p = setup.patient

  // ---- After saving: bill, then WhatsApp summary ---------------------------
  if (saved) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
        <TopBar title={p.name} onBack={() => router.back()} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
            <View style={st.okBox}>
              <Ionicons name="checkmark-circle" size={24} color="#166534" />
              <Text style={st.okText}>Visit Saved</Text>
            </View>
            {saved.closed ? <Text style={st.note}>Today&apos;s appointment is marked Done.</Text> : null}
            {apptSent ? <Text style={st.note}>Next visit time sent to {p.name} on WhatsApp.</Text> : null}
            {reviewQueued ? <Text style={st.note}>{p.name} will get a WhatsApp asking them to rate today&apos;s visit.</Text> : null}
            {saved.warnings.map(w => <Text key={w} style={st.warn}>{w}</Text>)}

            {!billDone ? (
              <Card style={{ gap: 10 }}>
                <Text style={st.h}>Today&apos;s Bill</Text>
                {lines.map(l => (
                  <View key={l.key} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <TextInput value={l.name} onChangeText={v => setLines(ls => ls.map(x => x.key === l.key ? { ...x, name: v } : x))}
                      placeholder="Item" placeholderTextColor={C.faint} style={[st.input, { flex: 1 }]} maxLength={120} />
                    <TextInput value={l.amount} onChangeText={v => setLines(ls => ls.map(x => x.key === l.key ? { ...x, amount: v.replace(/[^\d]/g, '') } : x))}
                      placeholder="₹" placeholderTextColor={C.faint} keyboardType="number-pad" style={[st.input, st.amount]} maxLength={8} />
                    <Pressable onPress={() => { tap(); setLines(ls => ls.filter(x => x.key !== l.key)) }} hitSlop={8} accessibilityLabel="Remove item">
                      <Ionicons name="close-circle" size={22} color={C.faint} />
                    </Pressable>
                  </View>
                ))}
                <Pressable onPress={() => { tap(); setLines(ls => [...ls, { key: Date.now(), name: '', amount: '' }]) }} hitSlop={6}>
                  <Text style={st.link}>+ Add Item</Text>
                </Pressable>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[st.sub, { flex: 1 }]}>Discount</Text>
                  <TextInput value={discount} onChangeText={v => setDiscount(v.replace(/[^\d]/g, ''))} placeholder="₹0" placeholderTextColor={C.faint}
                    keyboardType="number-pad" style={[st.input, st.amount]} maxLength={8} />
                </View>
                <View style={st.totalRow}>
                  <Text style={st.totalLabel}>Total</Text>
                  <Text style={st.totalN}>{inr(total)}</Text>
                </View>
                <Text style={st.label}>Paid by</Text>
                <View style={st.wrap}>{PAY.map(([k, label]) => <Chip key={k} label={label} on={method === k} onPress={() => setMethod(k)} />)}</View>
                {billError ? <Text style={st.err}>{billError}</Text> : null}
                <Button label="Save Bill" busy={billBusy} onPress={saveBill} />
                <Pressable onPress={() => { tap(); setBillDone('skipped') }} hitSlop={6}><Text style={st.skip}>Skip, No Bill Today</Text></Pressable>
              </Card>
            ) : billDone !== 'skipped' ? (
              <Card style={{ gap: 4 }}>
                <Text style={st.h}>Bill Saved</Text>
                <Text style={st.sub}>{billDone.paid ? `Paid ${inr(billDone.total)}` : `${inr(billDone.total)} unpaid. It shows in Bills.`}</Text>
              </Card>
            ) : null}

            {billDone ? (
              <>
                {p.phone ? (
                  <Button label="Send Summary on WhatsApp" kind="ghost" icon={<Ionicons name="logo-whatsapp" size={18} color={C.whatsapp} />} onPress={whatsapp} />
                ) : null}
                <Button label="Done" onPress={() => router.back()} />
              </>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    )
  }

  // ---- The visit form ------------------------------------------------------
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar title={`Visit · ${p.name}`} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {p.allergies ? (
            <View style={st.allergy}>
              <Ionicons name="warning" size={18} color="#991B1B" />
              <Text style={st.allergyText}>Allergic: {p.allergies}</Text>
            </View>
          ) : null}

          <Card style={{ gap: 8 }}>
            <Text style={st.h}>Complaint</Text>
            <TextInput value={complaint} onChangeText={setComplaint} placeholder="e.g. Pain in lower left back tooth for 3 days" placeholderTextColor={C.faint}
              style={[st.input, { minHeight: 60, textAlignVertical: 'top', paddingTop: 12 }]} multiline maxLength={500} />
          </Card>

          <Card style={{ gap: 8 }}>
            <Text style={st.h}>Tooth {teeth.length ? <Text style={st.sub}>· {teeth.join(', ')}</Text> : null}</Text>
            {QUADRANTS.map(([label, row]) => (
              <View key={label} style={{ gap: 4 }}>
                <Text style={st.quad}>{label}</Text>
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  {row.map(n => {
                    const on = teeth.includes(n)
                    return (
                      <Pressable key={n} onPress={() => { tap(); setTeeth(t => toggle(t, n)) }} style={[st.tooth, on && st.toothOn]} accessibilityLabel={`Tooth ${n}`} accessibilityState={{ selected: on }}>
                        <Text style={[st.toothText, on && { color: '#fff' }]}>{n}</Text>
                      </Pressable>
                    )
                  })}
                </View>
              </View>
            ))}
          </Card>

          <Card style={{ gap: 8 }}>
            <Text style={st.h}>What You Found</Text>
            <View style={st.wrap}>{setup.diagnoses.map(d => <Chip key={d} label={d} on={dx.includes(d)} onPress={() => setDx(x => toggle(x, d))} />)}</View>
          </Card>

          <Card style={{ gap: 8 }}>
            <Text style={st.h}>Done Today</Text>
            <Text style={st.sub}>Leave empty for a consultation only.{suggested.size ? ' Suggested ones are marked ★.' : ''}</Text>
            <View style={st.wrap}>
              {setup.treatments.map(t => (
                <Chip key={t.name} label={`${suggested.has(t.name) ? '★ ' : ''}${t.name}`} on={done.includes(t.name)} onPress={() => setDone(x => toggle(x, t.name))} />
              ))}
            </View>
          </Card>

          <Card style={{ gap: 8 }}>
            <Text style={st.h}>Prescription</Text>
            <View style={st.wrap}>
              {setup.templates.filter(t => t.medicines.length).map(t => <Chip key={t.name} label={t.mine ? `${t.name} (mine)` : t.name} on={rxName === t.name} onPress={() => pickTemplate(t)} />)}
            </View>
            {rxNotes.map(n => <Text key={n} style={st.warn}>{n}</Text>)}
            {meds.map((m, i) => (
              <View key={`${m.name}-${i}`} style={st.med}>
                <View style={{ flex: 1 }}>
                  <Text style={st.medName}>{[m.name, m.dosage].filter(Boolean).join(' ')}</Text>
                  <Text style={st.sub}>{[m.frequency, m.duration, m.instructions].filter(Boolean).join(' · ')}</Text>
                </View>
                <Pressable onPress={() => { tap(); setMeds(ms => ms.filter((_, j) => j !== i)) }} hitSlop={8} accessibilityLabel={`Remove ${m.name}`}>
                  <Ionicons name="close-circle" size={22} color={C.faint} />
                </Pressable>
              </View>
            ))}
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TextInput value={newMed.name} onChangeText={v => setNewMed(m => ({ ...m, name: v }))} placeholder="Add medicine" placeholderTextColor={C.faint} style={[st.input, { flex: 1 }]} maxLength={120} />
              <TextInput value={newMed.frequency} onChangeText={v => setNewMed(m => ({ ...m, frequency: v }))} placeholder="1-0-1" placeholderTextColor={C.faint} style={[st.input, { width: 70 }]} maxLength={20} />
              <TextInput value={newMed.duration} onChangeText={v => setNewMed(m => ({ ...m, duration: v }))} placeholder="5 days" placeholderTextColor={C.faint} style={[st.input, { width: 74 }]} maxLength={20} />
            </View>
            {newMed.name.trim() ? <Button label={`Add ${newMed.name.trim()}`} kind="light" onPress={addMed} /> : null}
            {meds.length ? (
              <TextInput value={advice} onChangeText={setAdvice} placeholder="Advice for the patient (optional)" placeholderTextColor={C.faint}
                style={[st.input, { minHeight: 56, textAlignVertical: 'top', paddingTop: 12 }]} multiline maxLength={1000} />
            ) : null}
          </Card>

          <Card style={{ gap: 8 }}>
            <Text style={st.h}>Next Visit</Text>
            <View style={st.wrap}>
              <Chip label="Not Needed" on={mode === 'none'} onPress={() => { setMode('none'); setNextDate(null); setNextTime(null) }} />
              <Chip label="Book a Time" on={mode === 'book'} onPress={() => { setMode('book'); setNextDate(addDays(setup.today, 7)); setNextTime(null) }} />
              <Chip label="WhatsApp Reminder" on={mode === 'remind'} onPress={() => { setMode('remind'); setNextDate(null); setNextTime(null) }} />
            </View>
            {mode === 'book' && nextDate ? (
              <>
                <DayStrip days={bookDays} today={setup.today} value={nextDate} onChange={d => { setNextDate(d); setNextTime(null) }} />
                {!day ? <Skeleton style={{ height: 110, borderRadius: R.card }} /> : day.closed ? (
                  <Text style={st.sub}>The clinic is closed on {longDate(day.date)}. Pick another day.</Text>
                ) : (
                  <View style={st.grid}>
                    {day.slots.filter(s => !isPast(day.date, s.time, day.today)).map(s => {
                      const on = nextTime === s.time
                      return (
                        <Pressable key={s.time} disabled={s.taken} onPress={() => { tap(); setNextTime(s.time) }} style={[st.slot, s.taken && st.slotOff, on && st.slotOn]}>
                          <Text style={[st.slotText, s.taken && { color: C.faint, textDecorationLine: 'line-through' }, on && { color: '#fff' }]}>{slot(s.time)}</Text>
                        </Pressable>
                      )
                    })}
                  </View>
                )}
                <Text style={st.sub}>The patient gets a WhatsApp with the day and time.</Text>
              </>
            ) : null}
            {mode === 'remind' ? (
              <>
                <View style={st.wrap}>
                  {REMIND.map(([label, n]) => { const d = addDays(setup.today, n); return <Chip key={label} label={label} on={nextDate === d} onPress={() => setNextDate(d)} /> })}
                </View>
                {nextDate ? <Text style={st.sub}>WhatsApp reminder on {longDate(nextDate)}. It shows in Recalls.</Text> : null}
              </>
            ) : null}
          </Card>

          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={st.h}>Ask for a Review</Text>
              <Text style={st.sub}>{askReview ? `${p.name} gets a WhatsApp asking them to rate today’s visit.` : 'No review request for this visit.'}</Text>
            </View>
            <Switch value={askReview} onValueChange={v => { tap(); setAskReview(v) }} trackColor={{ true: C.teal, false: C.line }} thumbColor="#fff" accessibilityLabel="Ask for a Review" />
          </Card>

          {error ? <Text style={st.err}>{error}</Text> : null}
        </ScrollView>
        <View style={st.foot}>
          <Button label="Save Visit" busy={saving} onPress={save} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  h: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  sub: { fontSize: 13, color: C.mute, fontWeight: '500' },
  label: { fontSize: 13, fontWeight: '700', color: C.mute },
  quad: { fontSize: 11.5, fontWeight: '700', color: C.faint },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 46, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 15.5, color: C.ink, backgroundColor: '#fff' },
  amount: { width: 92, textAlign: 'right', fontWeight: '700' },
  allergy: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: C.redSoft, borderRadius: R.card, padding: 12 },
  allergyText: { flex: 1, color: '#991B1B', fontWeight: '800', fontSize: 14.5 },
  tooth: { flex: 1, height: 38, borderRadius: 8, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  toothOn: { backgroundColor: C.tealDark, borderColor: C.tealDark },
  toothText: { fontSize: 13, fontWeight: '700', color: C.ink },
  med: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.bg, borderRadius: 12, padding: 10 },
  medName: { fontSize: 15, fontWeight: '700', color: C.ink },
  warn: { fontSize: 13, color: C.amberInk, backgroundColor: C.amberSoft, borderRadius: 10, padding: 8, overflow: 'hidden' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { width: '31.5%', height: 48, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  slotOff: { backgroundColor: C.bg, borderColor: C.bg },
  slotOn: { backgroundColor: C.tealDark, borderColor: C.tealDark },
  slotText: { fontSize: 15, fontWeight: '700', color: C.ink },
  err: { color: C.red, fontSize: 14 },
  foot: { padding: 12, backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  okBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#DCFCE7', borderRadius: R.card, padding: 14 },
  note: { fontSize: 13.5, color: C.body, backgroundColor: '#fff', borderRadius: 10, padding: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, overflow: 'hidden' },
  okText: { fontSize: 16, fontWeight: '800', color: '#166534' },
  link: { fontSize: 14.5, fontWeight: '700', color: C.tealDark },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingTop: 10 },
  totalLabel: { fontSize: 15, fontWeight: '700', color: C.body },
  totalN: { fontSize: 22, fontWeight: '800', color: C.ink },
  skip: { fontSize: 14, fontWeight: '700', color: C.mute, textAlign: 'center', paddingVertical: 6 },
})
