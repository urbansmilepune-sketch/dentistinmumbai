// Clinic photos: profile photo, cover photo and the gallery by section
// (clinic inside and outside, team, equipment, certificates, before/after).
// These show on the public profile.
import { useCallback, useState } from 'react'
import { Alert, ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { showActions } from '../components/ActionSheet'
import { api, send } from '../lib/api'
import { pickPhoto, uploadClinicPhoto } from '../lib/photo'
import { C, R } from '../lib/theme'

interface Photo { id: string; url: string; caption: string | null; category: string }
interface Data { photo: string | null; cover: string | null; limit: number; gallery: Photo[] }
const SECTIONS: Array<[string, string]> = [['interior', 'Clinic inside'], ['exterior', 'Clinic outside'], ['team', 'Team'], ['equipment', 'Equipment'], ['certifications', 'Certificates & awards'], ['before_after', 'Before & after']]

export default function Photos() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try { setData(await api('/api/app/photos')); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  function add(type: 'profile' | 'cover' | 'gallery', category?: string) {
    if (type === 'gallery' && data && data.gallery.length >= data.limit) return Alert.alert(`You can show up to ${data.limit} photos`, 'Delete one to add another.')
    tap()
    const go = async (from: 'camera' | 'library') => {
      try {
        const uri = await pickPhoto(from, type === 'profile')
        if (!uri) return
        const key = category ? `gallery:${category}` : type
        setBusy(key)
        await uploadClinicPhoto(uri, type, category)
        await load()
      } catch (e) { Alert.alert('Could not add the photo', (e as Error).message) }
      finally { setBusy(null) }
    }
    showActions({ title: type === 'profile' ? 'Your photo' : type === 'cover' ? 'Cover photo' : SECTIONS.find(s => s[0] === category)?.[1], options: [{ text: 'Take a photo', onPress: () => go('camera') }, { text: 'Choose from gallery', onPress: () => go('library') }] })
  }

  function remove(p: Photo) {
    tap()
    showActions({ title: 'This photo', options: [{ text: 'Delete photo', destructive: true, onPress: async () => {
      try { await send(`/api/app/photos/${p.id}`, undefined, 'DELETE'); load() } catch (e) { Alert.alert('Could not delete', (e as Error).message) }
    } }] })
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Photos" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}>
        {error && !data ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try again" kind="ghost" onPress={load} /></Card>
          : !data ? [0, 1, 2].map(i => <Skeleton key={i} style={{ height: 140, borderRadius: R.card }} />) : (
          <>
            <Card style={{ gap: 10 }}>
              <Text style={st.h}>Profile and cover</Text>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <Pressable onPress={() => add('profile')} style={st.avatar} accessibilityLabel="Change your photo">
                  {busy === 'profile' ? <ActivityIndicator color={C.tealDark} /> : data.photo ? <Image source={{ uri: data.photo }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : <Ionicons name="person" size={34} color={C.faint} />}
                </Pressable>
                <Pressable onPress={() => add('cover')} style={st.cover} accessibilityLabel="Change cover photo">
                  {busy === 'cover' ? <ActivityIndicator color={C.tealDark} /> : data.cover ? <Image source={{ uri: data.cover }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : <Text style={st.sub}>Add a cover photo</Text>}
                </Pressable>
              </View>
              <Text style={st.sub}>Tap a photo to change it.</Text>
            </Card>
            <Text style={st.count}>{data.gallery.length} of {data.limit} clinic photos</Text>
            {SECTIONS.map(([key, label]) => {
              const list = data.gallery.filter(p => p.category === key)
              return (
                <Card key={key} style={{ gap: 10 }}>
                  <Text style={st.h}>{label}</Text>
                  <View style={st.grid}>
                    {list.map(p => (
                      <Pressable key={p.id} onPress={() => remove(p)} style={st.tile}><Image source={{ uri: p.url }} style={{ width: '100%', height: '100%' }} contentFit="cover" /></Pressable>
                    ))}
                    <Pressable onPress={() => add('gallery', key)} style={[st.tile, st.addTile]} accessibilityLabel={`Add a ${label} photo`}>
                      {busy === `gallery:${key}` ? <ActivityIndicator color={C.tealDark} /> : <Ionicons name="add" size={28} color={C.tealDark} />}
                    </Pressable>
                  </View>
                </Card>
              )
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  h: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  sub: { fontSize: 13, color: C.mute },
  count: { fontSize: 13, fontWeight: '700', color: C.mute, paddingHorizontal: 4 },
  avatar: { width: 84, height: 84, borderRadius: 42, backgroundColor: C.bg, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  cover: { flex: 1, height: 84, borderRadius: 12, backgroundColor: C.bg, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '31.5%', aspectRatio: 1, borderRadius: 10, overflow: 'hidden', backgroundColor: C.bg },
  addTile: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: C.tealSoft, borderStyle: 'dashed' },
})
