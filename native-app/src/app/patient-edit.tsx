// Edit a patient's details (Phase 2 front desk, Dec 2026): the same fields
// as the dashboard's Edit Patient. Allergies, medicines and medical history
// are shown first on the patient file, so "None" is worth typing.
import { useEffect, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { C, R } from '../lib/theme'

type F = Record<string, string>
const GENDERS = ['Male', 'Female', 'Other']
const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

export default function PatientEdit() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [f, setF] = useState<F | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api<{ edit: F }>(`/api/app/patients/${id}`).then(r => setF(r.edit)).catch(e => setError((e as Error).message))
  }, [id])

  const set = (k: string) => (v: string) => setF(x => x && { ...x, [k]: v })

  async function save() {
    if (!f) return
    if (f.name.trim().length < 2 || f.phone.replace(/\D/g, '').length < 10) return Alert.alert('Name and a 10-digit mobile number are needed.')
    setBusy(true)
    try { await send(`/api/app/patients/${id}`, f, 'PATCH'); tap(); router.back() }
    catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }

  const input = (k: string, label: string, opts: { ph?: string; kb?: 'phone-pad' | 'number-pad' | 'email-address'; multi?: boolean; max?: number } = {}) => (
    <View style={{ gap: 6 }}>
      <Text style={st.label}>{label}</Text>
      <TextInput value={f?.[k] ?? ''} onChangeText={set(k)} placeholder={opts.ph} placeholderTextColor={C.faint} keyboardType={opts.kb}
        autoCapitalize={opts.kb === 'email-address' ? 'none' : 'sentences'} multiline={opts.multi} maxLength={opts.max ?? 300}
        style={[st.input, opts.multi && { minHeight: 70, textAlignVertical: 'top', paddingTop: 12 }]} />
    </View>
  )

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }} edges={['top', 'bottom']}>
      <TopBar title="Edit Details" />
      {!f ? (
        <View style={{ padding: 16, gap: 12 }}>
          {error ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text></Card> : [0, 1, 2, 3].map(i => <Skeleton key={i} style={{ height: 60, borderRadius: R.card }} />)}
        </View>
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
            {input('name', 'Name', { max: 120 })}
            {input('phone', 'Mobile', { kb: 'phone-pad', max: 15 })}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ width: 100 }}>{input('age', 'Age', { kb: 'number-pad', max: 3 })}</View>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={st.label}>Gender</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {GENDERS.map(g => <Chip key={g} label={g} on={f.gender.toLowerCase() === g.toLowerCase()} onPress={() => set('gender')(f.gender.toLowerCase() === g.toLowerCase() ? '' : g)} />)}
                </View>
              </View>
            </View>
            <View style={{ gap: 6 }}>
              <Text style={st.label}>Blood Group</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {BLOOD.map(b => <Chip key={b} label={b} on={f.blood_group === b} onPress={() => set('blood_group')(f.blood_group === b ? '' : b)} />)}
              </View>
            </View>
            {input('allergies', 'Allergies', { ph: 'e.g. Penicillin, Latex, or None' })}
            {input('current_medications', 'Medicines Now', { ph: 'e.g. Ecosprin 75, Metformin 500, or None' })}
            {input('medical_history', 'Medical History', { ph: 'e.g. Diabetes, BP, or None', multi: true, max: 1000 })}
            {input('email', 'Email', { kb: 'email-address', max: 200 })}
            {input('address', 'Address', { multi: true, max: 1000 })}
            {input('emergency_contact_name', 'Emergency Contact Name', { max: 120 })}
            {input('emergency_contact_phone', 'Emergency Contact Mobile', { kb: 'phone-pad', max: 15 })}
          </ScrollView>
          <View style={st.foot}><Button label="Save Details" busy={busy} onPress={save} /></View>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '800', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.4 },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink },
  foot: { padding: 12, backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
})
