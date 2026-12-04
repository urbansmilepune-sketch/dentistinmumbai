// One bill (Phase 2 front desk, Dec 2026), like the dashboard's Billing:
//  - /bill?id=...                    the bill: items, totals, Share PDF on
//                                     WhatsApp, Open PDF, Mark Paid, Edit.
//  - /bill?patientId=...&name=...    New Bill for that patient.
//  - /bill                            New Bill, pick the patient first.
// Items have a quantity and price; discount comes off first, then optional
// GST at 18%, the same sums as the website.
import { useCallback, useEffect, useState } from 'react'
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { shortDate, whatsappUrl } from '../lib/clinic'
import { clearHomeMemory } from '../lib/useHome'
import { C, R } from '../lib/theme'

interface Item { name: string; qty: string; amount: string; planStepId?: string }
interface Bill {
  id: string; no: string; date: string; notes: string; status: string; method: string | null
  patientId: string | null; patientName: string; phone: string | null
  items: Array<{ name: string; qty: number; amount: number; planStepId?: string }>
  subtotal: number; discount: number; gst: boolean; gstAmount: number; total: number; clinic: string; pdfUrl: string | null
}
interface Pt { id: string; name: string; phone: string | null }

const METHODS: Array<[string, string]> = [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['bank', 'Bank']]
const inr = (n: number) => `₹${(Math.round(n * 100) / 100).toLocaleString('en-IN')}`
const num = (v: string) => Number(String(v).replace(/[^\d.]/g, '')) || 0
const blank = (): Item => ({ name: '', qty: '1', amount: '' })

