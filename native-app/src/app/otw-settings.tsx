// Open to Work (4 Dec 2026, job-posts/mockup.html screen 11). Turn it on,
// pick roles and where, and choose who sees it: only signed-in dentists with
// a clinic (never patients or Google), or nobody. Hidden from the clinic you
// work at now by default. Job alerts: at most one a day.
import { useEffect, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { C, R } from '../lib/theme'

interface Settings { allowed: boolean; open: boolean; roles: string[]; place: string; visibility: 'clinics' | 'hidden'; hideCurrent: boolean; alerts: boolean; roleOptions: string[] }

export default function OtwSettings() {
  const [s, setS] = useState<Settings | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS(x => x && { ...x, [k]: v })

  useEffect(() => { api<Settings>('/api/me/open-to-work').then(setS).catch(e => setError((e as Error).message)) }, [])

  async function save() {
    if (!s) return
    setBusy(true)
    try {
      await send('/api/me/open-to-work', { open: s.open, roles: s.roles, place: s.place, visibility: s.visibility, hideCurrent: s.hideCurrent, alerts: s.alerts })
      router.back()
    } catch (e) { Alert.alert('Could not save', (e as Error).message) } finally { setBusy(false) }
  }

  const toggleRole = (r: string) => s && set('roles', s.roles.includes(r) ? s.roles.filter(x => x !== r) : [...s.roles, r])

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Open to Work" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {error ? <Card><Text style={st.body}>{error}</Text></Card>
            : !s ? <Skeleton style={{ height: 260, borderRadius: R.card }} />
            : !s.allowed ? <Card><Text style={st.body}>Open to Work is for registered dentists. Students can apply to internships on the Jobs page.</Text></Card>
            : <>
              <Card style={st.row}>
                <View style={{ flex: 1 }}>
                  <Text style={st.h}>I’m Open to Work</Text>
                  <Text style={st.hint}>Get job alerts and let clinics find you.</Text>
                </View>
                <Switch value={s.open} onValueChange={v => set('open', v)} />
              </Card>
              {s.open && <>
                <Card style={{ gap: 8 }}>
                  <Text style={st.label}>Roles (leave empty for any)</Text>
                  <View style={st.wrap}>{s.roleOptions.map(r => <Chip key={r} label={r} on={s.roles.includes(r)} onPress={() => toggleRole(r)} />)}</View>
                  <Text style={st.label}>Where</Text>
                  <TextInput value={s.place} onChangeText={v => set('place', v)} maxLength={80} placeholder="e.g. Pune, or Anywhere" placeholderTextColor={C.faint} style={st.input} />
                </Card>
                <Card style={{ gap: 6 }}>
                  <Text style={st.label}>Who Sees It</Text>
                  <Radio on={s.visibility === 'clinics'} title="Clinic owners on dentistIN" sub="Only signed-in dentists with a clinic. Never patients or Google." onPress={() => set('visibility', 'clinics')} />
                  <Radio on={s.visibility === 'hidden'} title="Nobody" sub="You still get job alerts and can apply." onPress={() => set('visibility', 'hidden')} />
                  {s.visibility === 'clinics' && (
                    <View style={[st.row, { marginTop: 6 }]}>
                      <Text style={[st.body, { flex: 1 }]}>Hide from the clinic I work at now</Text>
                      <Switch value={s.hideCurrent} onValueChange={v => set('hideCurrent', v)} />
                    </View>
                  )}
                </Card>
                <Card style={st.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.body}>Job alerts</Text>
                    <Text style={st.hint}>At most one a day, for jobs that match your roles and place.</Text>
                  </View>
                  <Switch value={s.alerts} onValueChange={v => set('alerts', v)} />
                </Card>
              </>}
              <Button label="Save" busy={busy} onPress={save} />
            </>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

function Radio({ on, title, sub, onPress }: { on: boolean; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={() => { tap(); onPress() }} style={st.radio} accessibilityRole="radio" accessibilityState={{ checked: on }}>
      <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? C.tealDark : C.faint} />
      <View style={{ flex: 1 }}><Text style={st.body}>{title}</Text><Text style={st.hint}>{sub}</Text></View>
    </Pressable>
  )
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  h: { fontSize: 16, fontWeight: '800', color: C.ink },
  label: { fontSize: 14, fontWeight: '800', color: C.ink, marginTop: 2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  body: { color: C.body, fontSize: 15, lineHeight: 21 },
  hint: { color: C.mute, fontSize: 13 },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink, backgroundColor: '#fff' },
  radio: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, minHeight: 48 },
})
