// Share a quick question or update with dentists (no photos). Goes live
// straight away in the feed, same as the post box on dentistinindia.in.
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Button, Chip } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { send } from '../lib/api'
import { clearHomeMemory } from '../lib/useHome'
import { C, R } from '../lib/theme'

type Kind = 'question' | 'update'

export default function ShareUpdate() {
  const params = useLocalSearchParams<{ kind?: string }>()
  const [kind, setKind] = useState<Kind>(params.kind === 'question' ? 'question' : 'update')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function post() {
    const text = body.trim()
    if (text.length < 10) return setError('Write a little more (at least 10 characters).')
    setBusy(true)
    setError(null)
    try {
      await send('/api/network-posts', { kind, body: text })
      clearHomeMemory()
      router.back()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }} edges={['top', 'bottom']}>
      <TopBar title="Share with dentists" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label="Update" on={kind === 'update'} onPress={() => setKind('update')} />
            <Chip label="Question" on={kind === 'question'} onPress={() => setKind('question')} />
          </View>
          <TextInput
            value={body} onChangeText={setBody} multiline maxLength={2000} autoFocus
            placeholder={kind === 'question' ? 'Ask dentists across India. e.g. Which composite do you trust for class II?' : 'A course you did, a milestone, a tip for colleagues'}
            placeholderTextColor={C.faint} style={st.input}
          />
          <Text style={st.hint}>Shown to dentists only. No patient names, faces or phone numbers. For a case with photos, use Post a case.</Text>
          {error && <Text style={st.err}>{error}</Text>}
          <Button label="Post" busy={busy} onPress={post} disabled={body.trim().length < 10} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  input: { minHeight: 160, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, padding: 14, fontSize: 16.5, color: C.ink, textAlignVertical: 'top' },
  hint: { fontSize: 12.5, color: C.mute, lineHeight: 17 },
  err: { color: C.red, fontSize: 14 },
})
