// New photos for a case our team sent back (for example a face that must be
// covered or cropped). Replace or remove each photo, confirm consent, and the
// case goes back for review. Uses the website's POST /api/cases/[id]/photos;
// new photos upload through /api/cases/upload-photo first.
import { useCallback, useState } from 'react'
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Image } from 'expo-image'
import { Button, Card, Skeleton, tap } from '../../components/ui'
import { TopBar } from '../../components/TopBar'
import { showActions } from '../../components/ActionSheet'
import { api, send } from '../../lib/api'
import { pickPhoto } from '../../lib/photo'
import { PHOTO_KINDS } from '../../lib/specialties'
import { C, R } from '../../lib/theme'
import type { CasePhoto, CaseResponse } from '../../lib/types'

const KIND = Object.fromEntries(PHOTO_KINDS.map(k => [k.kind, k.label])) as Record<string, string>
type Change = { uri: string } | 'remove'

async function upload(uri: string, kind: string): Promise<string> {
  const form = new FormData()
  form.append('file', { uri, name: 'photo.jpg', type: 'image/jpeg' } as unknown as Blob)
  form.append('kind', kind)
  return (await api<{ url: string }>('/api/cases/upload-photo', { method: 'POST', body: form })).url
}

export default function ReplaceCasePhotos() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [photos, setPhotos] = useState<CasePhoto[] | null>(null)
  const [reason, setReason] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [changes, setChanges] = useState<Record<string, Change>>({})
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const r = await api<CaseResponse>(`/api/app/cases/${id}`)
      if ('hidden' in r) return setError('This case is hidden.')
      if (!r.sentBack || !r.isAuthor) return setError('This case is not waiting for new photos.')
      setPhotos(r.photos); setReason(r.rejectedReason ?? null); setError(null)
    } catch (e) { setError((e as Error).message) }
  }, [id])
  useFocusEffect(useCallback(() => { load() }, [load]))

  function choose(p: CasePhoto) {
    tap()
    const pick = (from: 'camera' | 'library') => async () => {
      try { const uri = await pickPhoto(from); if (uri) setChanges(c => ({ ...c, [p.id]: { uri } })) }
      catch (e) { Alert.alert('Could not open photos', (e as Error).message) }
    }
    showActions({
      title: KIND[p.kind] || 'Photo',
      options: [
        { text: 'Take a New Photo', onPress: pick('camera') },
        { text: 'Pick From Gallery', onPress: pick('library') },
        ...(changes[p.id] ? [{ text: 'Keep the Old Photo', onPress: () => setChanges(c => { const n = { ...c }; delete n[p.id]; return n }) }] : []),
        { text: 'Remove this photo', destructive: true, onPress: () => setChanges(c => ({ ...c, [p.id]: 'remove' })) },
      ],
    })
  }

  async function submit() {
    if (!photos) return
    const entries = Object.entries(changes)
    if (!entries.length) return Alert.alert('Change at least one photo', 'Tap a photo to replace or remove it.')
    if (photos.every(p => changes[p.id] === 'remove')) return Alert.alert('Keep at least one photo on the case')
    if (!consent) return Alert.alert('Confirm consent', 'Tick that the patient agreed and can’t be identified.')
    setBusy(true)
    try {
      const replace: Array<{ photo_id: string; url: string }> = []
      const remove: string[] = []
      for (const [pid, ch] of entries) {
        if (ch === 'remove') { remove.push(pid); continue }
        const kind = photos.find(p => p.id === pid)?.kind || 'before'
        replace.push({ photo_id: pid, url: await upload(ch.uri, kind) })
      }
      await send(`/api/cases/${id}/photos`, { replace, remove, add: [], consent: true }, 'POST', 120000)
      tap()
      Alert.alert('Sent for review', 'Our team checks the new photos, usually the same day.')
      router.back()
    } catch (e) { Alert.alert('Could not send', (e as Error).message) }
    finally { setBusy(false) }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar title="New Photos" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 28 }}>
        {error ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
          : !photos ? <Skeleton style={{ height: 300, borderRadius: R.card }} />
          : (
            <>
              <Card style={{ gap: 6, backgroundColor: C.amberSoft }}>
                <Text style={{ fontWeight: '800', color: C.amberInk }}>Our team asked for new photos</Text>
                <Text style={{ color: C.amberInk, lineHeight: 19 }}>{reason || 'Cover or crop the face, and hide names or phone numbers, then send the case back.'}</Text>
              </Card>
              <Text style={st.hint}>Tap a photo to replace or remove it.</Text>
              <View style={st.grid}>
                {photos.map(p => {
                  const ch = changes[p.id]
                  return (
                    <Pressable key={p.id} onPress={() => choose(p)} style={st.cell}>
                      <Image source={{ uri: ch && ch !== 'remove' ? ch.uri : p.url }} style={[st.img, ch === 'remove' && { opacity: 0.25 }]} contentFit="cover" />
                      <Text style={st.tag}>{ch === 'remove' ? 'Removed' : ch ? 'New Photo' : KIND[p.kind] || 'Photo'}</Text>
                    </Pressable>
                  )
                })}
              </View>
              <View style={st.consent}>
                <Switch value={consent} onValueChange={setConsent} trackColor={{ true: C.teal, false: '#CBD5E1' }} thumbColor="#fff" />
                <Text style={{ flex: 1, color: C.body, lineHeight: 19 }}>The patient agreed to share these photos, and they can’t be identified from them.</Text>
              </View>
              <Button label="Send for Review" busy={busy} onPress={submit} />
            </>
          )}
      </ScrollView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  hint: { fontSize: 13, color: C.mute, paddingHorizontal: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '48.5%', aspectRatio: 1, borderRadius: 12, overflow: 'hidden', backgroundColor: '#fff' },
  img: { width: '100%', height: '100%' },
  tag: { position: 'absolute', left: 6, bottom: 6, backgroundColor: 'rgba(15,23,42,0.75)', color: '#fff', fontSize: 11.5, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  consent: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: R.card, padding: 12 },
})
