// New post (App Home v2, 3 Dec 2026, approved mockup app-home-feed/mockup.html):
// ask or share anything with dentists. Pick a topic (Case, Digital Dentistry, Product,
// Practice, Job, Other), write, add up to 4 photos or a poll. Goes live
// straight away in the Home feed and on dentistinindia.in. A full case with
// before / after photos and consent still uses Post a case.
import { useEffect, useRef, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { Button, Chip, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { showActions } from '../components/ActionSheet'
import { useMentions } from '../components/Tagging'
import { api, send } from '../lib/api'
import { pickPhoto } from '../lib/photo'
import { TOPICS } from '../lib/topics'
import { homeChanged } from '../lib/useHome'
import { C, R } from '../lib/theme'

type Kind = 'question' | 'update' | 'poll'
const MAX_PHOTOS = 4

const PLACEHOLDER: Record<string, string> = {
  case: 'Share a quick case or ask what colleagues would do',
  digital: 'e.g. Which intraoral scanner are you using, and is it worth it?',
  product: 'e.g. Which bulk-fill composite do you use for class II?',
  practice: 'e.g. How do you cut no-shows at your clinic?',
  job: 'e.g. Looking for an associate endodontist, 3 days a week, Baner',
  other: 'Ask or share anything with dentists',
}

export default function NewPost() {
  const params = useLocalSearchParams<{ kind?: string; topic?: string; photo?: string; poll?: string }>()
  const [kind, setKind] = useState<Kind>(params.poll ? 'poll' : params.kind === 'update' ? 'update' : 'question')
  const [topic, setTopic] = useState<string | null>(TOPICS.some(t => t.slug === params.topic) ? params.topic! : null)
  const [body, setBody] = useState('')
  const [photos, setPhotos] = useState<Array<{ uri: string; url?: string }>>([])
  const [options, setOptions] = useState<string[]>(['', ''])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const asked = useRef(false)
  // Type @ to tag a colleague (9 Dec 2026).
  const mention = useMentions(body, setBody)

  function addPhoto() {
    if (photos.length >= MAX_PHOTOS) return Alert.alert('Up to 4 photos', 'Remove one to add another.')
    const take = async (from: 'camera' | 'library') => {
      try {
        const uri = await pickPhoto(from)
        if (uri) setPhotos(p => [...p, { uri }].slice(0, MAX_PHOTOS))
      } catch (e) {
        Alert.alert('Photo', (e as Error).message)
      }
    }
    showActions({ title: 'Add a Photo', message: 'Hide patient names and faces.', options: [{ text: 'Take a Photo', onPress: () => take('camera') }, { text: 'Choose From Gallery', onPress: () => take('library') }] })
  }
  // Home's Photo button opens the picker straight away.
  useEffect(() => { if (params.photo && !asked.current) { asked.current = true; addPhoto() } })

  async function upload(uri: string): Promise<string> {
    const form = new FormData()
    form.append('file', { uri, name: 'photo.jpg', type: 'image/jpeg' } as unknown as Blob)
    form.append('kind', 'before')
    const r = await api<{ url: string }>('/api/cases/upload-photo', { method: 'POST', body: form })
    return r.url
  }

  const pollOpts = options.map(o => o.trim()).filter(Boolean)
  const ready = body.trim().length >= 10 && (kind !== 'poll' || pollOpts.length >= 2)

  async function post() {
    const text = body.trim()
    if (text.length < 10) return setError('Write a little more (at least 10 characters).')
    if (kind === 'poll' && pollOpts.length < 2) return setError('A poll needs at least 2 choices.')
    setBusy(true)
    setError(null)
    try {
      // Upload photos one by one; a retry never uploads one twice.
      const urls: string[] = []
      for (let i = 0; i < photos.length; i++) {
        const url = photos[i].url ?? await upload(photos[i].uri)
        urls.push(url)
        setPhotos(p => p.map((x, j) => (j === i ? { ...x, url } : x)))
      }
      await send('/api/network-posts', {
        kind: kind === 'update' ? 'update' : 'question', body: text,
        topic: topic ?? undefined,
        photos: urls.length ? urls : undefined,
        poll: kind === 'poll' ? pollOpts : undefined,
        tagged_ids: mention.ids(),
      })
      homeChanged()
      router.back()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }} edges={['top', 'bottom']}>
      <TopBar title="New Post" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
          <Text style={st.label}>Topic</Text>
          <View style={st.wrap}>
            {TOPICS.map(t => <Chip key={t.slug} label={t.label} on={topic === t.slug} onPress={() => setTopic(cur => (cur === t.slug ? null : t.slug))} />)}
          </View>
          {topic === 'case' && (
            <Pressable onPress={() => { tap(); router.replace('/post') }} style={st.caseHint}>
              <Text style={st.caseHintText}>Sharing before and after photos of a treated case? Use Post a case instead.</Text>
              <Ionicons name="chevron-forward" size={18} color={C.tealDark} />
            </Pressable>
          )}
          <Text style={st.label}>Type</Text>
          <View style={st.wrap}>
            <Chip label="Question" on={kind === 'question'} onPress={() => setKind('question')} />
            <Chip label="Update" on={kind === 'update'} onPress={() => setKind('update')} />
            <Chip label="Poll" on={kind === 'poll'} onPress={() => setKind('poll')} />
          </View>
          <TextInput
            value={body} onChangeText={setBody} multiline maxLength={2000} autoFocus={!params.photo}
            placeholder={kind === 'poll' ? 'Your poll question, e.g. How do you remind patients before a visit?' : PLACEHOLDER[topic ?? 'other']}
            placeholderTextColor={C.faint} style={st.input}
          />
          {mention.list}
          {kind === 'poll' && (
            <View style={{ gap: 8 }}>
              {options.map((o, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <TextInput value={o} onChangeText={v => setOptions(list => list.map((x, j) => (j === i ? v : x)))} maxLength={60}
                    placeholder={`Choice ${i + 1}`} placeholderTextColor={C.faint} style={st.opt} />
                  {options.length > 2 && (
                    <Pressable hitSlop={8} onPress={() => setOptions(list => list.filter((_, j) => j !== i))} accessibilityLabel={`Remove choice ${i + 1}`}>
                      <Ionicons name="close-circle" size={22} color={C.faint} />
                    </Pressable>
                  )}
                </View>
              ))}
              {options.length < 4 && (
                <Pressable onPress={() => { tap(); setOptions(list => [...list, '']) }} hitSlop={6}>
                  <Text style={st.add}>+ Add a Choice</Text>
                </Pressable>
              )}
            </View>
          )}
          <View style={st.photos}>
            {photos.map((p, i) => (
              <View key={p.uri}>
                <Image source={p.uri} style={st.thumb} contentFit="cover" />
                <Pressable style={st.remove} hitSlop={6} onPress={() => setPhotos(list => list.filter((_, j) => j !== i))} accessibilityLabel="Remove photo">
                  <Ionicons name="close" size={14} color="#fff" />
                </Pressable>
              </View>
            ))}
            {photos.length < MAX_PHOTOS && (
              <Pressable style={st.addPhoto} onPress={() => { tap(); addPhoto() }} accessibilityRole="button" accessibilityLabel="Add a photo">
                <Ionicons name="image-outline" size={22} color={C.tealDark} />
                <Text style={st.addPhotoText}>Photo</Text>
              </Pressable>
            )}
          </View>
          <Text style={st.hint}>Only dentists see posts. Type @ to tag a colleague. No patient names, faces or phone numbers.</Text>
          {error && <Text style={st.err}>{error}</Text>}
          <Button label="Post" busy={busy} onPress={post} disabled={!ready} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  label: { fontSize: 13.5, fontWeight: '700', color: C.body, marginBottom: -6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  caseHint: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#EAF6FF', borderRadius: 12, padding: 12 },
  caseHintText: { flex: 1, fontSize: 13.5, color: C.tealDark, fontWeight: '600' },
  input: { minHeight: 140, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, padding: 14, fontSize: 16.5, color: C.ink, textAlignVertical: 'top' },
  opt: { flex: 1, height: 46, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: 23, paddingHorizontal: 16, fontSize: 15.5, color: C.ink },
  add: { fontSize: 14.5, fontWeight: '700', color: C.tealDark, paddingVertical: 4 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumb: { width: 76, height: 76, borderRadius: 10, backgroundColor: C.line },
  remove: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(15,23,42,0.7)', alignItems: 'center', justifyContent: 'center' },
  addPhoto: { width: 76, height: 76, borderRadius: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#94A3B8', alignItems: 'center', justifyContent: 'center', gap: 2 },
  addPhotoText: { fontSize: 12, fontWeight: '600', color: C.tealDark },
  hint: { fontSize: 12.5, color: C.mute, lineHeight: 17 },
  err: { color: C.red, fontSize: 14 },
})
