// An Ask dentistIN answer: the short answer, the key points with source
// numbers, the caveat, the PubMed sources and related dentistIN cases.
import { useCallback, useEffect, useState } from 'react'
import { Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Skeleton, tap } from '../../components/ui'
import { BarIcon, TopBar } from '../../components/TopBar'
import { api } from '../../lib/api'
import { C, R } from '../../lib/theme'
import type { AskAnswer } from '../../lib/types'
import { count } from '../../lib/format'

export default function AnswerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [data, setData] = useState<AskAnswer | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    try { setData(await api<AskAnswer>(`/api/app/ask/${id}`)); setError(null) } catch (e) { setError((e as Error).message) }
  }, [id])
  useEffect(() => { load() }, [load])

  const a = data?.answer
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar
        title="Ask dentistIN"
        right={data ? <BarIcon name="share-social-outline" label="Share Answer" onPress={() => Share.share({ message: `${data.question}\n${data.shareUrl}` }).catch(() => {})} /> : null}
      />
      <ScrollView contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 32 }}>
        {!data ? (
          error ? (
            <Card style={{ gap: 10 }}><Text style={st.body}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
          ) : (
            <View style={{ gap: 10 }}>
              <Skeleton style={{ height: 24, width: '80%' }} />
              <Skeleton style={{ height: 110, borderRadius: R.card }} />
              <Skeleton style={{ height: 160, borderRadius: R.card }} />
            </View>
          )
        ) : (
          <>
            <Text style={st.q}>{data.question}</Text>
            {data.status === 'no_evidence' ? (
              <Card><Text style={st.body}>{a?.short || 'We could not find good research on this question. Try asking colleagues instead.'}</Text></Card>
            ) : (
              <>
                <View style={st.short}>
                  <Text style={st.shortLabel}>Short Answer</Text>
                  <Text style={st.shortText}>{a?.short}</Text>
                </View>
                {!!a?.points.length && (
                  <Card style={{ gap: 10 }}>
                    {a.points.map((p, i) => (
                      <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
                        <Text style={st.bullet}>•</Text>
                        <Text style={[st.body, { flex: 1 }]}>{p.text}{p.refs.length ? <Text style={st.refs}>  [{p.refs.join(', ')}]</Text> : null}</Text>
                      </View>
                    ))}
                  </Card>
                )}
                {!!a?.caveat && <Text style={st.caveat}>{a.caveat}</Text>}
              </>
            )}
            {!!a?.sources.length && (
              <Card style={{ gap: 2 }}>
                <Text style={st.label}>Sources</Text>
                {a.sources.map(s => (
                  <Pressable key={s.n} style={st.source} onPress={() => { tap(); Linking.openURL(s.url) }}>
                    <Text style={st.n}>{s.n}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={st.sTitle} numberOfLines={3}>{s.title}</Text>
                      <Text style={st.sMeta}>{[s.journal, s.year].filter(Boolean).join(' · ')}</Text>
                    </View>
                    <Ionicons name="open-outline" size={16} color={C.faint} />
                  </Pressable>
                ))}
              </Card>
            )}
            {!!a?.cases.length && (
              <Card style={{ gap: 2 }}>
                <Text style={st.label}>Related Cases on dentistIN</Text>
                {a.cases.map(c => (
                  <Pressable key={c.id} style={st.source} onPress={() => { tap(); router.push({ pathname: '/case/[id]', params: { id: c.id } }) }}>
                    <Ionicons name="images-outline" size={18} color={C.tealDark} />
                    <Text style={[st.sTitle, { flex: 1 }]} numberOfLines={2}>{c.title}</Text>
                    <Text style={st.sMeta}>{count(c.replies, 'reply', 'replies')}</Text>
                  </Pressable>
                ))}
              </Card>
            )}
            {data.mine && (
              <Button label="Ask Colleagues Too" kind="ghost" icon={<Ionicons name="people-outline" size={18} color={C.ink} />}
                onPress={() => router.push({ pathname: '/colleagues', params: { askId: data.id, title: data.question } })} />
            )}
            <Text style={st.foot}>A summary of research to support your judgement, not a replacement for it.</Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  q: { fontSize: 20, fontWeight: '800', color: C.ink, letterSpacing: -0.2, lineHeight: 26 },
  short: { backgroundColor: C.navy, borderRadius: R.card, padding: 16 },
  shortLabel: { color: '#B9DDF6', fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
  shortText: { color: '#fff', fontSize: 16.5, lineHeight: 24, marginTop: 6, fontWeight: '600' },
  body: { fontSize: 15, color: C.body, lineHeight: 22 },
  bullet: { fontSize: 15, color: C.tealDark, fontWeight: '800', lineHeight: 22 },
  refs: { fontSize: 12.5, color: C.tealDark, fontWeight: '700' },
  caveat: { fontSize: 13.5, color: C.amberInk, backgroundColor: C.amberSoft, borderRadius: 12, padding: 12, lineHeight: 19 },
  label: { fontSize: 12, fontWeight: '800', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 6 },
  source: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  n: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.tealSoft, color: C.tealDark, textAlign: 'center', lineHeight: 22, fontSize: 12, fontWeight: '800', overflow: 'hidden' },
  sTitle: { fontSize: 14, color: C.ink, fontWeight: '600', lineHeight: 19 },
  sMeta: { fontSize: 12.5, color: C.mute, marginTop: 2 },
  foot: { fontSize: 12, color: C.mute, textAlign: 'center' },
})
