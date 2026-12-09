// Tag Settings (Tag Colleagues, 9 Dec 2026, approved mockup screen 4): who
// can tag me, tag alerts, review tags first, tags waiting for my OK, and
// people I stopped from tagging me. Same as dentistinindia.in/professional/me/tags.
// Each change saves straight away through /api/tags/settings.
import { useCallback, useState } from 'react'
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Button, Card, Chip, Skeleton } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { C, R } from '../lib/theme'

type Who = 'all' | 'follow' | 'none'
interface Settings { who: Who; alerts: boolean; review: boolean }
interface Tagged { tagId: string; kind: 'case' | 'post'; id: string; title: string; by: { name: string } }
interface Data { ready: boolean; settings: Settings; waiting: Tagged[]; stopped: Array<{ id: string; name: string }> }

const WHO: Array<[Who, string]> = [['all', 'Any Dentist'], ['follow', 'People I Follow'], ['none', 'Nobody']]

export default function TagSettings() {
  const [d, setD] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try { setD(await api<Data>('/api/tags/settings')); setError(null) } catch (e) { setError((e as Error).message) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  async function save(body: Record<string, unknown>, next: Settings) {
    if (!d) return
    const before = d
    setD({ ...d, settings: next })
    try { await send('/api/tags/settings', body) } catch (e) { setD(before); Alert.alert('Could not save', (e as Error).message) }
  }

  async function tagAction(t: Tagged, action: 'approve' | 'remove') {
    try {
      await send(`/api/tags/${t.tagId}`, { action })
      setD(x => x && { ...x, waiting: x.waiting.filter(w => w.tagId !== t.tagId) })
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
  }

  async function allow(id: string) {
    try {
      await send('/api/tags/settings', { allow: id })
      setD(x => x && { ...x, stopped: x.stopped.filter(p => p.id !== id) })
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
  }

  const open = (t: Tagged) => router.push(t.kind === 'case' ? { pathname: '/case/[id]', params: { id: t.id } } : { pathname: '/post-view/[id]', params: { id: t.id } })

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Tag Settings" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 40 }}>
        {error && !d ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
          : !d ? [0, 1].map(i => <Skeleton key={i} style={{ height: 120, borderRadius: R.card }} />)
          : (
            <>
              {!d.ready && <Text style={st.soon}>Tagging opens very soon. You can set your choices now.</Text>}
              <Card style={{ gap: 10 }}>
                <Text style={st.h}>Who Can Tag Me</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {WHO.map(([v, label]) => <Chip key={v} label={label} on={d.settings.who === v} onPress={() => save({ who: v }, { ...d.settings, who: v })} />)}
                </View>
              </Card>
              <Card style={{ gap: 4 }}>
                <View style={st.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.label}>Tag Alerts</Text>
                    <Text style={st.hint}>Phone alert when someone tags or mentions me</Text>
                  </View>
                  <Switch value={d.settings.alerts} onValueChange={v => save({ key: 'push_tags', on: v }, { ...d.settings, alerts: v })} trackColor={{ true: C.teal, false: '#CBD5E1' }} thumbColor="#fff" />
                </View>
                <View style={st.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.label}>Review Tags First</Text>
                    <Text style={st.hint}>Tagged cases show on my profile only after I approve</Text>
                  </View>
                  <Switch value={d.settings.review} onValueChange={v => save({ key: 'tag_review', on: v }, { ...d.settings, review: v })} trackColor={{ true: C.teal, false: '#CBD5E1' }} thumbColor="#fff" />
                </View>
              </Card>

              {d.waiting.length > 0 && (
                <Card style={{ gap: 10 }}>
                  <Text style={st.h}>Waiting For Your OK</Text>
                  {d.waiting.map(t => (
                    <View key={t.tagId} style={st.waiting}>
                      <Pressable onPress={() => open(t)}><Text style={st.label}>{t.title}</Text></Pressable>
                      <Text style={st.hint}>{t.by.name} tagged you in a {t.kind}</Text>
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                        <Button label="Approve" onPress={() => tagAction(t, 'approve')} style={{ minHeight: 40, flex: 1 }} />
                        <Button label="Remove Me" kind="ghost" onPress={() => tagAction(t, 'remove')} style={{ minHeight: 40, flex: 1 }} />
                      </View>
                    </View>
                  ))}
                </Card>
              )}

              <Card style={{ gap: 6 }}>
                <Text style={st.h}>Stopped From Tagging Me</Text>
                {d.stopped.length === 0
                  ? <Text style={st.hint}>Nobody. On a case you are tagged in, tap ⋯ and Stop to block one person from tagging you.</Text>
                  : d.stopped.map(p => (
                    <View key={p.id} style={st.row}>
                      <Text style={[st.label, { flex: 1 }]}>{p.name}</Text>
                      <Button label="Allow Again" kind="ghost" onPress={() => allow(p.id)} style={{ minHeight: 40 }} />
                    </View>
                  ))}
              </Card>
              <Text style={st.note}>The person who tagged you is never told when you remove yourself or stop them. Blocked dentists can’t tag you. Each dentist can tag up to 10 colleagues per case or post and 30 a day.</Text>
            </>
          )}
      </ScrollView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  h: { fontSize: 13, fontWeight: '800', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  label: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  hint: { fontSize: 12.5, color: C.mute, lineHeight: 17, marginTop: 1 },
  waiting: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingTop: 10 },
  soon: { fontSize: 13.5, color: '#9A3412', backgroundColor: '#FDF0E6', borderRadius: 12, padding: 12 },
  note: { fontSize: 12.5, color: C.mute, lineHeight: 18, paddingHorizontal: 4 },
})
