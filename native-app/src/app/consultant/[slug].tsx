// A visiting consultant and the request form (3 Dec 2026, mockup approved by
// Ashish). Pick a day, pick treatments from their fee list and see the
// estimate (fixed ₹, % of your patient fee, optional visit charge). Then
// "Accept fee" or "Negotiate": type the fee you'd like. The consultant
// accepts or offers a new price on WhatsApp; the visit is confirmed only once
// you both agree. Sends to POST /api/consultants/requests, like the website.
import { useEffect, useState } from 'react'
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Avatar, Button, Card, Skeleton, tap } from '../../components/ui'
import { TopBar } from '../../components/TopBar'
import { api, send } from '../../lib/api'
import { C, R } from '../../lib/theme'
import { pickPhoto } from '../../lib/photo'
import { feeLabel, feeUnitLabel, hasAsk, inr, lineCost, linesTotal, type Fee, type FeeLine } from '../../lib/consultantFees'
import { count } from '../../lib/format'

interface Data {
  id: string; slug: string; name: string; photo: string | null; qualifications: string | null; specialties: string[]; note: string | null
  self: boolean; paused: boolean; gpCount: number; caseCount: number; km: number | null
  days: Array<{ day: string; area: string; window: string }>; takesReferrals: boolean; clinicName: string | null; areaName: string | null
  slots: Array<{ date: string; label: string; window: string; area: string }>
  fees: Fee[]; visitCharge: number | null; openToNegotiation: boolean; clinicLabel: string
}

const digits = (v: string, max: number) => { const n = parseInt(v.replace(/[^\d]/g, ''), 10); return Number.isFinite(n) ? Math.min(n, max) : null }
const defaultAsk = (f: Fee) => f.amount == null ? null : f.type === 'percent' ? Math.max(1, f.amount - 5) : Math.round(f.amount * 0.85 / 100) * 100

