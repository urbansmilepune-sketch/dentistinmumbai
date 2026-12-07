// Claim my dentistIN India profile (7 Dec 2026, same as
// dentistinindia.in/claim): up to 3 skills and one line for patients.
import { useEffect, useState } from 'react'
import { Alert, Text, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import { Button, Card, Chip } from '../components/ui'
import { Screen, t, useLoad } from '../components/Screen'
import { send } from '../lib/api'
import { C } from '../lib/theme'

interface Data { claimed: boolean; options: string[]; skills: string[]; line: string }

export default function ClaimScreen() {
  const load = useLoad<Data>('/api/app/claim')
  const [skills, setSkills] = useState<string[]>([])
  const [line, setLine] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (load.data) { setSkills(load.data.skills); setLine(load.data.line) } }, [load.data])
  const toggle = (s: string) => setSkills(x => x.includes(s) ? x.filter(y => y !== s) : x.length >= 3 ? x : [...x, s])
  async function save() {
    setBusy(true)
    try {
      await send('/api/professional/me', { top_skills: skills, patient_line: line, ...(load.data?.claimed ? {} : { claim: true }) }, 'PATCH')
      Alert.alert(load.data?.claimed ? 'Saved' : 'Profile claimed', 'You can now reply and message colleagues.')
      router.back()
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <Screen title={load.data?.claimed ? 'My Profile' : 'Claim My Profile'} load={load}>{() => (
      <Card style={{ gap: 12 }}>
        <Text style={t.sub}>Your free dentistIN India profile lets you reply, message colleagues and get found. It takes a minute.</Text>
        <Text style={t.name}>What you do most (up to 3)</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{load.data!.options.map(o => <Chip key={o} label={o} on={skills.includes(o)} onPress={() => toggle(o)} />)}</View>
        <Text style={t.name}>One line for patients (optional)</Text>
        <TextInput value={line} onChangeText={setLine} placeholder="e.g. Gentle root canals in one visit" placeholderTextColor={C.faint} maxLength={140} style={t.input} />
        <Button label={load.data!.claimed ? 'Save' : 'Claim My Profile'} busy={busy} disabled={skills.length === 0} onPress={save} />
      </Card>
    )}</Screen>
  )
}
