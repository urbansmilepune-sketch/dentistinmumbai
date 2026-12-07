// Articles for patients: write one (treatment explainer, patient FAQ, case
// story, dental tip), see which are being checked, live or need changes.
// Live articles show on your public profile. Uses /api/dentist/articles.
import { useCallback, useState } from 'react'
import { Alert, FlatList, KeyboardAvoidingView, Linking, Platform, Pressable, RefreshControl, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from 'expo-router'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar, BarIcon } from '../components/TopBar'
import { api, send } from '../lib/api'
import { webUrl } from '../lib/config'
import { shortDate } from '../lib/clinic'
import { C, R } from '../lib/theme'

interface Article { id: string; title: string; slug: string; topic_type: string; status: string; rejection_reason: string | null; created_at: string }
const TOPICS: Array<[string, string, string]> = [
  ['treatment_explainer', 'Treatment explainer', 'What happens in a root canal, and is it painful?'],
  ['patient_faq', 'Patient FAQ', 'Everything patients ask me about braces'],
  ['case_story', 'Case story', 'How we saved a cracked front tooth'],
  ['dental_tip', 'Dental tip', 'Five things to do after a tooth extraction'],
]
const STATUS: Record<string, { label: string; bg: string; fg: string }> = {
  pending: { label: 'Being checked', bg: C.amberSoft, fg: C.amberInk },
  published: { label: 'Live', bg: '#DCFCE7', fg: '#166534' },
  rejected: { label: 'Needs Changes', bg: C.redSoft, fg: '#991B1B' },
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export default function Articles() {
  const [data, setData] = useState<{ articles: Article[]; dentistSlug: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [writing, setWriting] = useState(false)
  const [form, setForm] = useState({ topic: 'treatment_explainer', title: '', body: '', consent: false })
  const [busy, setBusy] = useState(false)
  const [drafting, setDrafting] = useState(false)

  const load = useCallback(async () => {
    try { setData(await api('/api/dentist/articles')); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  async function submit() {
    if (form.title.trim().length < 5) return Alert.alert('Add a title')
    if (form.body.trim().length < 200) return Alert.alert('Write a little more', 'An article needs at least a few paragraphs (200 letters).')
    setBusy(true)
    try {
      // Paragraphs become <p> blocks, the same HTML the website editor makes.
      const content = form.body.trim().split(/\n\s*\n/).map(p => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('')
      await send('/api/dentist/articles', { title: form.title.trim(), content, topic_type: form.topic, patient_consent: form.consent })
      tap(); setWriting(false); setForm({ topic: 'treatment_explainer', title: '', body: '', consent: false })
      Alert.alert('Sent for checking', 'The dentistIN team checks it, then it goes live on your profile.')
      await load()
    } catch (e) { Alert.alert('Could not send', (e as Error).message) }
    finally { setBusy(false) }
  }

  // Draft with AI (Phase 4, Dec 2026): the website's own AI draft, written
  // from the title and topic. The dentist reads and edits it before sending.
  async function draft() {
    if (form.title.trim().length < 5) return Alert.alert('Add a title first', 'The title guides the draft.')
    const go = async () => {
      setDrafting(true)
      try {
        const r = await send<{ text?: string }>('/api/dentist/articles/ai-draft', { title: form.title.trim(), topic_type: form.topic }, 'POST', 90_000)
        const text = String(r.text || '').trim()
        if (!text) throw new Error('Could not write a draft right now. Please try again or write it yourself.')
        tap(); setForm(f => ({ ...f, body: text }))
      } catch (e) { Alert.alert('Could not draft', (e as Error).message) }
      finally { setDrafting(false) }
    }
    if (form.body.trim()) Alert.alert('Replace what you wrote?', 'The AI draft will replace the text below.', [{ text: 'Keep Mine', style: 'cancel' }, { text: 'Replace', onPress: go }])
    else go()
  }

  if (writing) {
    const t = TOPICS.find(x => x[0] === form.topic)!
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
        <TopBar title="Write an Article" onBack={() => setWriting(false)} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <FlatList data={[]} renderItem={null} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 12 }} ListHeaderComponent={
            <View style={{ gap: 12 }}>
              <View style={st.wrap}>{TOPICS.map(([k, l]) => <Chip key={k} label={l} on={form.topic === k} onPress={() => setForm(f => ({ ...f, topic: k }))} />)}</View>
              <TextInput value={form.title} onChangeText={v => setForm(f => ({ ...f, title: v }))} placeholder={`Title, e.g. ${t[2]}`} placeholderTextColor={C.faint} style={st.input} maxLength={150} />
              <Button label={drafting ? 'Writing a Draft…' : 'Draft with AI'} kind="ghost" busy={drafting} onPress={draft} />
              <Text style={st.sub}>AI writes a first draft from your title. Read it and change anything before you send it.</Text>
              <TextInput value={form.body} onChangeText={v => setForm(f => ({ ...f, body: v }))} placeholder="Write in simple words for patients. Leave an empty line between paragraphs." placeholderTextColor={C.faint} multiline style={[st.input, { minHeight: 300, textAlignVertical: 'top', paddingTop: 12 }]} />
              <Text style={st.sub}>{form.body.trim().length} letters</Text>
              {form.topic === 'case_story' ? (
                <View style={st.consent}>
                  <Text style={[st.sub, { flex: 1, color: C.body }]}>The patient agreed to share this case, and no name or face is shown.</Text>
                  <Switch value={form.consent} onValueChange={v => setForm(f => ({ ...f, consent: v }))} trackColor={{ true: C.teal, false: '#CBD5E1' }} thumbColor="#fff" />
                </View>
              ) : null}
            </View>
          } />
          <View style={st.foot}><Button label="Send for Checking" busy={busy} onPress={submit} /></View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Articles" right={<BarIcon name="create-outline" label="Write an Article" onPress={() => setWriting(true)} />} />
      <FlatList
        data={data?.articles ?? []}
        keyExtractor={a => a.id}
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListEmptyComponent={
          error ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
            : !data ? <View style={{ gap: 8 }}>{[0, 1].map(i => <Skeleton key={i} style={{ height: 70, borderRadius: R.card }} />)}</View>
            : <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 22 }}><Text style={{ color: C.body, fontSize: 15, textAlign: 'center' }}>Articles help patients trust you and find you on Google.</Text><Button label="Write Your First Article" kind="ghost" onPress={() => setWriting(true)} /></Card>
        }
        renderItem={({ item: a }) => {
          const s = STATUS[a.status] ?? STATUS.pending
          const live = a.status === 'published' && data?.dentistSlug
          return (
            <Pressable onPress={() => { if (live) { tap(); Linking.openURL(webUrl(`/dentist/${data!.dentistSlug}/articles/${a.slug}`)) } }} style={st.row}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={st.name} numberOfLines={2}>{a.title}</Text>
                <Text style={st.sub}>{TOPICS.find(t => t[0] === a.topic_type)?.[1] || 'Article'} · {shortDate(a.created_at)}</Text>
                {a.status === 'rejected' && a.rejection_reason ? <Text style={[st.sub, { color: '#991B1B' }]}>{a.rejection_reason}</Text> : null}
              </View>
              <Text style={[st.pill, { backgroundColor: s.bg, color: s.fg }]}>{s.label}</Text>
            </Pressable>
          )
        }}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink, backgroundColor: '#fff' },
  consent: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: R.card, padding: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: R.card, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  name: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mute },
  pill: { fontSize: 11.5, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  foot: { padding: 12, backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
})
