// Case drafts saved on this phone.
import { useCallback, useState } from 'react'
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { timeAgo } from '../components/FeedCard'
import { listDrafts, type Draft } from '../lib/drafts'
import { C, R } from '../lib/theme'

export default function Drafts() {
  const [list, setList] = useState<Draft[] | null>(null)
  useFocusEffect(useCallback(() => { listDrafts().then(setList) }, []))

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Drafts" />
      <FlatList
        data={list ?? []}
        keyExtractor={d => d.id}
        contentContainerStyle={{ padding: 12, gap: 10 }}
        ListEmptyComponent={list ? (
          <Card style={{ alignItems: 'center', gap: 12, paddingVertical: 28 }}>
            <Ionicons name="document-text-outline" size={34} color={C.faint} />
            <Text style={{ fontSize: 15, color: C.body, textAlign: 'center' }}>No drafts. A case you start is saved here until you post it, even without internet.</Text>
            <Button label="Post a case" onPress={() => router.replace('/post')} />
          </Card>
        ) : null}
        renderItem={({ item }) => {
          const up = item.photos.filter(p => p.url).length
          return (
            <Pressable style={st.row} onPress={() => { tap(); router.push({ pathname: '/post', params: { draftId: item.id, ask: item.question && !item.description ? '1' : undefined } }) }}>
              {item.photos[0] ? <Image source={item.photos[0].uri} style={st.thumb} contentFit="cover" /> : <View style={[st.thumb, st.noPhoto]}><Ionicons name="image-outline" size={22} color={C.faint} /></View>}
              <View style={{ flex: 1 }}>
                <Text style={st.title} numberOfLines={1}>{item.title.trim() || item.question.trim() || 'Untitled case'}</Text>
                <Text style={st.meta}>
                  {item.photos.length} {item.photos.length === 1 ? 'photo' : 'photos'}{up && up < item.photos.length ? ` (${up} uploaded)` : ''} · {timeAgo(new Date(item.updatedAt).toISOString())}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={C.faint} />
            </Pressable>
          )
        }}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: R.card, padding: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  thumb: { width: 60, height: 60, borderRadius: 12, backgroundColor: C.bg },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  meta: { fontSize: 13, color: C.mute, marginTop: 2 },
})
