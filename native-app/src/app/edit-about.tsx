// Edit My Profile (7 Dec 2026): for every dentist, students and no-clinic
// dentists included. Same fields as dentistinindia.in/professional/me/edit:
// About, courses/talks/publications and hospital affiliations.
import { useEffect, useState } from 'react'
import { Alert, Text, TextInput } from 'react-native'
import { router } from 'expo-router'
import { Button, Card } from '../components/ui'
import { Screen, t, useLoad } from '../components/Screen'
import { send } from '../lib/api'
import { C } from '../lib/theme'

interface About { bio: string; publications: string; hospitalAffiliations: string }

export default function EditAbout() {
  const load = useLoad<About>('/api/app/about')
  const [f, setF] = useState<About | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (load.data && !f) setF(load.data) }, [load.data, f])
  async function save() {
    if (!f) return
    setBusy(true)
    try { await send('/api/app/about', f, 'PATCH'); router.back() }
    catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }
  const field = (key: keyof About, label: string, hint: string, lines = 4) => (
    <Card style={{ gap: 8 }}>
      <Text style={t.h}>{label}</Text>
      <Text style={t.sub}>{hint}</Text>
      <TextInput value={f?.[key] ?? ''} onChangeText={v => setF(x => x && { ...x, [key]: v })} multiline maxLength={4000}
        placeholderTextColor={C.faint} style={[t.input, { minHeight: lines * 22, textAlignVertical: 'top' }]} accessibilityLabel={label} />
    </Card>
  )
  return (
    <Screen title="Edit My Profile" load={load}>{() => (
      <>
        {field('bio', 'About', 'A few lines about you and your work. Colleagues see this on your profile.', 5)}
        {field('publications', 'Courses, Talks and Publications', 'Courses you teach, talks, papers. One per line.')}
        {field('hospitalAffiliations', 'Hospital Affiliations', 'Hospitals or colleges you work with. One per line.', 3)}
        <Button label="Save" busy={busy} onPress={save} />
      </>
    )}</Screen>
  )
}
