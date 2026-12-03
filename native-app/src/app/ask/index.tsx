// Ask DentistIn: a clinical question answered from PubMed research, with sources.
import { useState } from 'react'
import { KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Chip } from '../../components/ui'
import { TopBar } from '../../components/TopBar'
import { ApiError, send } from '../../lib/api'
import { webUrl } from '../../lib/config'
import { C, R } from '../../lib/theme'

const EXAMPLES = [
  'Is chlorhexidine better than saline for dry socket?',
  'Survival of zirconia vs PFM crowns on molars?',
  'Does pre-op ibuprofen reduce endo pain?',
]

export default function Ask() {
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [needsVerify, setNeedsVerify] = useState(false)

  async function ask() {
    const question = q.replace(/\s+/g, ' ').trim()
    if (question.length < 10) return setError('Write a little more (at least 10 characters).')
    setBusy(true)
    setError(null)
    try {
      const r = await send<{ id: string }>('/api/ask', { question }, 'POST', 75_000)
      router.replace({ pathname: '/ask/[id]', params: { id: r.id } })
    } catch (e) {
      setError((e as Error).message)
      setNeedsVerify(e instanceof ApiError && e.status === 403)
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }} edges={['top', 'bottom']}>
      <TopBar title="Ask DentistIn" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
          <View style={st.hero}>
            <Ionicons name="sparkles" size={22} color="#4338CA" />
            <Text style={st.heroText}>Answers come only from published research on PubMed, with every source listed. Free for dentists.</Text>
          </View>
          <TextInput
            value={q} onChangeText={setQ} multiline maxLength={500} autoFocus
            placeholder="Ask a clinical question" placeholderTextColor={C.faint} style={st.input}
          />
          <Text style={st.hint}>Ask about the clinical problem only. No patient names or phone numbers.</Text>
          {error && <Text style={st.err}>{error}</Text>}
          {needsVerify && <Button label="Add registration number" kind="ghost" onPress={() => Linking.openURL(webUrl('/account'))} />}
          <Button label={busy ? 'Reading the research…' : 'Ask'} busy={busy} onPress={ask} />
          {busy && <Text style={[st.hint, { textAlign: 'center' }]}>This takes about 20 seconds.</Text>}
          {!busy && (
            <View style={{ gap: 8, marginTop: 6 }}>
              <Text style={st.label}>Try</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {EXAMPLES.map(e => <Chip key={e} label={e} onPress={() => setQ(e)} />)}
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  hero: { flexDirection: 'row', gap: 10, backgroundColor: '#EEF2FF', borderRadius: R.card, padding: 14, alignItems: 'flex-start' },
  heroText: { flex: 1, fontSize: 14, color: '#312E81', lineHeight: 20 },
  input: { minHeight: 120, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, padding: 14, fontSize: 17, color: C.ink, textAlignVertical: 'top' },
  hint: { fontSize: 12.5, color: C.mute },
  label: { fontSize: 13, fontWeight: '800', color: C.mute },
  err: { color: C.red, fontSize: 14 },
})
