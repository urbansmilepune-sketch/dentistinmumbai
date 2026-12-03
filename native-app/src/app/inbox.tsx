// Messages: private chats with other dentists (3 Dec 2026, approved mockup
// dentist-messages/mockup.html). Chats and Requests tabs; a request is the
// first message from a dentist you haven't talked to. Uses /api/messages.
import { useCallback, useState } from 'react'
import { FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar, BarIcon } from '../components/TopBar'
import { api } from '../lib/api'
import { webUrl } from '../lib/config'
import { C } from '../lib/theme'
import { chatTime as when } from '../lib/format'
import type { DmChat } from '../lib/types'

export default function Inbox() {
  const [data, setData] = useState<{ chats: DmChat[]; requests: DmChat[]; enabled: boolean } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [tab, setTab] = useState<'chats' | 'requests'>('chats')

  const load = useCallback(async () => {
    try {
      setData(await api<{ chats: DmChat[]; requests: DmChat[]; enabled: boolean }>('/api/messages'))
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setRefreshing(false)
    }
  }, [])
  // Reload every time the screen comes back into view (after reading a chat).
  useFocusEffect(useCallback(() => { load() }, [load]))

  const list = data ? (tab === 'chats' ? data.chats : data.requests) : []

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Messages" right={<BarIcon name="search" label="Find a dentist" onPress={() => Linking.openURL(webUrl('/experts'))} />} />
      <View style={st.tabs}>
        <Chip label="Chats" on={tab === 'chats'} onPress={() => setTab('chats')} />
        <Chip label={`Requests${data?.requests.length ? ` · ${data.requests.length}` : ''}`} on={tab === 'requests'} onPress={() => setTab('requests')} />
      </View>
      <FlatList
        data={list}
        keyExtractor={c => c.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} tintColor={C.tealDark} />}
        ListHeaderComponent={error ? (
          <Card style={{ gap: 10, margin: 12 }}>
            <Text style={{ color: C.body, fontSize: 14.5 }}>{error}</Text>
            <Button label="Try again" kind="ghost" onPress={load} />
          </Card>
        ) : data && !data.enabled ? (
          <Card style={{ margin: 12 }}><Text style={{ color: C.body, fontSize: 14.5 }}>Messages open soon.</Text></Card>
        ) : null}
        ListEmptyComponent={!data && !error ? (
          <View style={{ padding: 12, gap: 10 }}>{[0, 1, 2, 3].map(i => <Skeleton key={i} style={{ height: 58, borderRadius: 12 }} />)}</View>
        ) : data?.enabled ? (
          <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 26, margin: 12 }}>
            <Ionicons name="chatbubbles-outline" size={34} color={C.faint} />
            <Text style={{ fontSize: 14.5, color: C.body, textAlign: 'center' }}>
              {tab === 'chats' ? 'No chats yet. Tap Message on a dentist’s case or profile to start one.' : 'No requests. When a dentist you haven’t talked to messages you, it waits here.'}
            </Text>
          </Card>
        ) : null}
        renderItem={({ item: c }) => (
          <Pressable onPress={() => { tap(); router.push({ pathname: '/chat/[id]', params: { id: c.id } }) }} style={st.row} android_ripple={{ color: 'rgba(0,0,0,0.05)' }}>
            <Avatar name={c.other.name} photo={c.other.photo} size={46} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                <Text style={st.name} numberOfLines={1}>{c.other.name}</Text>
                {c.muted ? <Ionicons name="notifications-off-outline" size={13} color={C.mute} /> : null}
                <Text style={st.time}>{when(c.lastAt)}</Text>
              </View>
              <Text style={[st.preview, (c.unread || c.requestSide === 'incoming') && st.previewUnread]} numberOfLines={1}>
                {c.requestSide === 'outgoing' ? 'Request sent · ' : ''}{c.preview}
              </Text>
            </View>
            {c.unread || c.requestSide === 'incoming' ? <View style={st.dot} /> : null}
          </Pressable>
        )}
        ListFooterComponent={data?.enabled ? <Text style={st.foot}>Only dentists on DentistIn can message you.</Text> : null}
        contentContainerStyle={{ paddingBottom: 28 }}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  name: { flexShrink: 1, fontSize: 15.5, fontWeight: '700', color: C.ink },
  time: { marginLeft: 'auto', fontSize: 12, color: C.faint },
  preview: { fontSize: 13.5, color: C.mute, marginTop: 2 },
  previewUnread: { color: C.ink, fontWeight: '600' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.teal },
  foot: { textAlign: 'center', fontSize: 12.5, color: C.faint, padding: 16 },
})
