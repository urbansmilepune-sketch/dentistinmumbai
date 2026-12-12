// College ID check for students in the app (12 Dec 2026, same as
// dentistinindia.in/verify for students): confirm the college (suggestions
// from the college list, or type a new one) and upload a photo of the
// college ID card. Only our team sees the card.
import { useEffect, useState } from 'react'
import { Alert, Image, Pressable, Text, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import { Button, Card } from './ui'
import { t } from './Screen'
import { api } from '../lib/api'
import { pickPhoto } from '../lib/photo'
import { C } from '../lib/theme'

interface Info { ready: boolean; status: 'none' | 'pending' | 'approved' | 'rejected'; verified: boolean; note: string; college: string }

export function StudentIdCard({ next }: { next?: string }) {
  const [info, setInfo] = useState<Info | null>(null)
  const [college, setCollege] = useState('')
  const [sugg, setSugg] = useState<Array<{ id: string; name: string }>>([])
  const [photo, setPhoto] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api<Info>('/api/student-id').then(d => { setInfo(d); setCollege(c => c || d.college) }).catch(e => Alert.alert('College ID', (e as Error).message))
  }, [])
  useEffect(() => {
    const q = college.trim()
    if (q.length < 3) return
    const id = setTimeout(() => {
      api<{ colleges: Array<{ id: string; name: string }> }>(`/api/colleges?q=${encodeURIComponent(q)}`).then(d => setSugg(d.colleges || [])).catch(() => {})
    }, 300)
    return () => clearTimeout(id)
  }, [college])

  async function pick(from: 'camera' | 'library') {
    try { const uri = await pickPhoto(from); if (uri) setPhoto(uri) } catch (e) { Alert.alert('Photo', (e as Error).message) }
  }

  async function submit() {
    if (!photo) return Alert.alert('Add a photo of your college ID card')
    if (college.trim().length < 4) return Alert.alert('Type your college name')
    setBusy(true)
    try {
      const form = new FormData()
      form.append('file', { uri: photo, name: 'college-id.jpg', type: 'image/jpeg' } as unknown as Blob)
      form.append('college', college.trim())
      const r = await api<{ ok: boolean; info: Info }>('/api/student-id', { method: 'POST', body: form })
      setInfo(r.info); setPhoto(null)
      Alert.alert('Sent for checking', 'Our team usually checks college IDs within a day.')
    } catch (e) { Alert.alert('Could not upload', (e as Error).message) } finally { setBusy(false) }
  }

  if (!info) return null
  if (!info.ready) return <Card><Text style={t.body}>The college ID check opens soon.</Text></Card>
  if (info.verified) {
    return (
      <Card style={{ gap: 8 }}>
        <Text style={[t.h, { color: C.tealDark }]}>✓ Verified Student</Text>
        <Text style={t.body}>We checked your college ID{info.college ? ` for ${info.college}` : ''}.</Text>
        {next ? <Button label="Continue" onPress={() => router.back()} /> : null}
      </Card>
    )
  }
  const typed = college.trim().toLowerCase()
  return (
    <Card style={{ gap: 10 }}>
      {info.status === 'pending' && <View style={t.note}><Text style={t.noteText}>Waiting for our check. You can upload a clearer photo if you like.</Text></View>}
      {info.status === 'rejected' && !!info.note && <View style={[t.note, { backgroundColor: C.redSoft }]}><Text style={[t.noteText, { color: '#991B1B' }]}>Please upload again. {info.note}</Text></View>}
      <Text style={t.name}>Your Dental College</Text>
      <TextInput value={college} onChangeText={setCollege} placeholder="Start typing your college name" placeholderTextColor={C.faint} maxLength={120} style={t.input} />
      {sugg.filter(s => s.name.toLowerCase() !== typed).slice(0, 5).map(s => (
        <Pressable key={s.id} onPress={() => { setCollege(s.name); setSugg([]) }} style={{ paddingVertical: 8 }}>
          <Text style={[t.body, { color: C.tealDark }]}>{s.name}</Text>
        </Pressable>
      ))}
      <Text style={t.sub}>Pick it from the list if it shows. If not, type the full name and we add it.</Text>
      <Text style={t.name}>Photo of Your College ID Card</Text>
      {photo && <Image source={{ uri: photo }} style={{ width: '100%', height: 200, borderRadius: 10, backgroundColor: C.bg }} resizeMode="contain" />}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button label="Take Photo" kind="ghost" style={{ flex: 1 }} onPress={() => pick('camera')} />
        <Button label="From Gallery" kind="ghost" style={{ flex: 1 }} onPress={() => pick('library')} />
      </View>
      <Text style={t.sub}>Front of the card, with your name and college readable. Only our team sees it. It never shows on your profile.</Text>
      <Button label={info.status === 'pending' ? 'Upload Again' : 'Send for Checking'} busy={busy} onPress={submit} />
    </Card>
  )
}
