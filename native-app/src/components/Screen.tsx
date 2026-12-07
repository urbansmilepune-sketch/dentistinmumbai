// Shared frame for the "Together" screens (7 Dec 2026): top bar, pull to
// refresh, loading boxes and a plain error with Try Again. Keeps each
// screen file about what it shows.
import { useCallback, useState, type ReactNode } from 'react'
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from 'expo-router'
import { Button, Card, Skeleton } from './ui'
import { TopBar } from './TopBar'
import { api } from '../lib/api'
import { C, R } from '../lib/theme'

/** Loads `path` on focus; reload() after a change. */
export function useLoad<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const reload = useCallback(async () => {
    if (!path) return
    try { setData(await api<T>(path)); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [path])
  useFocusEffect(useCallback(() => { reload() }, [reload]))
  return { data, setData, error, refreshing, setRefreshing, reload }
}

export function Screen({ title, right, load, children, footer }: {
  title: string; right?: ReactNode
  load: { data: unknown; error: string | null; refreshing: boolean; setRefreshing: (b: boolean) => void; reload: () => void }
  children: () => ReactNode
  footer?: ReactNode
}) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title={title} right={right} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={load.refreshing} onRefresh={() => { load.setRefreshing(true); load.reload() }} colors={[C.tealDark]} />}
      >
        {load.error && !load.data ? (
          <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{load.error}</Text><Button label="Try Again" kind="ghost" onPress={load.reload} /></Card>
        ) : !load.data ? (
          [0, 1, 2].map(i => <Skeleton key={i} style={{ height: 120, borderRadius: R.card }} />)
        ) : children()}
      </ScrollView>
      {footer}
    </SafeAreaView>
  )
}

/** "Switched on after a quick update" note, for features whose SQL isn't run. */
export function NotReady({ what }: { what: string }) {
  return (
    <View style={t.note}><Text style={t.noteText}>{what} is switched on after a quick update. Please check back soon.</Text></View>
  )
}

export const t = StyleSheet.create({
  h: { fontSize: 16, fontWeight: '800', color: C.ink },
  sub: { fontSize: 13.5, color: C.mute, lineHeight: 19 },
  body: { fontSize: 15, color: C.ink, lineHeight: 22 },
  small: { fontSize: 12.5, color: C.mute },
  name: { fontSize: 14.5, fontWeight: '700', color: C.ink },
  link: { fontSize: 14, fontWeight: '700', color: C.tealDark },
  input: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: C.ink, backgroundColor: '#fff' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pill: { alignSelf: 'flex-start', fontSize: 12, fontWeight: '800', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: 'hidden', backgroundColor: C.tealSoft, color: C.tealDark },
  note: { backgroundColor: C.amberSoft, borderRadius: 12, padding: 12 },
  noteText: { fontSize: 13.5, color: C.amberInk, lineHeight: 19 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: C.line },
})
