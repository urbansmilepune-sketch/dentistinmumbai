// Delete my account, inside the app (Apple and Google rule). Same as the
// website's /delete-account: POST /api/account/delete { confirm: 'DELETE' }.
// Network content goes at once; clinic records follow by email within 7 days.
import { useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button, Card } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { send } from '../lib/api'
import { signOut } from '../lib/auth'
import { clearHomeMemory } from '../lib/useHome'
import { unregisterPush } from '../lib/push'
import { C, R } from '../lib/theme'

export default function DeleteAccount() {
  const [confirm, setConfirm] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const ready = confirm.trim().toUpperCase() === 'DELETE'

  async function submit() {
    if (!ready) return
    setBusy(true)
    try {
      await send('/api/account/delete', { confirm: 'DELETE', reason: reason.trim() || undefined })
      Alert.alert('Your account is being deleted', 'Your cases and replies are gone and you are signed out. We’ll email you within 7 days about your clinic records.')
      await unregisterPush().catch(() => {})
      clearHomeMemory()
      await signOut()
    } catch (e) {
      setBusy(false)
      Alert.alert('Could not delete', (e as Error).message)
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar title="Delete My Account" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 12, gap: 12 }} keyboardShouldPersistTaps="handled">
          <Card style={{ gap: 8, backgroundColor: C.redSoft }}>
            <Text style={st.h}>This can’t be undone</Text>
            <Text style={st.p}>Deleted straight away: your cases with their photos and discussion, your comments, posts and replies, and your likes, saved cases, follows and blocks.</Text>
            <Text style={st.p}>Your clinic records: patient records, prescriptions and bills are clinical records your clinic must keep. Within 7 days our team will email you to export them, then close your clinic page, dashboard and login.</Text>
          </Card>
          <Text style={st.label}>Why are you leaving? (optional)</Text>
          <TextInput value={reason} onChangeText={setReason} placeholder="Tell us what didn’t work" placeholderTextColor={C.faint} style={[st.input, { minHeight: 80, textAlignVertical: 'top', paddingTop: 12 }]} multiline maxLength={1000} />
          <Text style={st.label}>Type DELETE to Confirm</Text>
          <TextInput value={confirm} onChangeText={setConfirm} placeholder="DELETE" placeholderTextColor={C.faint} style={st.input} autoCapitalize="characters" autoCorrect={false} maxLength={10} />
          <Button label="Delete My Account" busy={busy} disabled={!ready} onPress={submit} style={{ backgroundColor: ready ? C.red : '#CBD5E1' }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  h: { fontSize: 16, fontWeight: '800', color: '#991B1B' },
  p: { fontSize: 14, color: '#7F1D1D', lineHeight: 20 },
  label: { fontSize: 13, fontWeight: '800', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 4 },
  input: { minHeight: 50, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 14, fontSize: 16, color: C.ink, backgroundColor: '#fff' },
})
