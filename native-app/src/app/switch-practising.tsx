// Switch to Practising (3 Dec 2026): a dental student who has graduated adds
// their council registration and clinic. Same as the website's
// /professional/me/switch (POST /api/student/switch). Followers, cases and
// comments stay; the clinic goes live on the city site, or on dentistin.in
// for a town with no city site.
import { useEffect, useMemo, useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Button, Card, Chip } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, publicGet } from '../lib/api'
import { useHome } from '../lib/useHome'
import { C, R, TAP } from '../lib/theme'

// Same lists as the website (src/lib/verification.ts, JoinForm).
const COUNCILS = [
  'Andhra Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha',
  'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
]
const SPECIALIZATIONS = [
  'General Dentist', 'Orthodontist', 'Implantologist', 'Endodontist', 'Periodontist',
  'Oral Surgeon', 'Pedodontist', 'Prosthodontist', 'Cosmetic Dentist',
]
type City = { slug: string; name: string }

export default function SwitchPractising() {
  const { reload } = useHome()
  const [cities, setCities] = useState<City[]>([])
  const [council, setCouncil] = useState('')
  const [councilQ, setCouncilQ] = useState('')
  const [reg, setReg] = useState('')
  const [clinic, setClinic] = useState('')
  const [place, setPlace] = useState('')
  const [spec, setSpec] = useState('General Dentist')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  useEffect(() => {
    publicGet<{ cities?: City[] }>('/api/app/auth/options').then(r => setCities(r.cities || [])).catch(() => {})
  }, [])

  const placeText = place.trim()
  const city = useMemo(() => cities.find(c => c.name.toLowerCase() === placeText.toLowerCase()) || null, [cities, placeText])
  const suggestions = useMemo(() => {
    if (city || placeText.length < 2) return []
    const q = placeText.toLowerCase()
    return cities.filter(c => c.name.toLowerCase().includes(q)).slice(0, 6)
  }, [cities, city, placeText])
  const councilMatches = useMemo(() => {
    const q = councilQ.trim().toLowerCase()
    return q ? COUNCILS.filter(c => c.toLowerCase().includes(q)).slice(0, 8) : COUNCILS.slice(0, 8)
  }, [councilQ])

  async function submit() {
    if (!council) return setError('Pick your State Dental Council.')
    if (reg.trim().length < 2) return setError('Enter your registration number.')
    if (!clinic.trim()) return setError('Enter the clinic you practise at.')
    if (placeText.length < 2) return setError('Enter your city, town or district.')
    setError(null)
    setBusy(true)
    try {
      const r = await api<{ message: string }>('/api/student/switch', {
        method: 'POST',
        body: JSON.stringify({
          council_state: council, mci_number: reg.trim(), clinic_name: clinic.trim(), specialization: spec,
          city: city ? city.slug : 'other', town: city ? '' : placeText,
        }),
      })
      setDone(r.message)
      reload()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar title="Switch to Practising" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 12 }} keyboardShouldPersistTaps="handled">
          {done ? (
            <Card style={{ gap: 12 }}>
              <Text style={st.h}>You&apos;re Practising Now</Text>
              <Text style={st.body}>{done}</Text>
              <Text style={st.body}>Finish your clinic setup (photo, fees, hours, map) from the Clinic tab.</Text>
              <Button label="Done" onPress={() => router.back()} />
            </Card>
          ) : (
            <>
              <Text style={st.body}>Congratulations! Your followers, cases and comments stay with you.</Text>
              <Card style={{ gap: 2 }}>
                <Text style={st.step}>1. Registration</Text>
                <Text style={st.label}>State Dental Council</Text>
                {council ? (
                  <View style={st.chips}><Chip label={council} on onPress={() => { setCouncil(''); setCouncilQ('') }} /></View>
                ) : (
                  <>
                    <TextInput value={councilQ} onChangeText={setCouncilQ} style={st.input} placeholder="Type your state" placeholderTextColor={C.faint} autoCorrect={false} />
                    <View style={st.chips}>{councilMatches.map(c => <Chip key={c} label={c} onPress={() => setCouncil(c)} />)}</View>
                  </>
                )}
                <Text style={st.label}>Registration Number</Text>
                <TextInput value={reg} onChangeText={setReg} style={st.input} placeholder="As issued by your State Dental Council" placeholderTextColor={C.faint} autoCapitalize="characters" autoCorrect={false} maxLength={40} />
              </Card>
              <Card style={{ gap: 2 }}>
                <Text style={st.step}>2. Your Clinic</Text>
                <Text style={st.label}>Clinic Name</Text>
                <TextInput value={clinic} onChangeText={setClinic} style={st.input} placeholder="The clinic you own or work at" placeholderTextColor={C.faint} maxLength={200} />
                <Text style={st.label}>City, Town or District</Text>
                <TextInput value={place} onChangeText={setPlace} style={st.input} placeholder="e.g. Pune, Baramati, Hajipur" placeholderTextColor={C.faint} maxLength={80} />
                {suggestions.length > 0 && <View style={st.chips}>{suggestions.map(c => <Chip key={c.slug} label={c.name} onPress={() => setPlace(c.name)} />)}</View>}
                {city ? <Text style={st.hint}>Your clinic will be listed on the DentistIn site for {city.name}.</Text>
                  : placeText.length >= 2 ? <Text style={st.hint}>No city site for {placeText} yet. Your clinic will be listed on dentistin.in under {placeText}, and moves to a city site if one opens.</Text> : null}
                <Text style={st.label}>Specialization</Text>
                <View style={st.chips}>{SPECIALIZATIONS.map(s => <Chip key={s} label={s} on={spec === s} onPress={() => setSpec(s)} />)}</View>
              </Card>
              <Card>
                <Text style={st.step}>3. Finish Setup</Text>
                <Text style={st.body}>Photo, fees, hours and map: the same 5 steps every dentist does.</Text>
              </Card>
              {error && <Text style={st.err}>{error}</Text>}
              <Button label="Switch to Practising" onPress={submit} busy={busy} />
              <Text style={st.small}>Our team checks your number on the council register, usually within a day.</Text>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  h: { fontSize: 20, fontWeight: '800', color: C.ink },
  body: { fontSize: 15, color: C.body, lineHeight: 21 },
  step: { fontSize: 16, fontWeight: '800', color: C.ink, marginBottom: 4 },
  label: { fontSize: 13, fontWeight: '700', color: C.mute, marginTop: 12, marginBottom: 6 },
  input: { minHeight: TAP, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 14, fontSize: 16, color: C.ink, backgroundColor: '#fff' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  hint: { fontSize: 13.5, color: C.tealDark, marginTop: 8, lineHeight: 19 },
  err: { color: C.red, fontSize: 14 },
  small: { fontSize: 13, color: C.mute, textAlign: 'center' },
})
