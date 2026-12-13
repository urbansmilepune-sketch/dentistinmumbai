// Verified Dentist Badge (7 Dec 2026, same as dentistinindia.in/verify):
// State Dental Council + registration number; our team checks it.
import { useEffect, useState } from 'react'
import { Alert, Text, TextInput, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Button, Card, Chip } from '../components/ui'
import { Screen, t, useLoad } from '../components/Screen'
import { send } from '../lib/api'
import { C } from '../lib/theme'
import { StudentIdCard } from '../components/StudentIdCard'

interface Data { state: 'verified' | 'pending' | 'needs_details'; regNumber: string; councilState: string; note: string; student: boolean; councils: string[] }

export default function VerifyScreen() {
  const { next } = useLocalSearchParams<{ next?: string }>()
  const load = useLoad<Data>('/api/app/verify')
  const [council, setCouncil] = useState('')
  const [reg, setReg] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (load.data) { setCouncil(c => c || load.data!.councilState); setReg(r => r || load.data!.regNumber) } }, [load.data])
  async function submit() {
    setBusy(true)
    try {
      await send('/api/india/verify', { council, reg })
      Alert.alert('Sent for checking', 'Our team checks it with your State Dental Council, usually within a day.')
      if (next) router.back(); else load.reload()
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <Screen title="Get Verified" load={load}>{() => {
      const d = load.data!
      // Students verify with their college ID card (12 Dec 2026).
      if (d.student) return (
        <>
          <Text style={t.sub}>Upload your college ID card once. When our team approves it, you become a verified student: you can join student contests, show up in your college’s ranking and ask in Ask Anonymously.</Text>
          <StudentIdCard next={next} />
        </>
      )
      return (
        <>
          <Text style={t.sub}>The verified badge shows next to your name on cases, Ask dentistIN and your profile. It tells colleagues and patients we checked your State Dental Council registration.</Text>
          {d.state === 'verified' ? (
            <Card style={{ gap: 8 }}>
              <Text style={[t.h, { color: C.tealDark }]}>✓ You Are Verified</Text>
              <Text style={t.body}>{d.councilState ? `${d.councilState} State Dental Council` : ''}{d.regNumber ? ` · Reg. no. ${d.regNumber}` : ''}</Text>
              {next ? <Button label="Continue" onPress={() => router.back()} /> : null}
            </Card>
          ) : (
            <Card style={{ gap: 12 }}>
              {d.state === 'pending' && <View style={t.note}><Text style={t.noteText}>Waiting for our check: {d.regNumber}{d.councilState ? `, ${d.councilState}` : ''}. You can already use Ask dentistIN.</Text></View>}
              {!!d.note && <View style={[t.note, { backgroundColor: C.redSoft }]}><Text style={[t.noteText, { color: '#991B1B' }]}>We could not verify the last number. {d.note}</Text></View>}
              <Text style={t.name}>State Dental Council</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{d.councils.map(c => <Chip key={c} label={c} on={council === c} onPress={() => setCouncil(c)} />)}</View>
              <Text style={t.name}>Registration Number</Text>
              <TextInput value={reg} onChangeText={setReg} placeholder="As on your certificate, e.g. A-12345" placeholderTextColor={C.faint} maxLength={40} autoCapitalize="characters" style={t.input} />
              <Button label="Submit for Verification" busy={busy} disabled={!council || reg.trim().length < 2} onPress={submit} />
            </Card>
          )}
        </>
      )
    }}</Screen>
  )
}
