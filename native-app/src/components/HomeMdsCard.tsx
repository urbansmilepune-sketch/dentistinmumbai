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
  const total = m.total ?? 1
  const done = m.done ?? (m.answered ? 1 : 0)
  const allDone = done >= total
  return (
    <View style={st.card}>
      <View style={st.head}>
        <Text style={st.title}>Today’s MDS Questions</Text>
        {m.streak > 0 ? <Text style={st.pill}>{m.streak}-Day Streak</Text> : null}
      </View>
      <Text style={st.sub}>
        {m.subjectLabel ? `${m.subjectLabel} · ${done} of ${total} done` : 'Today’s questions are on their way.'}
        {m.weeklyOpen ? ' · Weekly Case open' : ''}
      </Text>
      <Pressable style={[st.btn, allDone && st.btnDone]} onPress={() => { tap(); router.push('/mds' as never) }} accessibilityRole="button">
        <Text style={st.btnText}>{allDone ? 'See Explanations and Ranking' : done ? 'Answer the Next One' : 'Answer Now'}</Text>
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
