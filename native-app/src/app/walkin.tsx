// Add a walk-in or phone booking: name, mobile, day, time, treatment.
// Finds the patient by mobile number (or adds them), books the time, and
// can WhatsApp the patient a confirmation, the same as the dashboard's
// "Add appointment".
import { useEffect, useMemo, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Button, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { DayStrip } from '../components/DayStrip'
import { api, send } from '../lib/api'
import { addDays, isPast, nowSlot, type ClinicDay } from '../lib/clinic'
import { slot } from '../lib/format'
import { clearHomeMemory } from '../lib/useHome'
import { C, R } from '../lib/theme'

interface Treatment { id: string; name: string }

export default function WalkIn() {
  const p = useLocalSearchParams<{ name?: string; phone?: string; notes?: string }>()
  const [name, setName] = useState(p.name || '')
  // "+91 98765 43210" → "9876543210"
  const [phone, setPhone] = useState(() => { const d = (p.phone || '').replace(/\D/g, ''); return d.length === 12 && d.startsWith('91') ? d.slice(2) : d })
  const [date, setDate] = useState<string | null>(null)
  const [day, setDay] = useState<ClinicDay | null>(null)
  const [today, setToday] = useState<string | null>(null)
  const [time, setTime] = useState<string | null>(null)
  const [treatments, setTreatments] = useState<Treatment[]>([])
  const [treatmentId, setTreatmentId] = useState<string | null>(null)
  const [notes, setNotes] = useState(p.notes || '')
  const [notify, setNotify] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api<{ treatments: Treatment[] }>('/api/app/walkin').then(r => setTreatments(r.treatments)).catch(() => {})
  }, [])
  useEffect(() => {
    let live = true
    setDay(null)
    api<ClinicDay>(`/api/app/clinic${date ? `?date=${date}` : ''}`)
      .then(r => { if (!live) return; setDay(r); setToday(r.today); if (!date) setDate(r.date) })
      .catch(e => { if (live) setError((e as Error).message) })
    return () => { live = false }
  }, [date])

  const days = useMemo(() => (today ? Array.from({ length: 14 }, (_, i) => addDays(today, i)) : []), [today])
  const isToday = !!date && date === today
  const NOW = 'now'

  function pickTime(t: string) {
    setTime(t)
    // A patient already in the chair doesn't need a confirmation message.
    setNotify(t !== NOW)
  }

  async function save() {
    const digits = phone.replace(/\D/g, '')
    if (name.trim().length < 2) return setError('Add the patient’s name.')
    if (digits.length < 10) return setError('Add a 10-digit mobile number.')
    if (!date || !time) return setError('Pick a day and time.')
    setBusy(true)
    setError(null)
    try {
      const r = await send<{ ok: boolean; id: string; patientId: string }>('/api/app/walkin', {
        name: name.trim(), phone: digits.length === 10 ? digits : phone.trim(), date,
        time: time === NOW ? nowSlot() : time, treatmentId, notes: notes.trim() || undefined,
      })
      if (notify) await send(`/api/dentist/appointments/${r.id}/notify`).catch(() => {})
      clearHomeMemory()
      tap()
      router.back()
    } catch (e) {
      setBusy(false)
      Alert.alert('Could not save', (e as Error).message)
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }} edges={['top', 'bottom']}>
      <TopBar title="Add Appointment" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          <Text style={st.label}>Patient</Text>
          <TextInput value={name} onChangeText={setName} placeholder="Full name" placeholderTextColor={C.faint} style={st.input} autoCapitalize="words" maxLength={120} />
          <TextInput value={phone} onChangeText={setPhone} placeholder="Mobile number" placeholderTextColor={C.faint} style={st.input} keyboardType="phone-pad" maxLength={15} />
          <Text style={st.hint}>If this number is already a patient, the visit is added to their file.</Text>

          <Text style={st.label}>Day</Text>
          {today && date ? <DayStrip days={days} today={today} value={date} onChange={d => { setDate(d); setTime(null) }} /> : <Skeleton style={{ height: 62 }} />}

          <Text style={st.label}>Time</Text>
          {!day ? <Skeleton style={{ height: 110, borderRadius: R.card }} /> : (
            <View style={st.grid}>
              {isToday ? (
                <Pressable onPress={() => { tap(); pickTime(NOW) }} style={[st.slot, st.nowSlot, time === NOW && st.slotOn]}>
                  <Text style={[st.slotText, { color: C.tealDark }, time === NOW && { color: '#fff' }]}>In the Chair Now</Text>
                </Pressable>
              ) : null}
              {day.closed ? <Text style={st.hint}>The clinic is usually closed this day. You can still pick “In the chair now” today, or another day.</Text> : null}
              {day.slots.filter(s => !isPast(day.date, s.time, day.today)).map(s => {
                const on = time === s.time
                return (
                  <Pressable key={s.time} onPress={() => { tap(); pickTime(s.time) }} style={[st.slot, s.taken && st.slotTaken, on && st.slotOn]}>
                    <Text style={[st.slotText, on && { color: '#fff' }]}>{slot(s.time)}</Text>
                    {s.taken ? <Text style={[st.slotNote, on && { color: '#D9EDFB' }]}>Has booking</Text> : null}
                  </Pressable>
                )
              })}
            </View>
          )}

          {treatments.length > 0 && (
            <>
              <Text style={st.label}>Treatment (Optional)</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {treatments.map(t => <Chip key={t.id} label={t.name} on={treatmentId === t.id} onPress={() => setTreatmentId(treatmentId === t.id ? null : t.id)} />)}
              </View>
            </>
          )}

          <Text style={st.label}>Note (Optional)</Text>
          <TextInput value={notes} onChangeText={setNotes} placeholder="e.g. Pain in lower left molar" placeholderTextColor={C.faint} style={[st.input, { minHeight: 70, textAlignVertical: 'top', paddingTop: 12 }]} multiline maxLength={1000} />

          <View style={st.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={st.switchLabel}>WhatsApp the Patient</Text>
              <Text style={st.hint}>Sends the booking confirmation with day and time.</Text>
            </View>
            <Switch value={notify} onValueChange={setNotify} trackColor={{ true: C.teal, false: '#CBD5E1' }} thumbColor="#fff" />
          </View>

          {error && <Text style={st.err}>{error}</Text>}
        </ScrollView>
        <View style={st.foot}>
          <Button label="Save Appointment" busy={busy} onPress={save} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '800', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 4 },
  input: { minHeight: 50, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 14, fontSize: 16.5, color: C.ink },
  hint: { fontSize: 12.5, color: C.mute, lineHeight: 17 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { width: '31.5%', height: 52, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  nowSlot: { width: '100%', borderColor: C.teal, backgroundColor: C.tealSoft },
  slotTaken: { backgroundColor: C.bg },
  slotOn: { backgroundColor: C.tealDark, borderColor: C.tealDark },
  slotText: { fontSize: 15, fontWeight: '700', color: C.ink },
  slotNote: { fontSize: 10.5, fontWeight: '700', color: C.mute, marginTop: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  switchLabel: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  err: { color: C.red, fontSize: 14 },
  foot: { padding: 12, backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
})
