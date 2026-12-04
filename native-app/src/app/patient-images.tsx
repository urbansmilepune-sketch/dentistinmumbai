// A patient's X-rays and photos (Phase 2 front desk, Dec 2026), the same
// vault as the dashboard's X-Rays & Photos tab. Take a photo of an X-ray or
// the patient's teeth, or pick one from the phone, tag it, and it is saved
// to the patient's file.
import { useCallback, useState } from 'react'
import { Alert, FlatList, Linking, Modal, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { shortDate } from '../lib/clinic'
import { pickPhoto, uploadPatientImage } from '../lib/photo'
import { C, R } from '../lib/theme'

interface Img { id: string; url: string; type: string; teeth: string | null; notes: string | null; date: string }
interface T { id: string; label: string; kind: string }

export default function PatientImages() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>()
  const [data, setData] = useState<{ types: T[]; images: Img[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [only, setOnly] = useState<string | null>(null)
  const [draft, setDraft] = useState<{ uri: string; type: string; teeth: string; notes: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [big, setBig] = useState<Img | null>(null)

  const load = useCallback(async () => {
    try { setData(await api(`/api/app/patients/${id}/images`)); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [id])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const label = (t: string) => data?.types.find(x => x.id === t)?.label || t

  async function add(from: 'camera' | 'library') {
    try {
      const uri = await pickPhoto(from, false, 2000)
      if (uri) setDraft({ uri, type: only || 'opg', teeth: '', notes: '' })
    } catch (e) { Alert.alert('Photo', (e as Error).message) }
  }

  async function save() {
    if (!draft) return
    setBusy(true)
    try {
      const up = await uploadPatientImage(draft.uri)
      await send(`/api/app/patients/${id}/images`, { url: up.url, publicId: up.publicId, type: draft.type, teeth: draft.teeth, notes: draft.notes })
      tap(); setDraft(null); await load()
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }

  function remove(img: Img) {
    Alert.alert(`Delete this ${label(img.type)}?`, 'This can’t be undone.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await send(`/api/app/patients/${id}/images?imageId=${img.id}`, undefined, 'DELETE'); setBig(null); await load() }
        catch (e) { Alert.alert('Could not delete', (e as Error).message) }
      } },
    ])
  }

  const list = (data?.images ?? []).filter(i => !only || i.type === only)
  const used = new Set((data?.images ?? []).map(i => i.type))

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title={name ? `${name}: X-Rays & Photos` : 'X-Rays & Photos'} />
      <FlatList
        data={list}
        keyExtractor={i => i.id}
        numColumns={2}
        columnWrapperStyle={{ gap: 8 }}
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 4 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button label="Take Photo" style={{ flex: 1 }} icon={<Ionicons name="camera-outline" size={18} color="#fff" />} onPress={() => add('camera')} />
              <Button label="From Gallery" kind="ghost" style={{ flex: 1 }} icon={<Ionicons name="images-outline" size={18} color={C.ink} />} onPress={() => add('library')} />
            </View>
            {data && used.size > 1 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip label="All" on={!only} onPress={() => setOnly(null)} />
                {data.types.filter(t => used.has(t.id)).map(t => <Chip key={t.id} label={t.label} on={only === t.id} onPress={() => setOnly(only === t.id ? null : t.id)} />)}
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          error ? (
            <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
          ) : !data ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>{[0, 1].map(i => <Skeleton key={i} style={{ flex: 1, height: 160, borderRadius: R.card }} />)}</View>
          ) : (
            <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 26 }}>
              <Ionicons name="scan-outline" size={34} color={C.tealDark} />
              <Text style={{ color: C.body, fontSize: 15, textAlign: 'center' }}>No X-rays or photos yet. Take a photo of the X-ray or the patient’s teeth.</Text>
            </Card>
          )
        }
        renderItem={({ item: i }) => (
          <Pressable onPress={() => { tap(); setBig(i) }} style={st.tile}>
            <Image source={{ uri: i.url }} style={st.img} contentFit="cover" />
            <Text style={st.tileTitle} numberOfLines={1}>{label(i.type)}{i.teeth ? ` · ${i.teeth}` : ''}</Text>
            <Text style={st.tileSub}>{shortDate(i.date)}</Text>
          </Pressable>
        )}
      />

      <Modal visible={!!draft} animationType="slide" onRequestClose={() => !busy && setDraft(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
          <TopBar title="Save Picture" onBack={() => !busy && setDraft(null)} />
          {draft ? (
            <View style={{ padding: 16, gap: 12, flex: 1 }}>
              <Image source={{ uri: draft.uri }} style={{ width: '100%', height: 220, borderRadius: R.card, backgroundColor: C.bg }} contentFit="contain" />
              <Text style={st.label}>What Is It?</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {(data?.types ?? []).map(t => <Chip key={t.id} label={t.label} on={draft.type === t.id} onPress={() => setDraft({ ...draft, type: t.id })} />)}
              </View>
              <TextInput value={draft.teeth} onChangeText={v => setDraft({ ...draft, teeth: v })} placeholder="Tooth numbers (optional), e.g. 36, 37" placeholderTextColor={C.faint} style={st.input} maxLength={60} />
              <TextInput value={draft.notes} onChangeText={v => setDraft({ ...draft, notes: v })} placeholder="Note (optional)" placeholderTextColor={C.faint} style={st.input} maxLength={500} />
              <View style={{ flex: 1 }} />
              <Button label="Save to Patient File" busy={busy} onPress={save} />
            </View>
          ) : null}
        </SafeAreaView>
      </Modal>

      <Modal visible={!!big} transparent animationType="fade" onRequestClose={() => setBig(null)}>
        <View style={st.viewer}>
          {big ? (
            <>
              <Image source={{ uri: big.url }} style={{ flex: 1, width: '100%' }} contentFit="contain" />
              <Text style={st.viewerText}>{label(big.type)}{big.teeth ? ` · Tooth ${big.teeth}` : ''} · {shortDate(big.date)}{big.notes ? `\n${big.notes}` : ''}</Text>
              <View style={{ flexDirection: 'row', gap: 8, padding: 12 }}>
                <Button label="Close" kind="onDark" style={{ flex: 1 }} onPress={() => setBig(null)} />
                <Button label="Open" kind="onDark" style={{ flex: 1 }} onPress={() => Linking.openURL(big.url)} />
                <Button label="Delete" kind="onDark" style={{ flex: 1 }} onPress={() => remove(big)} />
              </View>
            </>
          ) : null}
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  tile: { flex: 1, backgroundColor: '#fff', borderRadius: R.card, padding: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, maxWidth: '50%' },
  img: { width: '100%', aspectRatio: 1, borderRadius: 12, backgroundColor: C.bg },
  tileTitle: { fontSize: 14, fontWeight: '700', color: C.ink, marginTop: 6, paddingHorizontal: 2 },
  tileSub: { fontSize: 12.5, color: C.mute, paddingHorizontal: 2, marginBottom: 2 },
  label: { fontSize: 13, fontWeight: '800', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.4 },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink },
  viewer: { flex: 1, backgroundColor: '#000', paddingTop: 40 },
  viewerText: { color: '#fff', fontSize: 14, paddingHorizontal: 16, paddingTop: 8, lineHeight: 20 },
})
