// Daily MDS Question card on Home (12 Dec 2026, student-engagement mockup
// screen 1): shown to students, interns and No Clinic Yet dentists, and to
// practising dentists who turned it on. The orange pill is the streak.
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { tap } from './ui'
import { C, R } from '../lib/theme'
import type { HomeData } from '../lib/types'

export function HomeMdsCard({ data }: { data: HomeData }) {
  const m = data.mds
  if (!m) return null
  return (
    <View style={st.card}>
      <View style={st.head}>
        <Text style={st.title}>Today’s MDS Question</Text>
        {m.streak > 0 ? <Text style={st.pill}>{m.streak}-Day Streak</Text> : null}
      </View>
      <Text style={st.sub}>
        {m.subjectLabel ? `${m.subjectLabel} · takes 30 seconds` : 'Today’s question is on its way.'}
        {m.answered ? ` · You answered${m.right ? ' right' : ''}` : ''}
      </Text>
      <Pressable style={[st.btn, m.answered && st.btnDone]} onPress={() => { tap(); router.push('/mds' as never) }} accessibilityRole="button">
        <Text style={st.btnText}>{m.answered ? 'See Explanation and Ranking' : 'Answer Now'}</Text>
      </Pressable>
    </View>
  )
}

const st = StyleSheet.create({
  card: { backgroundColor: C.ink, borderRadius: R.card, padding: 14, marginHorizontal: 12, marginBottom: 12, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 16, fontWeight: '800', color: '#fff', flexShrink: 1 },
  pill: { fontSize: 12, fontWeight: '800', color: '#fff', backgroundColor: C.orange, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, overflow: 'hidden' },
  sub: { fontSize: 13, color: '#94A3B8' },
  btn: { minHeight: 44, borderRadius: 12, backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center' },
  btnDone: { backgroundColor: 'rgba(255,255,255,0.12)' },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
})