export default function ConsultantScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>()
  const [d, setD] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<'visit' | 'send'>('visit')
  const [pick, setPick] = useState(0)
  const [otherDay, setOtherDay] = useState('')
  const [qty, setQty] = useState<Record<string, number>>({})
  const [patFee, setPatFee] = useState<Record<string, string>>({})
  const [negotiate, setNegotiate] = useState(false)
  const [ask, setAsk] = useState<Record<string, string>>({})
  const [visitAsk, setVisitAsk] = useState('')
  const [offerNote, setOfferNote] = useState('')
  // X-rays on the request (7 Dec 2026, was website only). Up to 4.
  const [xrays, setXrays] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  async function addXray() {
    if (xrays.length >= 4) return Alert.alert('Up to 4 X-rays', 'Remove one to add another.')
    try {
      const uri = await pickPhoto('library')
      if (!uri) return
      setUploading(true)
      const form = new FormData()
      form.append('file', { uri, name: 'xray.jpg', type: 'image/jpeg' } as unknown as Blob)
      const r = await api<{ url?: string }>('/api/consultants/upload', { method: 'POST', body: form })
      if (r.url) setXrays(x => [...x, r.url!])
    } catch (e) { Alert.alert('Could not add the X-ray', (e as Error).message) }
    finally { setUploading(false) }
  }
  const [details, setDetails] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api<Data>(`/api/app/consultants/${encodeURIComponent(String(slug))}`).then(r => {
      setD(r); setMode(r.days.length ? 'visit' : 'send'); setPick(r.slots.length ? 0 : -1)
      setVisitAsk(r.visitCharge != null ? String(r.visitCharge) : '')
    }).catch(e => setError((e as Error).message))
  }, [slug])

  const fees = d?.fees || []
  const lines: FeeLine[] = fees.filter(f => (qty[f.name] || 0) > 0).map(f => ({
    ...f, qty: qty[f.name], patient_fee: f.type === 'percent' ? digits(patFee[f.name] || '', 1000000) : null,
    ask: f.amount == null ? null : (ask[f.name] != null ? digits(ask[f.name], f.type === 'percent' ? 100 : 500000) : defaultAsk(f)),
  }))
  const canNegotiate = !!d?.openToNegotiation && lines.some(l => l.amount != null)
  const asking = negotiate && canNegotiate
  const visitAskN = d?.visitCharge == null ? null : digits(visitAsk, 50000)
  const listed = linesTotal(lines, l => l.amount, d?.visitCharge ?? null)
  const asked = linesTotal(lines, l => l.ask ?? l.amount, visitAskN)
  const plus = hasAsk(lines) ? ' + ask' : ''

  async function submit() {
    if (!d) return
    const slot = mode === 'visit' && pick >= 0 ? d.slots[pick] : null
    if (mode === 'visit' && !slot && !otherDay.trim()) return Alert.alert('Pick a day, or write the day that suits you.')
    if (!lines.length && details.trim().length < 3) return Alert.alert('Pick a treatment, or write what the visit is for.')
    if (lines.some(l => l.type === 'percent' && l.amount != null && !l.patient_fee)) return Alert.alert('For a % fee, type what you charge the patient.')
    setBusy(true)
    try {
      const r = await send<{ whatsapp: boolean }>('/api/consultants/requests', {
        consultant_id: d.id, mode, procedures: details, note, xray_urls: xrays,
        visit_date: slot?.date || null, time_window: slot ? slot.window : (otherDay.trim() || null),
        fee_lines: lines.map(l => ({ name: l.name, qty: l.qty, patient_fee: l.patient_fee, ask: l.ask })),
        negotiate: asking, visit_ask: asking ? visitAskN : null, offer_note: asking ? offerNote : '',
      })
      tap()
      Alert.alert('Request sent', r.whatsapp ? `${d.name} got it on WhatsApp. You get a message when they reply.` : `Saved. ${d.name} will see it when they sign in.`)
      router.replace('/consultant-requests')
    } catch (e) { Alert.alert('Could not send', (e as Error).message) }
    finally { setBusy(false) }
  }

  const seg = (on: boolean) => [st.seg, on && st.segOn]
  const segText = (on: boolean) => [st.segText, on && { color: '#fff' }]

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar title={d ? `Request ${d.name}` : 'Consultant'} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
          {error ? <Card><Text style={{ color: C.body }}>{error}</Text></Card> : !d ? [0, 1, 2].map(i => <Skeleton key={i} style={{ height: 120, borderRadius: R.card }} />) : (
            <>
              <Card style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  <Avatar name={d.name} photo={d.photo} size={56} />
                  <View style={{ flex: 1 }}>
                    <Text style={st.name}>{d.name}</Text>
                    <Text style={st.hint}>{[d.specialties.join(', '), d.qualifications].filter(Boolean).join(' · ')}</Text>
                    <Text style={st.verified}>✓ Council Registration Checked</Text>
                  </View>
                </View>
                <Text style={st.hint}>{[d.km != null ? `${d.km.toFixed(1)} km from your clinic` : null, `works with ${count(d.gpCount, 'GP')}`, `${count(d.caseCount, 'case')} shared`].filter(Boolean).join(' · ')}</Text>
                {d.note ? <Text style={{ color: C.body, fontSize: 14 }}>{d.note}</Text> : null}
                {d.days.map((v, i) => <Text key={i} style={{ fontSize: 13.5, color: C.body }}><Text style={{ fontWeight: '700', color: C.ink }}>{v.day}</Text>  {v.area} · {v.window}</Text>)}
              </Card>

              <Card style={{ paddingVertical: 4 }}>
                <Text style={[st.label, { marginTop: 10 }]}>Fees</Text>
                {fees.length ? fees.map(f => (
                  <View key={f.name} style={st.feeRow}>
                    <View style={{ flex: 1 }}><Text style={st.feeName}>{f.name}</Text><Text style={st.hint}>{f.amount != null ? feeUnitLabel(f) : 'Ask on Request'}</Text></View>
                    <Text style={st.feeAmt}>{f.amount == null ? 'Ask' : f.type === 'percent' ? feeLabel(f) : `from ${feeLabel(f)}`}</Text>
                  </View>
                )) : <Text style={[st.hint, { paddingVertical: 8 }]}>Fees: ask when you request.</Text>}
                <View style={st.feeRow}><Text style={[st.feeName, { flex: 1 }]}>Visit Charge</Text><Text style={st.feeAmt}>{d.visitCharge ? inr(d.visitCharge) : 'None'}</Text></View>
                <Text style={[st.hint, { paddingBottom: 10 }]}>{d.openToNegotiation ? 'Open to negotiation. ' : 'Fixed fees, no negotiation. '}Only dentists see these, never patients.</Text>
              </Card>

              {d.self ? <Card><Text style={{ color: C.body }}>This is how GPs see you.</Text></Card> : d.paused ? <Card><Text style={{ color: C.body }}>{d.name} is not taking new requests right now.</Text></Card> : (
                <>
                  {d.days.length > 0 && d.takesReferrals && (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Pressable style={seg(mode === 'visit')} onPress={() => { tap(); setMode('visit') }}><Text style={segText(mode === 'visit')}>Visit My Clinic</Text></Pressable>
                      <Pressable style={seg(mode === 'send')} onPress={() => { tap(); setMode('send') }}><Text style={segText(mode === 'send')}>Send Patient</Text></Pressable>
                    </View>
                  )}
                  {mode === 'visit' ? (
                    <Card style={{ gap: 8 }}>
                      <Text style={st.label}>Their next visits{d.clinicLabel ? ` (to ${d.clinicLabel})` : ''}</Text>
                      {d.slots.map((s, i) => (
                        <Pressable key={s.date} onPress={() => { tap(); setPick(i) }} style={[st.slot, pick === i && st.slotOn]}>
                          <Text style={st.slotText}><Text style={{ fontWeight: '800' }}>{s.label}</Text> · {s.window}</Text><Text style={st.hint}>{s.area}</Text>
                        </Pressable>
                      ))}
                      <Pressable onPress={() => { tap(); setPick(-1) }} style={[st.slot, pick === -1 && st.slotOn]}><Text style={[st.slotText, { fontWeight: '800' }]}>Another Day</Text></Pressable>
                      {pick === -1 && <TextInput value={otherDay} onChangeText={setOtherDay} maxLength={80} placeholder="e.g. Any evening next week" placeholderTextColor={C.faint} style={st.input} />}
                    </Card>
                  ) : (
                    <Card style={{ gap: 6 }}>
                      <Text style={st.label}>When (optional)</Text>
                      <TextInput value={otherDay} onChangeText={setOtherDay} maxLength={80} placeholder="e.g. This Saturday morning" placeholderTextColor={C.faint} style={st.input} />
                    </Card>
                  )}

                  {fees.length > 0 && (
                    <Card style={{ paddingVertical: 4 }}>
                      <Text style={[st.label, { marginTop: 10 }]}>Treatments</Text>
                      {fees.map(f => {
                        const q = qty[f.name] || 0
                        return (
                          <View key={f.name} style={[st.feeRow, { flexDirection: 'column', alignItems: 'stretch', gap: 6 }]}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                              <View style={{ flex: 1 }}><Text style={st.feeName}>{f.name}</Text><Text style={st.hint}>{feeLabel(f)}{f.amount != null ? ` ${feeUnitLabel(f)}` : ''}</Text></View>
                              <Pressable onPress={() => { tap(); setQty(x => ({ ...x, [f.name]: Math.max(0, q - 1) })) }} style={st.step} accessibilityLabel={`Fewer ${f.name}`}><Text style={st.stepText}>−</Text></Pressable>
                              <Text style={{ minWidth: 18, textAlign: 'center', fontWeight: '800', color: C.ink }}>{q}</Text>
                              <Pressable onPress={() => { tap(); setQty(x => ({ ...x, [f.name]: Math.min(20, q + 1) })) }} style={st.step} accessibilityLabel={`More ${f.name}`}><Text style={st.stepText}>+</Text></Pressable>
                            </View>
                            {q > 0 && f.type === 'percent' && (
                              <TextInput value={patFee[f.name] || ''} onChangeText={v => setPatFee(x => ({ ...x, [f.name]: v.replace(/[^\d]/g, '').slice(0, 7) }))} keyboardType="number-pad"
                                placeholder="Your fee to the patient, ₹ each" placeholderTextColor={C.faint} style={st.input} />
                            )}
                            {q > 0 && asking && f.amount != null && (
                              <View style={{ gap: 4 }}>
                                <Text style={st.hint}>Fee you’d like ({f.type === 'percent' ? '%' : '₹'})</Text>
                                <TextInput value={ask[f.name] ?? String(defaultAsk(f) ?? '')} onChangeText={v => setAsk(x => ({ ...x, [f.name]: v.replace(/[^\d]/g, '').slice(0, 6) }))} keyboardType="number-pad" style={st.input} />
                              </View>
                            )}
                          </View>
                        )
                      })}
                      <View style={{ height: 8 }} />
                    </Card>
                  )}

                  {lines.length > 0 && (
                    <Card style={{ gap: 8 }}>
                      {d.openToNegotiation ? (
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <Pressable style={seg(!asking)} onPress={() => { tap(); setNegotiate(false) }}><Text style={segText(!asking)}>Accept Fee</Text></Pressable>
                          <Pressable style={[...seg(asking), !canNegotiate && { opacity: 0.5 }]} disabled={!canNegotiate} onPress={() => { tap(); setNegotiate(true) }}><Text style={segText(asking)}>Negotiate</Text></Pressable>
                        </View>
                      ) : <Text style={st.hint}>{d.name}’s fees are fixed, no negotiation.</Text>}
                      {asking && d.visitCharge != null && (
                        <View style={{ gap: 4 }}>
                          <Text style={st.hint}>Visit charge you’d like (₹, 0 = ask to waive)</Text>
                          <TextInput value={visitAsk} onChangeText={v => setVisitAsk(v.replace(/[^\d]/g, '').slice(0, 5))} keyboardType="number-pad" style={st.input} />
                        </View>
                      )}
                      {asking && <TextInput value={offerNote} onChangeText={setOfferNote} maxLength={200} placeholder="Note about the fee (optional)" placeholderTextColor={C.faint} style={st.input} />}
                      <View style={st.est}>
                        {lines.filter(l => l.amount != null).map(l => (
                          <View key={l.name} style={st.estRow}>
                            <Text style={st.estText}>{l.qty} × {l.name}{l.type === 'percent' ? ` (of ${inr(l.patient_fee || 0)})` : ''}</Text>
                            <Text style={st.estAmt}>{asking ? `${feeLabel(l)} → ${feeLabel(l, l.ask ?? l.amount)}` : inr(lineCost(l, l.amount))}</Text>
                          </View>
                        ))}
                        <View style={st.estRow}><Text style={st.estText}>Visit Charge</Text><Text style={st.estAmt}>{d.visitCharge == null ? 'None' : asking ? `${inr(d.visitCharge)} → ${visitAskN ? inr(visitAskN) : 'Waive'}` : inr(d.visitCharge)}</Text></View>
                        <View style={[st.estRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingTop: 6 }]}><Text style={st.estTot}>{asking ? 'Their Fee' : 'Estimate'}</Text><Text style={st.estTot}>{inr(listed)}{plus}</Text></View>
                        {asking && <View style={st.estRow}><Text style={[st.estTot, { color: C.tealDark }]}>You’d Like</Text><Text style={[st.estTot, { color: C.tealDark }]}>{inr(asked)}{plus}</Text></View>}
                        <Text style={st.hint}>{asking ? `${d.name} accepts it or offers you a new price. The visit is confirmed only once you both agree.` : `From ${d.name}’s listed fees. Patients never see this.`}</Text>
                      </View>
                    </Card>
                  )}

                  <Card style={{ gap: 8 }}>
                    <TextInput value={details} onChangeText={setDetails} maxLength={200} placeholder={lines.length ? 'Teeth and details (optional)' : 'What for, e.g. 2 RCTs (36, 46)'} placeholderTextColor={C.faint} style={st.input} />
                    <TextInput value={note} onChangeText={setNote} maxLength={300} placeholder="Note to the consultant (optional)" placeholderTextColor={C.faint} style={st.input} />
                    {xrays.length ? (
                      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                        {xrays.map(u => (
                          <View key={u}>
                            <Image source={{ uri: u }} style={{ width: 64, height: 64, borderRadius: 10, backgroundColor: C.bg }} />
                            <Pressable onPress={() => setXrays(x => x.filter(y => y !== u))} hitSlop={8} accessibilityLabel="Remove X-ray" style={{ position: 'absolute', top: -6, right: -6, backgroundColor: '#fff', borderRadius: 10 }}>
                              <Text style={{ fontSize: 16, color: C.mute, fontWeight: '800', paddingHorizontal: 5 }}>×</Text>
                            </Pressable>
                          </View>
                        ))}
                      </View>
                    ) : null}
                    {xrays.length < 4 ? <Button label="Add X-Ray" kind="ghost" busy={uploading} onPress={addXray} /> : null}
                    <Text style={st.hint}>Never add the patient’s name. Crop names out of X-rays.</Text>
                  </Card>
                  <Button label={asking ? 'Send Request, Negotiate Fee' : lines.length ? 'Send Request, Accept Fee' : 'Send Request'} busy={busy} onPress={submit} />
                </>
              )}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  name: { fontSize: 18, fontWeight: '800', color: C.ink },
  hint: { fontSize: 12.5, color: C.mute, lineHeight: 17 },
  verified: { fontSize: 12, fontWeight: '700', color: C.tealDark, marginTop: 2 },
  label: { fontSize: 13, fontWeight: '700', color: C.mute },
  feeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  feeName: { fontSize: 14.5, fontWeight: '600', color: C.ink },
  feeAmt: { fontSize: 14.5, fontWeight: '800', color: C.ink },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink, backgroundColor: '#fff' },
  seg: { flex: 1, minHeight: 46, borderRadius: R.button, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  segOn: { backgroundColor: C.navy, borderColor: C.navy },
  segText: { fontSize: 14.5, fontWeight: '700', color: C.body },
  slot: { minHeight: 48, borderRadius: R.button, borderWidth: 1, borderColor: '#CBD5E1', paddingHorizontal: 12, paddingVertical: 8, justifyContent: 'center', backgroundColor: '#fff' },
  slotOn: { borderColor: C.tealDark, borderWidth: 2, backgroundColor: C.tealSoft },
  slotText: { fontSize: 14.5, color: C.ink },
  step: { width: 38, height: 38, borderRadius: 10, borderWidth: 1, borderColor: '#CBD5E1', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  stepText: { fontSize: 20, color: C.ink, fontWeight: '600' },
  est: { backgroundColor: C.bg, borderRadius: 12, padding: 10, gap: 5 },
  estRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  estText: { flex: 1, fontSize: 13.5, color: C.body },
  estAmt: { fontSize: 13.5, fontWeight: '700', color: C.ink },
  estTot: { fontSize: 15, fontWeight: '800', color: C.ink },
})
