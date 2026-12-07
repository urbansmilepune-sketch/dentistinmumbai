// Alerts: follows, likes, replies, helpful marks and opinion requests,
// grouped the same way as the bell on dentistinindia.in. Opening this
// screen clears the red count.
import { useCallback, useEffect, useState } from 'react'
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, Button, Card, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { timeAgo } from '../components/FeedCard'
import { api, send } from '../lib/api'
import { openLink } from '../lib/links'
import { C, R } from '../lib/theme'
import type { AlertItem } from '../lib/types'

const ICON: Record<AlertItem['kind'], { name: keyof typeof Ionicons.glyphMap; color: string }> = {
  follow: { name: 'person-add', color: '#1D4ED8' },
  case_like: { name: 'heart', color: '#DC2626' },
  case_comment: { name: 'chatbubble', color: '#095C99' },
  post_reply: { name: 'chatbubbles', color: '#095C99' },
  helpful: { name: 'thumbs-up', color: '#166534' },
  opinion_request: { name: 'people', color: '#B45309' },
  recommended: { name: 'checkmark-circle', color: '#095C99' },
  contest_ask: { name: 'trophy', color: '#9A6700' },
}

export default function Alerts() {
  const [items, setItems] = useState<AlertItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try {
      const r = await api<{ items: AlertItem[] }>('/api/network-alerts?limit=40')
      setItems(r.items)
      setError(null)
      send('/api/network-alerts/seen').catch(() => {})
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setRefreshing(false)
    }
  }, [])
  useEffect(() => { load() }, [load])

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Alerts" />
      <FlatList
        data={items ?? []}
        keyExtractor={a => a.key}
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListHeaderComponent={error ? (
          <Card style={{ gap: 10, marginBottom: 8 }}>
            <Text style={{ color: C.body, fontSize: 14.5 }}>{error}</Text>
            <Button label="Try Again" kind="ghost" onPress={load} />
          </Card>
        ) : null}
        ListEmptyComponent={items ? (
          <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
            <Ionicons name="notifications-outline" size={34} color={C.faint} />
            <Text style={{ fontSize: 15, color: C.body, textAlign: 'center' }}>No alerts yet. When dentists follow you, like or reply to your cases, it shows here.</Text>
          </Card>
        ) : !error ? (
          <View style={{ gap: 8 }}>{[0, 1, 2, 3, 4].map(i => <Skeleton key={i} style={{ height: 72, borderRadius: R.card }} />)}</View>
        ) : null}
        renderItem={({ item }) => {
          const icon = ICON[item.kind] ?? ICON.case_comment
          const first = item.actors[0]
          return (
            <Pressable style={[st.row, item.unseen && st.unseen]} onPress={() => { tap(); openLink(item.href) }} android_ripple={{ color: 'rgba(0,0,0,0.05)' }}>
              <View>
                <Avatar name={first?.name || 'dentistIN'} photo={first?.photo ?? null} size={44} />
                <View style={[st.badge, { backgroundColor: icon.color }]}><Ionicons name={icon.name} size={11} color="#fff" /></View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={st.text}>{item.text}</Text>
                {item.snippet ? <Text style={st.snippet} numberOfLines={2}>“{item.snippet}”</Text> : null}
                <Text style={st.time}>{timeAgo(item.at)}</Text>
              </View>
              {item.unseen && <View style={st.dot} />}
            </Pressable>
          )
        }}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', backgroundColor: '#fff', borderRadius: R.card, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, overflow: 'hidden' },
  unseen: { backgroundColor: '#EAF6FF', borderColor: C.tealSoft },
  badge: { position: 'absolute', right: -3, bottom: -3, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  text: { fontSize: 14.5, color: C.ink, lineHeight: 20 },
  snippet: { fontSize: 13.5, color: C.body, marginTop: 3, lineHeight: 18 },
  time: { fontSize: 12, color: C.mute, marginTop: 4 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: C.tealDark, marginTop: 6 },
})