export default function BillScreen() {
  const p = useLocalSearchParams<{ id?: string; patientId?: string; name?: string }>()
  const [bill, setBill] = useState<Bill | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [editing, setEditing] = useState(!p.id)
  const [patient, setPatient] = useState<Pt | null>(p.patientId ? { id: p.patientId, name: p.name || 'Patient', phone: null } : null)
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Pt[]>([])
  const [items, setItems] = useState<Item[]>([blank()])
  const [discount, setDiscount] = useState('')
  const [gst, setGst] = useState(false)
  const [notes, setNotes] = useState('')
  const [method, setMethod] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [payOpen, setPayOpen] = useState(false)

  const load = useCallback(async (id: string) => {
    try {
      const b = await api<Bill>(`/api/app/bills/${id}`)
      setBill(b); setLoadError(null)
      setItems(b.items.length ? b.items.map(i => ({ name: i.name, qty: String(i.qty), amount: String(i.amount), planStepId: i.planStepId })) : [blank()])
      setDiscount(b.discount ? String(b.discount) : ''); setGst(b.gst); setNotes(b.notes || '')
      setMethod(b.status === 'paid' ? (b.method || 'cash') : 'later')
    } catch (e) { setLoadError((e as Error).message) }
  }, [])
  useEffect(() => { if (p.id) load(p.id) }, [p.id, load])

  async function search(v: string) {
    setQ(v)
    if (v.trim().length < 2) return setFound([])
    try { const r = await api<{ patients: Pt[] }>(`/api/app/patients?q=${encodeURIComponent(v.trim())}`); setFound(r.patients.slice(0, 6)) } catch { setFound([]) }
  }

  const subtotal = items.reduce((s, i) => s + num(i.qty) * num(i.amount), 0)
  const disc = Math.min(num(discount), subtotal)
  const gstAmt = gst ? +((subtotal - disc) * 0.18).toFixed(2) : 0
  const total = subtotal - disc + gstAmt
  const setItem = (n: number, k: keyof Item, v: string) => setItems(list => list.map((it, i) => (i === n ? { ...it, [k]: v } : it)))

  async function save() {
    setError(null)
    const lines = items.filter(i => i.name.trim() || num(i.amount) > 0)
    if (!patient && !bill) return setError('Pick the patient first.')
    if (!lines.length) return setError('Add at least one item.')
    if (lines.some(i => !i.name.trim())) return setError('Type a name for each item.')
    if (lines.some(i => !(num(i.amount) > 0))) return setError('Type an amount for each item, or remove it.')
    if (lines.some(i => !(num(i.qty) >= 1))) return setError('Each item needs a quantity of 1 or more.')
    if (!method) return setError('Tap how the patient paid, or Pay Later.')
    const body = {
      items: lines.map(i => ({ name: i.name.trim(), qty: Math.round(num(i.qty)), amount: Math.round(num(i.amount)), planStepId: i.planStepId })),
      discount: Math.round(disc), gst, notes: notes.trim(),
    }
    setBusy(true)
    try {
      if (bill) {
        await send(`/api/app/bills/${bill.id}`, { ...body, status: method === 'later' ? 'pending' : 'paid', method: method === 'later' ? undefined : method }, 'PATCH')
        clearHomeMemory(); tap(); setEditing(false); await load(bill.id)
      } else {
        const r = await send<{ id: string }>('/api/app/bills', { ...body, patientId: patient!.id, method })
        clearHomeMemory(); tap()
        router.replace({ pathname: '/bill', params: { id: r.id } })
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function markPaid(m: string) {
    if (!bill) return
    setBusy(true)
    try { await send(`/api/app/bills/${bill.id}`, { status: 'paid', method: m }); clearHomeMemory(); tap(); setPayOpen(false); await load(bill.id) }
    catch (e) { Alert.alert('Could not update the bill', (e as Error).message) }
    finally { setBusy(false) }
  }

  function sharePdf() {
    if (!bill?.pdfUrl) return Alert.alert('PDF not ready', 'Please try again in a moment.')
    const lines = [
      `Hello ${bill.patientName},`, '',
      `Your bill${bill.no ? ` ${bill.no}` : ''} from ${bill.clinic || 'the clinic'}: ${inr(bill.total)}${bill.status === 'paid' ? ' (paid, thank you)' : ' due'}.`,
      `Download the PDF: ${bill.pdfUrl}`,
    ]
    const text = encodeURIComponent(lines.join('\n'))
    Linking.openURL(bill.phone ? `${whatsappUrl(bill.phone)}?text=${text}` : `https://wa.me/?text=${text}`)
  }

  // ---------- the bill (view) ----------
  if (p.id && !editing) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
        <TopBar title={bill?.no ? `Bill ${bill.no}` : 'Bill'} />
        <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 32 }}>
          {loadError && !bill ? (
            <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{loadError}</Text><Button label="Try Again" kind="ghost" onPress={() => load(p.id!)} /></Card>
          ) : !bill ? (
            <View style={{ gap: 12 }}>{[120, 160, 60].map((h, i) => <Skeleton key={i} style={{ height: h, borderRadius: R.card }} />)}</View>
          ) : (
            <>
              <Card style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={st.name} numberOfLines={1}>{bill.patientName}</Text>
                  <View style={{ flex: 1 }} />
                  <Text style={[st.pill, bill.status === 'paid' ? { backgroundColor: '#DCFCE7', color: '#166534' } : { backgroundColor: C.amberSoft, color: C.amberInk }]}>
                    {bill.status === 'paid' ? `Paid${bill.method ? ` · ${bill.method.toUpperCase()}` : ''}` : bill.status === 'overdue' ? 'Overdue' : 'Unpaid'}
                  </Text>
                </View>
                <Text style={st.sub}>{[bill.no, shortDate(bill.date)].filter(Boolean).join(' · ')}</Text>
                <View style={st.rule} />
                {bill.items.map((i, n) => (
                  <View key={n} style={st.line}>
                    <Text style={st.lineName}>{i.name}{i.qty > 1 ? `  × ${i.qty}` : ''}</Text>
                    <Text style={st.lineAmt}>{inr(i.qty * i.amount)}</Text>
                  </View>
                ))}
                <View style={st.rule} />
                {bill.discount > 0 ? <View style={st.line}><Text style={st.sub}>Discount</Text><Text style={[st.sub, { color: '#047857' }]}>-{inr(bill.discount)}</Text></View> : null}
                {bill.gstAmount > 0 ? <View style={st.line}><Text style={st.sub}>GST 18%</Text><Text style={st.sub}>{inr(bill.gstAmount)}</Text></View> : null}
                <View style={st.line}><Text style={st.totalLabel}>Total</Text><Text style={st.totalN}>{inr(bill.total)}</Text></View>
                {bill.notes ? <Text style={st.sub}>Note: {bill.notes}</Text> : null}
              </Card>

              <Button label="Send PDF on WhatsApp" icon={<Ionicons name="logo-whatsapp" size={18} color="#fff" />} onPress={sharePdf} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button label="Open PDF" kind="ghost" style={{ flex: 1 }} icon={<Ionicons name="document-text-outline" size={18} color={C.ink} />} onPress={() => bill.pdfUrl && Linking.openURL(bill.pdfUrl)} />
                <Button label="Edit Bill" kind="ghost" style={{ flex: 1 }} icon={<Ionicons name="create-outline" size={18} color={C.ink} />} onPress={() => setEditing(true)} />
              </View>
              {bill.status !== 'paid' ? (
                payOpen ? (
                  <Card style={{ gap: 8 }}>
                    <Text style={st.label}>Paid By</Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {METHODS.map(([k, label]) => <Button key={k} label={label} kind="light" style={{ flex: 1, paddingHorizontal: 4 }} disabled={busy} onPress={() => markPaid(k)} />)}
                    </View>
                  </Card>
                ) : <Button label="Mark Paid" kind="ghost" onPress={() => setPayOpen(true)} />
              ) : null}
              {bill.patientId ? <Button label="Open Patient File" kind="light" onPress={() => router.push(`/patient/${bill.patientId}`)} /> : null}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    )
  }

  // ---------- New Bill / Edit Bill ----------
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }} edges={['top', 'bottom']}>
      <TopBar title={bill ? 'Edit Bill' : 'New Bill'} onBack={bill ? () => setEditing(false) : undefined} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          <Text style={st.label}>Patient</Text>
          {bill || patient ? (
            <View style={st.picked}>
              <Ionicons name="person-circle-outline" size={24} color={C.tealDark} />
              <Text style={st.pickedName} numberOfLines={1}>{bill?.patientName || patient?.name}</Text>
              {!bill && !p.patientId ? <Text style={st.change} onPress={() => { setPatient(null); setQ('') }}>Change</Text> : null}
            </View>
          ) : (
            <>
              <TextInput value={q} onChangeText={search} placeholder="Search name or mobile" placeholderTextColor={C.faint} style={st.input} autoFocus />
              {found.map(f => (
                <Pressable key={f.id} onPress={() => { tap(); setPatient(f); setFound([]) }} style={st.found}>
                  <Text style={st.foundName}>{f.name}</Text>
                  <Text style={st.sub}>{f.phone || ''}</Text>
                </Pressable>
              ))}
              {q.trim().length >= 2 && !found.length ? <Text style={st.sub}>No patient found. Add them with Walk-In first.</Text> : null}
            </>
          )}

          <Text style={st.label}>Items</Text>
          {items.map((it, n) => (
            <View key={n} style={st.itemBox}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TextInput value={it.name} onChangeText={v => setItem(n, 'name', v)} placeholder="Treatment or item" placeholderTextColor={C.faint} style={[st.input, { flex: 1 }]} maxLength={120} />
                {items.length > 1 ? (
                  <Pressable onPress={() => setItems(l => l.filter((_, i) => i !== n))} hitSlop={8} accessibilityLabel="Remove item">
                    <Ionicons name="close-circle" size={24} color={C.faint} />
                  </Pressable>
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={st.small}>Qty</Text>
                <TextInput value={it.qty} onChangeText={v => setItem(n, 'qty', v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" style={[st.input, { width: 64, textAlign: 'center' }]} />
                <Text style={st.small}>₹</Text>
                <TextInput value={it.amount} onChangeText={v => setItem(n, 'amount', v.replace(/[^\d]/g, '').slice(0, 8))} keyboardType="number-pad" placeholder="Price" placeholderTextColor={C.faint} style={[st.input, { flex: 1 }]} />
                <Text style={st.lineTotal}>{inr(num(it.qty) * num(it.amount))}</Text>
              </View>
            </View>
          ))}
          <Button label="Add Item" kind="ghost" icon={<Ionicons name="add" size={18} color={C.ink} />} onPress={() => setItems(l => [...l, blank()])} />

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={[st.switchLabel, { flex: 1 }]}>Discount ₹</Text>
            <TextInput value={discount} onChangeText={v => setDiscount(v.replace(/[^\d]/g, '').slice(0, 8))} keyboardType="number-pad" placeholder="0" placeholderTextColor={C.faint} style={[st.input, { width: 120 }]} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={st.switchLabel}>Add GST (18%)</Text>
              <Text style={st.sub}>On the amount after discount.</Text>
            </View>
            <Switch value={gst} onValueChange={setGst} trackColor={{ true: C.teal, false: '#CBD5E1' }} thumbColor="#fff" />
          </View>

          <View style={st.sumBox}>
            <View style={st.line}><Text style={st.sub}>Subtotal</Text><Text style={st.sub}>{inr(subtotal)}</Text></View>
            {disc > 0 ? <View style={st.line}><Text style={st.sub}>Discount</Text><Text style={[st.sub, { color: '#047857' }]}>-{inr(disc)}</Text></View> : null}
            {gst ? <View style={st.line}><Text style={st.sub}>GST 18%</Text><Text style={st.sub}>{inr(gstAmt)}</Text></View> : null}
            <View style={st.line}><Text style={st.totalLabel}>Total</Text><Text style={st.totalN}>{inr(total)}</Text></View>
          </View>

          <Text style={st.label}>Paid By</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {METHODS.map(([k, label]) => <Chip key={k} label={label} on={method === k} onPress={() => setMethod(k)} />)}
            <Chip label="Pay Later" on={method === 'later'} onPress={() => setMethod('later')} />
          </View>

          <Text style={st.label}>Note (Optional)</Text>
          <TextInput value={notes} onChangeText={setNotes} placeholder="Printed on the bill" placeholderTextColor={C.faint} style={st.input} maxLength={500} />

          {error ? <Text style={st.err}>{error}</Text> : null}
        </ScrollView>
        <View style={st.foot}>
          <Button label={bill ? 'Save Changes' : 'Save Bill'} busy={busy} onPress={save} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  name: { fontSize: 18, fontWeight: '800', color: C.ink, flexShrink: 1 },
  sub: { fontSize: 13.5, color: C.mute },
  small: { fontSize: 13, fontWeight: '700', color: C.mute },
  pill: { fontSize: 11.5, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginVertical: 4 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 2 },
  lineName: { flex: 1, fontSize: 15, color: C.ink },
  lineAmt: { fontSize: 15, fontWeight: '700', color: C.ink },
  totalLabel: { fontSize: 16, fontWeight: '800', color: C.ink },
  totalN: { fontSize: 20, fontWeight: '800', color: C.ink },
  label: { fontSize: 13, fontWeight: '800', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 4 },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink },
  picked: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.tealSoft, borderRadius: R.button, padding: 12 },
  pickedName: { flex: 1, fontSize: 16, fontWeight: '700', color: C.ink },
  change: { fontSize: 14, fontWeight: '700', color: C.tealDark },
  found: { paddingVertical: 10, paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  foundName: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  itemBox: { gap: 8, padding: 10, borderRadius: R.card, backgroundColor: C.bg },
  lineTotal: { minWidth: 70, textAlign: 'right', fontSize: 14.5, fontWeight: '700', color: C.ink },
  switchLabel: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  sumBox: { backgroundColor: C.bg, borderRadius: R.card, padding: 12, gap: 2 },
  err: { color: C.red, fontSize: 14 },
  foot: { padding: 12, backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
})
