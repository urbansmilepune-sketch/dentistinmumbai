// Consultant profile (3 Dec 2026, mockup approved by Ashish): Me tab →
// Consultant profile. On/off, specialty, fees per treatment (fixed ₹ or % of
// the patient fee), optional visit charge, open to negotiation and pause.
// Visit days and areas are edited here too (4 Dec 2026, no website trip).
// Saves through POST /api/consultants/profile (keep_days: true unless the days changed).
import { useEffect, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { showActions } from '../components/ActionSheet'
import { api, send } from '../lib/api'
import { C, R } from '../lib/theme'
import { FEE_UNITS, MAX_FEES, inr, presetsFor, type Fee } from '../lib/consultantFees'

interface Data {
  ready: boolean; feesReady?: boolean; saved?: boolean; verified?: boolean
  specialtyOptions?: Array<{ slug: string; label: string }>
  profile?: { active: boolean; specialties: string[]; takesReferrals: boolean; paused: boolean; note: string; visitCharge: number | null; openToNegotiation: boolean }
  fees?: Fee[]; feesAreSamples?: boolean
  days?: Array<{ day: string; area: string; window: string }>
  setupUrl?: string
  dayRows?: DayRow[]
}
type DayRow = { weekday: number; area_name: string; area_id: string | null; start_time: string; end_time: string }
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const TIMES = Array.from({ length: 29 }, (_, i) => { const m = 7 * 60 + i * 30; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 ? '30' : '00'}` })
const t12 = (t: string) => { const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}` }
type Edit = { i: number; name: string; type: Fee['type']; amount: string; unit: string }

export default function ConsultantProfile() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [p, setP] = useState<NonNullable<Data['profile']> | null>(null)
  const [fees, setFees] = useState<Fee[]>([])
  const [visit, setVisit] = useState('')
  const [edit, setEdit] = useState<Edit | null>(null)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [days, setDays] = useState<DayRow[]>([])
  const [daysDirty, setDaysDirty] = useState(false)

  useEffect(() => {
    api<Data>('/api/app/consultant').then(r => {
      setData(r)
      if (r.profile) { setP(r.profile); setVisit(r.profile.visitCharge ? String(r.profile.visitCharge) : '') }
      setFees(r.fees || [])
      setDays(r.dayRows || [])
    }).catch(e => setError((e as Error).message))
  }, [])

  const set = (patch: Partial<NonNullable<Data['profile']>>) => { setDirty(true); setP(x => (x ? { ...x, ...patch } : x)) }

  function toggleSpec(slug: string) {
    if (!p) return
    const next = p.specialties.includes(slug) ? p.specialties.filter(s => s !== slug) : p.specialties.length >= 3 ? p.specialties : [...p.specialties, slug]
    set({ specialties: next })
    if (data?.feesAreSamples && !dirty) setFees(presetsFor(next))
  }

  function saveFee() {
    if (!edit) return
    const name = edit.name.replace(/\s+/g, ' ').trim()
    if (!name) return Alert.alert('Write the treatment name.')
    const n = parseInt(edit.amount, 10)
    const amount = Number.isFinite(n) ? Math.min(n, edit.type === 'percent' ? 100 : 500000) : null
    const f: Fee = { name, type: edit.type, amount, unit: edit.unit }
    setFees(fs => (edit.i < 0 ? [...fs, f] : fs.map((x, j) => (j === edit.i ? f : x))))
    setDirty(true); setEdit(null); tap()
  }

  async function save() {
    if (!p) return
    if (!p.specialties.length) return Alert.alert('Pick at least one specialty.')
    if (daysDirty) {
      if (days.some(d => !d.area_name.trim())) return Alert.alert('Add the area for each visit day.')
      if (days.some(d => d.start_time >= d.end_time)) return Alert.alert('Check the times: the end must be after the start.')
    }
    setBusy(true)
    try {
      const r = await send<{ verified: boolean; feesSaved: boolean }>('/api/consultants/profile', {
        ...(daysDirty && data?.dayRows ? { days } : { keep_days: true }), specialties: p.specialties, takes_referrals: p.takesReferrals, paused: p.paused, note: p.note,
        active: p.active, open_to_negotiation: p.openToNegotiation, visit_charge: p.visitCharge == null ? null : Number(visit) || null, fees,
      })
      tap(); setDirty(false); setDaysDirty(false)
      Alert.alert('Saved', !p.active ? 'You are off. GPs won’t find you, and your details are kept.' : r.verified ? 'GPs near you can now see your fees and request visits.' : 'GPs see your listing once dentistIN has checked your council number.')
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }

  const sw = (label: string, hint: string, value: boolean, onChange: (v: boolean) => void) => (
    <View style={st.tog}>
      <View style={{ flex: 1 }}><Text style={st.togLabel}>{label}</Text><Text style={st.hint}>{hint}</Text></View>
      <Switch value={value} onValueChange={v => { tap(); onChange(v) }} trackColor={{ true: C.teal, false: C.line }} thumbColor="#fff" />
    </View>
  )

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar title="Consultant Profile" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {error ? <Card><Text style={{ color: C.body }}>{error}</Text></Card>
            : !data ? [0, 1, 2].map(i => <Skeleton key={i} style={{ height: 120, borderRadius: R.card }} />)
            : !data.ready || !p ? <Card><Text style={{ color: C.body }}>Consultant profiles open soon.</Text></Card>
            : (
              <>
                <Card>{sw('I Work as a Visiting Consultant', p.active ? 'GP clinics can find you and request visits.' : 'Off. GPs won’t find you. Your details are kept.', p.active, v => set({ active: v }))}</Card>
                {!data.verified && p.active && (
                  <Card style={{ backgroundColor: C.amberSoft, borderColor: C.amberSoft }}><Text style={{ color: C.amberInk, fontSize: 13.5 }}>GPs see you once dentistIN has checked your State Dental Council number. Add it to your clinic profile if you haven’t.</Text></Card>
                )}
                {p.active && (
                  <>
                    <Text style={st.section}>Specialty</Text>
                    <View style={st.chips}>
                      {(data.specialtyOptions || []).map(s => <Chip key={s.slug} label={s.label} on={p.specialties.includes(s.slug)} onPress={() => toggleSpec(s.slug)} />)}
                    </View>

                    <Text style={st.section}>Fees per Treatment</Text>
                    <Text style={st.hint}>What you charge the GP clinic: a fixed fee, or a % of what the clinic charges the patient. Only dentists see these, never patients. Tap one to change it.</Text>
                    {data.feesReady === false && <Text style={[st.hint, { color: C.amberInk }]}>Fees can be saved once dentistIN finishes setting them up.</Text>}
                    <Card style={{ paddingVertical: 4 }}>
                      {fees.length === 0 && <Text style={[st.hint, { paddingVertical: 12 }]}>No fees yet. GPs see “Ask”.</Text>}
                      {fees.map((f, i) => (
                        <Pressable key={`${f.name}-${i}`} onPress={() => { tap(); setEdit({ i, name: f.name, type: f.type, amount: f.amount == null ? '' : String(f.amount), unit: f.unit }) }}
                          style={[st.fee, i < fees.length - 1 && st.feeLine]}>
                          <View style={{ flex: 1 }}>
                            <Text style={st.feeName}>{f.name}</Text>
                            <Text style={st.hint}>{f.type === 'percent' ? 'of what the clinic charges' : f.unit}</Text>
                          </View>
                          <Text style={[st.feeAmt, f.amount == null && { color: C.mute }]}>{f.amount == null ? 'Ask' : f.type === 'percent' ? `${f.amount}%` : inr(f.amount)}</Text>
                        </Pressable>
                      ))}
                    </Card>
                    {fees.length < MAX_FEES && <Button label="Add a Treatment" kind="ghost" onPress={() => setEdit({ i: -1, name: '', type: 'fixed', amount: '', unit: 'per tooth' })} />}

                    <Card style={{ gap: 8 }}>
                      {sw('Add a Visit Charge', 'Your choice. Added once per trip, whatever is done.', p.visitCharge != null, v => { set({ visitCharge: v ? (Number(visit) || 500) : null }); if (v && !visit) setVisit('500') })}
                      {p.visitCharge != null && (
                        <TextInput value={visit} onChangeText={v => { setDirty(true); setVisit(v.replace(/[^\d]/g, '').slice(0, 5)) }} placeholder="₹ per trip, e.g. 500" placeholderTextColor={C.faint} keyboardType="number-pad" style={st.input} />
                      )}
                    </Card>
                    <Card style={{ gap: 8 }}>
                      {sw('Open to Negotiation', 'GPs can accept your fee or negotiate. You then accept or offer a new price.', p.openToNegotiation, v => set({ openToNegotiation: v }))}
                    </Card>

                    <Text style={st.section}>Areas and Days</Text>
                    <Card style={{ gap: 10 }}>
                      {data.dayRows ? (
                        <>
                          {days.length === 0 && <Text style={st.hint}>No visit days yet. Add the days you visit GP clinics.</Text>}
                          {days.map((d, i) => {
                            const change = (patch: Partial<DayRow>) => { setDirty(true); setDaysDirty(true); setDays(ds => ds.map((x, j) => (j === i ? { ...x, ...patch } : x))) }
                            const pickTime = (k: 'start_time' | 'end_time') => showActions({ title: k === 'start_time' ? 'From' : 'To', options: TIMES.map(t => ({ text: t12(t), onPress: () => change({ [k]: t } as Partial<DayRow>) })) })
                            return (
                              <View key={i} style={[st.dayRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingTop: 10 }]}>
                                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                                  <Pressable style={[st.pick, { flex: 1 }]} onPress={() => showActions({ title: 'Day', options: WEEK.map((w, n) => ({ text: w, onPress: () => change({ weekday: n }) })) })}>
                                    <Text style={st.pickText}>{WEEK[d.weekday] || 'Day'} ▾</Text>
                                  </Pressable>
                                  <Pressable hitSlop={8} accessibilityLabel="Remove this day" onPress={() => { tap(); setDirty(true); setDaysDirty(true); setDays(ds => ds.filter((_, j) => j !== i)) }}>
                                    <Text style={{ color: C.red, fontWeight: '700', fontSize: 14 }}>Remove</Text>
                                  </Pressable>
                                </View>
                                <TextInput value={d.area_name} onChangeText={v => change({ area_name: v, area_id: null })} placeholder="Area, e.g. Kothrud" placeholderTextColor={C.faint} maxLength={60} style={st.input} />
                                <View style={{ flexDirection: 'row', gap: 8 }}>
                                  <Pressable style={[st.pick, { flex: 1 }]} onPress={() => pickTime('start_time')}><Text style={st.pickText}>From {t12(d.start_time)} ▾</Text></Pressable>
                                  <Pressable style={[st.pick, { flex: 1 }]} onPress={() => pickTime('end_time')}><Text style={st.pickText}>To {t12(d.end_time)} ▾</Text></Pressable>
                                </View>
                              </View>
                            )
                          })}
                          {days.length < 21 && <Button label="Add a Visit Day" kind="ghost" onPress={() => { tap(); setDirty(true); setDaysDirty(true); setDays(ds => [...ds, { weekday: 2, area_name: '', area_id: null, start_time: '14:00', end_time: '18:00' }]) }} />}
                        </>
                      ) : (
                        // Older website build without dayRows: show the days read-only.
                        (data.days || []).length ? (data.days || []).map((d, i) => (
                          <Text key={i} style={{ color: C.body, fontSize: 14 }}><Text style={{ fontWeight: '700', color: C.ink }}>{d.day}</Text>  {d.area} · {d.window}</Text>
                        )) : <Text style={st.hint}>No visit days yet.</Text>
                      )}
                    </Card>

                    <Card style={{ gap: 8 }}>
                      {sw('Also See Referred Patients at My Clinic', 'GPs can send patients to you.', p.takesReferrals, v => set({ takesReferrals: v }))}
                      {sw('Pause New Requests', 'On leave or full this week', p.paused, v => set({ paused: v }))}
                    </Card>
                    <Pressable onPress={() => { tap(); router.push('/consultant-requests') }} style={st.rowLink}><Text style={st.link}>My Consultant Requests ›</Text></Pressable>
                  </>
                )}
                <Button label={dirty ? 'Save Changes' : 'Saved'} busy={busy} disabled={!dirty} onPress={save} />
              </>
            )}
        </ScrollView>
      </KeyboardAvoidingView>

      {edit && (
        <View style={st.sheetWrap}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setEdit(null)} accessibilityLabel="Close" />
          <View style={st.sheet}>
            <TextInput value={edit.name} onChangeText={v => setEdit(e => e && { ...e, name: v })} placeholder="Treatment, e.g. RCT, molar" placeholderTextColor={C.faint} maxLength={60} style={[st.input, { fontWeight: '700' }]} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['fixed', 'percent'] as const).map(t => (
                <Pressable key={t} onPress={() => { tap(); setEdit(e => e && e.type !== t ? { ...e, type: t, amount: t === 'percent' ? '40' : '' } : e) }}
                  style={[st.seg, edit.type === t && st.segOn]}>
                  <Text style={[st.segText, edit.type === t && { color: '#fff' }]}>{t === 'fixed' ? 'Fixed Fee ₹' : '% of patient fee'}</Text>
                </Pressable>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput value={edit.amount} onChangeText={v => setEdit(e => e && { ...e, amount: v.replace(/[^\d]/g, '').slice(0, e.type === 'percent' ? 3 : 6) })}
                placeholder={edit.type === 'percent' ? 'Percentage, e.g. 40' : 'Fee from ₹ (empty = Ask)'} placeholderTextColor={C.faint} keyboardType="number-pad" style={[st.input, { flex: 1 }]} />
              {edit.type === 'fixed' && (
                <Pressable onPress={() => showActions({ title: 'Charged', options: FEE_UNITS.map(u => ({ text: u, onPress: () => setEdit(e => e && { ...e, unit: u }) })) })} style={[st.input, { justifyContent: 'center', minWidth: 120 }]}>
                  <Text style={{ color: C.ink, fontSize: 15 }}>{edit.unit} ▾</Text>
                </Pressable>
              )}
            </View>
            {edit.type === 'percent' && edit.amount ? <Text style={st.hint}>Example: clinic charges the patient {inr(10000)} → you get {inr(10000 * Math.min(100, Number(edit.amount)) / 100)}.</Text> : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {edit.i >= 0 && <Button label="Remove" kind="ghost" style={{ flex: 1 }} onPress={() => { setFees(fs => fs.filter((_, j) => j !== edit.i)); setDirty(true); setEdit(null) }} />}
              <Button label="Cancel" kind="ghost" style={{ flex: 1 }} onPress={() => setEdit(null)} />
              <Button label="Done" style={{ flex: 1 }} onPress={saveFee} />
            </View>
          </View>
        </View>
      )}
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  dayRow: { gap: 8 },
  pick: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: C.line, justifyContent: 'center', paddingHorizontal: 12, backgroundColor: '#fff' },
  pickText: { fontSize: 15, fontWeight: '600', color: C.ink },
  section: { fontSize: 13, fontWeight: '700', color: C.mute, marginTop: 4, paddingHorizontal: 4, textTransform: 'uppercase', letterSpacing: 0.4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hint: { fontSize: 12.5, color: C.mute, lineHeight: 17 },
  tog: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  togLabel: { fontSize: 15, fontWeight: '700', color: C.ink },
  fee: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11 },
  feeLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  feeName: { fontSize: 15, fontWeight: '600', color: C.ink },
  feeAmt: { fontSize: 15, fontWeight: '800', color: C.ink },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink, backgroundColor: '#fff' },
  link: { color: C.tealDark, fontWeight: '700', fontSize: 14 },
  rowLink: { paddingVertical: 8, paddingHorizontal: 4 },
  sheetWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15,23,42,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, gap: 10, paddingBottom: 28 },
  seg: { flex: 1, minHeight: 44, borderRadius: R.button, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  segOn: { backgroundColor: C.navy, borderColor: C.navy },
  segText: { fontSize: 14, fontWeight: '700', color: C.body },
})
