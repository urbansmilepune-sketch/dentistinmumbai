// Ask colleagues for an opinion on a case or an Ask dentistIN answer.
// Up to 3 people: dentistIN dentists found by name, or anyone by WhatsApp
// number. They get a WhatsApp message with a link to reply.
import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, Button, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { C, R } from '../lib/theme'

const MAX = 3
type Found = { id: string; name: string; city: string | null; clinic: string | null; photo: string | null; verified: boolean }
type Pick = { key: string; label: string; sub: string; person: { dentistId: string } | { name: string; phone: string } }

export default function Colleagues() {
  const { caseId, askId, title } = useLocalSearchParams<{ caseId?: string; askId?: string; title?: string }>()
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Found[]>([])
  const [searching, setSearching] = useState(false)
  const [picked, setPicked] = useState<Pick[]>([])
  const [byPhone, setByPhone] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) { setFound([]); setSearching(false); return }
    setSearching(true)
    const t = setTimeout(async () => {
      try { setFound((await api<{ results: Found[] }>(`/api/colleagues/search?q=${encodeURIComponent(term)}`)).results) } catch { setFound([]) }
      setSearching(false)
    }, 300)
    return () => clearTimeout(t)
  }, [q])

  const full = picked.length >= MAX
  const add = (p: Pick) => {
    if (full || picked.some(x => x.key === p.key)) return
    tap()
    setPicked(cur => [...cur, p])
  }

  function addPhone() {
    const digits = phone.replace(/\D/g, '').slice(-10)
    if (name.trim().length < 2) return setError('Add their name.')
    if (!/^[6-9]\d{9}$/.test(digits)) return setError('Enter a 10-digit mobile number.')
    setError(null)
    add({ key: `p${digits}`, label: name.trim(), sub: `+91 ${digits}`, person: { name: name.trim(), phone: digits } })
    setName(''); setPhone(''); setByPhone(false)
  }

  async function submit() {
    if (!picked.length) return setError('Pick at least one colleague.')
    setBusy(true)
    setError(null)
    try {
      await send('/api/opinions', { caseId, askId, people: picked.map(p => p.person), note: note.trim() || undefined })
      Alert.alert('Sent', `${picked.length === 1 ? picked[0].label + ' gets' : 'They get'} a WhatsApp message with a link to reply. Replies show on the ${caseId ? 'case' : 'answer'}.`)
      router.back()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }} edges={['top', 'bottom']}>
      <TopBar title="Send to Colleagues" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
          {title ? <Text style={st.about} numberOfLines={2}>About: {title}</Text> : null}

          <View style={{ gap: 8 }}>
            <Text style={st.label}>Who should answer? ({picked.length}/{MAX})</Text>
            {picked.map(p => (
              <View key={p.key} style={st.picked}>
                <Avatar name={p.label} photo={null} size={34} />
                <View style={{ flex: 1 }}>
                  <Text style={st.name}>{p.label}</Text>
                  <Text style={st.sub}>{p.sub}</Text>
                </View>
                <Pressable hitSlop={10} onPress={() => setPicked(cur => cur.filter(x => x.key !== p.key))}><Ionicons name="close-circle" size={22} color={C.faint} /></Pressable>
              </View>
            ))}
          </View>

          {!full && !byPhone && (
            <>
              <View style={st.search}>
                <Ionicons name="search" size={18} color={C.mute} />
                <TextInput value={q} onChangeText={setQ} placeholder="Search dentists by name" placeholderTextColor={C.faint} style={st.searchInput} autoCorrect={false} />
                {searching && <ActivityIndicator size="small" color={C.tealDark} />}
              </View>
              {found.map(f => (
                <Pressable key={f.id} style={st.result} onPress={() => { add({ key: f.id, label: f.name, sub: [f.clinic, f.city].filter(Boolean).join(' · '), person: { dentistId: f.id } }); setQ('') }}>
                  <Avatar name={f.name} photo={f.photo} size={38} />
                  <View style={{ flex: 1 }}>
                    <Text style={st.name}>{f.name}{f.verified ? ' ✓' : ''}</Text>
                    <Text style={st.sub} numberOfLines={1}>{[f.clinic, f.city].filter(Boolean).join(' · ')}</Text>
                  </View>
                  <Ionicons name="add-circle" size={24} color={C.tealDark} />
                </Pressable>
              ))}
              <Pressable onPress={() => { tap(); setByPhone(true) }} hitSlop={8}>
                <Text style={st.link}>Not on dentistIN? Add by WhatsApp number</Text>
              </Pressable>
            </>
          )}

          {!full && byPhone && (
            <View style={st.phoneBox}>
              <TextInput value={name} onChangeText={setName} placeholder="Their name" placeholderTextColor={C.faint} style={st.input} />
              <TextInput value={phone} onChangeText={setPhone} placeholder="WhatsApp number" placeholderTextColor={C.faint} keyboardType="phone-pad" style={st.input} maxLength={14} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button label="Cancel" kind="light" style={{ flex: 1 }} onPress={() => setByPhone(false)} />
                <Button label="Add" style={{ flex: 1 }} onPress={addPhone} />
              </View>
            </View>
          )}

          <View style={{ gap: 8 }}>
            <Text style={st.label}>Note (Optional)</Text>
            <TextInput value={note} onChangeText={setNote} maxLength={300} multiline placeholder="e.g. Would value your view on the bone graft" placeholderTextColor={C.faint} style={[st.input, { minHeight: 70 }]} />
          </View>

          {error && <Text style={st.err}>{error}</Text>}
          <Button label={`Send on WhatsApp${picked.length ? ` (${picked.length})` : ''}`} onPress={submit} busy={busy} disabled={!picked.length} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  about: { fontSize: 14, color: C.body, backgroundColor: C.bg, padding: 12, borderRadius: 12 },
  label: { fontSize: 14, fontWeight: '800', color: C.ink },
  picked: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#EAF6FF', borderRadius: 12, padding: 10 },
  name: { fontSize: 15, fontWeight: '700', color: C.ink },
  sub: { fontSize: 12.5, color: C.mute, marginTop: 1 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, height: 50 },
  searchInput: { flex: 1, fontSize: 16, color: C.ink },
  result: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  link: { color: C.tealDark, fontWeight: '700', fontSize: 14.5 },
  phoneBox: { gap: 10, backgroundColor: C.bg, padding: 12, borderRadius: 14 },
  input: { borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: C.ink, backgroundColor: '#fff', textAlignVertical: 'top' },
  err: { color: C.red, fontSize: 14 },
})
