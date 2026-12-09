// Post a case: photos from the camera or gallery (up to 12), title,
// specialty, the question for colleagues, notes and patient consent.
// Everything is saved on the phone as you type, so nothing is lost without
// signal. "Ask colleagues" opens the same screen with the question first.
import { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams, useNavigation } from 'expo-router'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { Ionicons } from '@expo/vector-icons'
import { Button, Chip, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { showActions } from '../components/ActionSheet'
import { TagPicker } from '../components/Tagging'
import { ApiError } from '../lib/api'
import { deleteDraft, getDraft, isEmpty, keepPhoto, newDraft, publishDraft, removePhotoFile, saveDraft, type Draft, type PhotoKind } from '../lib/drafts'
import { homeChanged, homeSnapshot } from '../lib/useHome'
import { PHOTO_KINDS, SPECIALTIES } from '../lib/specialties'
import { C, R } from '../lib/theme'
import { parseCaseVideo, VIDEO_LINK_HELP } from '../lib/caseVideo'

const MAX_PHOTOS = 12
const KIND_LABEL = Object.fromEntries(PHOTO_KINDS.map(k => [k.kind, k.label])) as Record<PhotoKind, string>

export default function PostCase() {
  const { draftId, ask } = useLocalSearchParams<{ draftId?: string; ask?: string }>()
  const askMode = ask === '1'
  const navigation = useNavigation()
  const [d, setD] = useState<Draft | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const published = useRef(false)

  useEffect(() => {
    (async () => setD((draftId ? await getDraft(String(draftId)) : null) ?? newDraft()))()
  }, [draftId])

  // Save on the phone a moment after each change.
  useEffect(() => {
    if (!d || published.current) return
    const t = setTimeout(() => { saveDraft(d).catch(() => {}) }, 400)
    return () => clearTimeout(t)
  }, [d])

  // Leaving: say it's kept as a draft (unless it's empty or was posted).
  useEffect(() => navigation.addListener('beforeRemove', () => {
    if (d && !published.current && !isEmpty(d)) saveDraft(d).catch(() => {})
  }), [navigation, d])

  const set = (p: Partial<Draft>) => setD(cur => (cur ? { ...cur, ...p } : cur))

  async function addPhotos(from: 'camera' | 'gallery') {
    if (!d) return
    const room = MAX_PHOTOS - d.photos.length
    if (room <= 0) return Alert.alert('12 photos at most', 'Remove a photo to add another.')
    const perm = from === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!perm.granted) {
      return Alert.alert(from === 'camera' ? 'Camera is off for dentistIN' : 'Photos are off for dentistIN', 'Allow it in your phone settings to add photos.')
    }
    const res = from === 'camera'
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: room, quality: 0.9, orderedSelection: true })
    if (res.canceled || !res.assets?.length) return
    setAdding(true)
    try {
      // New photos take the kind of the last photo ("Before" to start).
      const kind: PhotoKind = d.photos.length ? d.photos[d.photos.length - 1].kind : 'before'
      const added: Draft['photos'] = []
      for (const a of res.assets.slice(0, room)) added.push({ uri: await keepPhoto(a.uri, a.width, a.height), kind })
      setD(cur => (cur ? { ...cur, photos: [...cur.photos, ...added] } : cur))
    } catch {
      Alert.alert('Could not add the photo', 'Please try again.')
    } finally {
      setAdding(false)
    }
  }

  function photoMenu(i: number) {
    if (!d) return
    tap()
    showActions({
      title: 'This photo is',
      options: [
        ...PHOTO_KINDS.map(k => ({ text: k.label, onPress: () => set({ photos: d.photos.map((p, j) => (j === i ? { ...p, kind: k.kind, url: p.kind === k.kind ? p.url : undefined } : p)) }) })),
        { text: 'Remove Photo', destructive: true, onPress: () => { removePhotoFile(d.photos[i].uri); set({ photos: d.photos.filter((_, j) => j !== i) }) } },
      ],
    })
  }

  // Dental students name the faculty member who guided the case.
  const student = !!homeSnapshot()?.me?.student
  function problem(x: Draft): string | null {
    if (x.photos.length === 0) return 'Add at least one photo.'
    if (!x.title.trim()) return 'Add a short title.'
    if (!x.specialty) return 'Pick a specialty.'
    if (askMode && !x.question.trim()) return 'Write the question you want colleagues to answer.'
    if (student && (x.guidedBy || '').trim().length < 3) return 'Add the name of the faculty member who guided this treatment.'
    if (student && !(x.guideDept || '').trim()) return 'Add the department.'
    if (!x.consent) return 'Please confirm the patient agreed and no face, name or phone number is visible.'
    if ((x.videoUrl || '').trim() && !parseCaseVideo(x.videoUrl)) return VIDEO_LINK_HELP
    if ((x.videoUrl || '').trim() && !x.videoConsent) return 'Tick the video privacy box, or remove the video link.'
    return null
  }

  async function publish() {
    if (!d) return
    const p = problem(d)
    if (p) { setError(p); return }
    setError(null)
    setBusy('Getting ready')
    try {
      await saveDraft(d)
      const r = await publishDraft(d, setBusy)
      published.current = true
      homeChanged()
      router.replace({ pathname: '/case/[id]', params: { id: r.caseId } })
      if (r.status === 'pending') {
        setTimeout(() => Alert.alert('Posted', 'Dentists can see and reply now. It goes on your public profile once our team checks it, usually the same day.'), 400)
      }
    } catch (e) {
      const offline = e instanceof ApiError && e.status === 0
      setError(offline ? 'No internet. Your case is saved on this phone. Open Drafts and post it when you are back online.' : (e as Error).message)
      setD(await getDraft(d.id) ?? d)
    } finally {
      setBusy(null)
    }
  }

  function discard() {
    if (!d) return
    Alert.alert('Delete this draft?', 'The photos and text on this phone will be removed.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { published.current = true; await deleteDraft(d.id); router.back() } },
    ])
  }

  if (!d) return <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}><TopBar title="Post a Case" /></SafeAreaView>

  const question = (
    <View style={st.field}>
      <Text style={st.label}>{askMode ? 'What do you want to ask?' : 'Question for Other Dentists (Optional)'}</Text>
      <TextInput value={d.question} onChangeText={t => set({ question: t })} maxLength={300} multiline
        placeholder="e.g. Would you extract 46 or try re-RCT?" placeholderTextColor={C.faint} style={[st.input, { minHeight: 70 }]} />
    </View>
  )

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }} edges={['top', 'bottom']}>
      <TopBar
        title={askMode ? 'Ask Colleagues' : 'Post a Case'}
        right={!isEmpty(d) ? <Pressable onPress={discard} hitSlop={8} style={{ paddingHorizontal: 12 }}><Text style={{ color: C.red, fontWeight: '700' }}>Delete</Text></Pressable> : null}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {askMode && <Text style={st.lead}>Add a photo or X-ray and your question. Dentists on dentistIN reply in the case, and you can send it to up to 3 colleagues on WhatsApp after posting.</Text>}
          {askMode && question}

          <View style={st.field}>
            <Text style={st.label}>Photos and X-Rays</Text>
            <View style={st.grid}>
              {d.photos.map((p, i) => (
                <Pressable key={p.uri} onPress={() => photoMenu(i)} style={st.cell}>
                  <Image source={p.uri} style={st.photo} contentFit="cover" />
                  <Text style={st.kind}>{KIND_LABEL[p.kind]}</Text>
                  {p.url ? <View style={st.up}><Ionicons name="cloud-done" size={14} color="#fff" /></View> : null}
                </Pressable>
              ))}
              {d.photos.length < MAX_PHOTOS && (
                <>
                  <Pressable style={[st.cell, st.add]} onPress={() => { tap(); addPhotos('camera') }} disabled={adding}>
                    {adding ? <ActivityIndicator color={C.tealDark} /> : <Ionicons name="camera" size={28} color={C.tealDark} />}
                    <Text style={st.addText}>Camera</Text>
                  </Pressable>
                  <Pressable style={[st.cell, st.add]} onPress={() => { tap(); addPhotos('gallery') }} disabled={adding}>
                    <Ionicons name="images" size={26} color={C.tealDark} />
                    <Text style={st.addText}>Gallery</Text>
                  </Pressable>
                </>
              )}
            </View>
            <Text style={st.hint}>Tap a photo to mark it Before, After or X-ray. Crop out faces, names and phone numbers.</Text>
          </View>

          <View style={st.field}>
            <Text style={st.label}>Title</Text>
            <TextInput value={d.title} onChangeText={t => set({ title: t })} maxLength={160}
              placeholder="e.g. Immediate implant in the upper front" placeholderTextColor={C.faint} style={st.input} />
          </View>

          <View style={st.field}>
            <Text style={st.label}>Specialty</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {SPECIALTIES.map(s => <Chip key={s.slug} label={s.label} on={d.specialty === s.slug} onPress={() => set({ specialty: s.slug })} />)}
            </View>
          </View>

          {!askMode && question}

          {student && (
            <View style={st.field}>
              <Text style={st.label}>Guided By</Text>
              <TextInput value={d.guidedBy || ''} onChangeText={t => set({ guidedBy: t })} maxLength={120}
                placeholder="e.g. Dr. Amit Deshmukh" placeholderTextColor={C.faint} style={st.input} />
              <Text style={st.label}>Department</Text>
              <TextInput value={d.guideDept || ''} onChangeText={t => set({ guideDept: t })} maxLength={120}
                placeholder="e.g. Conservative Dentistry and Endodontics" placeholderTextColor={C.faint} style={st.input} />
              <Text style={st.hint}>Students name the faculty member who supervised the treatment. It shows on the case as &ldquo;Guided by&rdquo;.</Text>
            </View>
          )}

          <View style={st.field}>
            <Text style={st.label}>What You Did (Optional)</Text>
            <TextInput value={d.description} onChangeText={t => set({ description: t })} maxLength={5000} multiline
              placeholder="Diagnosis, treatment, materials, outcome" placeholderTextColor={C.faint} style={[st.input, { minHeight: 110 }]} />
          </View>

          {!askMode && <VideoLink d={d} set={set} />}

          <View style={st.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={st.switchTitle}>Allow Replies</Text>
              <Text style={st.hint}>Verified dentists can comment on this case</Text>
            </View>
            <Switch value={d.discussion} onValueChange={v => set({ discussion: v })} trackColor={{ true: C.teal, false: C.line }} thumbColor="#fff" />
          </View>

          <TagPicker people={d.tagged || []} onPeople={tagged => set({ tagged })} />

          <Pressable style={st.consent} onPress={() => { tap(); set({ consent: !d.consent }) }}>
            <Ionicons name={d.consent ? 'checkbox' : 'square-outline'} size={24} color={d.consent ? C.tealDark : C.mute} />
            <Text style={st.consentText}>The patient agreed to share these images, and no face, name or phone number is visible.</Text>
          </Pressable>

          {error && <Text style={st.err}>{error}</Text>}
          <Button label={busy ?? (askMode ? 'Post and Ask' : 'Post Case')} busy={!!busy} onPress={publish} />
          {busy && <Text style={[st.hint, { textAlign: 'center' }]}>{busy}…</Text>}
          <Text style={[st.hint, { textAlign: 'center' }]}>Saved on this phone as you type. Find it later under + then Drafts.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

// "Add a Video Link" (9 Dec 2026): paste a YouTube or Instagram Reel link.
// Nothing is uploaded; the case page plays it from YouTube / Instagram.
function VideoLink({ d, set }: { d: Draft; set: (p: Partial<Draft>) => void }) {
  const url = (d.videoUrl || '').trim()
  const v = url ? parseCaseVideo(url) : null
  return (
    <View style={[st.videoBox, url ? { borderColor: C.tealDark } : null]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="videocam-outline" size={20} color={C.tealDark} />
        <Text style={[st.label, { flex: 1 }]}>Add a Video Link</Text>
        <Text style={st.optional}>Optional</Text>
      </View>
      <Text style={st.hint}>Show how you did a step. Paste a YouTube or Instagram Reel link. We don't upload videos, so it stays light on your data.</Text>
      <TextInput value={d.videoUrl || ''} onChangeText={t => set({ videoUrl: t })} maxLength={500}
        autoCapitalize="none" autoCorrect={false} keyboardType="url" accessibilityLabel="Video Link"
        placeholder="youtube.com/... or instagram.com/reel/..." placeholderTextColor={C.faint}
        style={[st.input, url && !v ? { borderColor: '#EF8232' } : null]} />
      {url && !v ? <Text style={st.videoErr}>{VIDEO_LINK_HELP}</Text> : null}
      {v ? (
        <View style={st.videoFound}>
          <View style={st.videoThumb}>
            {v.thumb ? <Image source={v.thumb} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
            <Ionicons name="play-circle" size={30} color="#fff" />
          </View>
          <Text style={{ flex: 1, fontSize: 13.5, fontWeight: '700', color: C.ink }}>{v.provider === 'instagram' ? 'Instagram Reel' : 'YouTube'} · Video Found</Text>
          <Pressable hitSlop={10} accessibilityLabel="Remove video" onPress={() => set({ videoUrl: '', videoConsent: false })} style={{ padding: 8 }}>
            <Ionicons name="close" size={20} color={C.mute} />
          </Pressable>
        </View>
      ) : null}
      {url ? (
        <Pressable style={st.videoConsent} onPress={() => { tap(); set({ videoConsent: !d.videoConsent }) }}>
          <Ionicons name={d.videoConsent ? 'checkbox' : 'square-outline'} size={22} color={d.videoConsent ? C.tealDark : C.mute} />
          <Text style={st.consentText}>No patient face, name or voice that can identify them is in this video, or I have the patient's written consent.</Text>
        </Pressable>
      ) : null}
      <Text style={st.hint}>One video per case. Only public or unlisted YouTube videos and public Instagram Reels play here.</Text>
    </View>
  )
}

const st = StyleSheet.create({
  videoBox: { gap: 8, borderWidth: 1.5, borderColor: C.line, borderRadius: 14, padding: 12 },
  optional: { fontSize: 11, fontWeight: '700', color: C.ink, backgroundColor: C.bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  videoErr: { fontSize: 13, fontWeight: '600', color: '#9A4A0C', lineHeight: 18 },
  videoFound: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.bg, borderRadius: 10, padding: 8 },
  videoThumb: { width: 88, height: 50, borderRadius: 8, backgroundColor: '#0F172A', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  videoConsent: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: '#FFF7ED', borderRadius: 10, padding: 10 },
  lead: { fontSize: 14.5, color: C.body, lineHeight: 20 },
  field: { gap: 8 },
  label: { fontSize: 14, fontWeight: '800', color: C.ink },
  input: { borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: C.ink, textAlignVertical: 'top' },
  hint: { fontSize: 12.5, color: C.mute, lineHeight: 17 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '31.5%', aspectRatio: 1, borderRadius: 14, overflow: 'hidden', backgroundColor: C.bg },
  photo: { width: '100%', height: '100%' },
  kind: { position: 'absolute', left: 6, bottom: 6, backgroundColor: 'rgba(15,23,42,0.78)', color: '#fff', fontSize: 11, fontWeight: '800', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 7, overflow: 'hidden' },
  up: { position: 'absolute', right: 6, top: 6, backgroundColor: C.tealDark, borderRadius: 10, padding: 3 },
  add: { alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 1.5, borderColor: C.tealSoft, borderStyle: 'dashed', backgroundColor: '#EAF6FF' },
  addText: { fontSize: 13, fontWeight: '700', color: C.tealDark },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  switchTitle: { fontSize: 15, fontWeight: '700', color: C.ink },
  consent: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: C.bg, borderRadius: 14, padding: 12 },
  consentText: { flex: 1, fontSize: 14, color: C.body, lineHeight: 20 },
  err: { color: C.red, fontSize: 14, lineHeight: 19 },
})
