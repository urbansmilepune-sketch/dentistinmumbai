// Year in Review (7 Dec 2026, same as dentistinindia.in/year/<slug>): my
// year on dentistIN in numbers, my top case, and a share card.
import { useState } from 'react'
import { Share, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Button, Card, Chip, tap } from '../components/ui'
import { Screen, t, useLoad } from '../components/Screen'
import { C } from '../lib/theme'
import { count } from '../lib/format'

interface Data {
  review: {
    year: number; firstYear: boolean; thanks: number; busiestMonth: string | null
    topCase: { title: string; caseId: string | null; specialtyLabel: string | null; views: number; likes: number; replies: number } | null
  }
  stats: Array<{ n: number; label: string }>
  link: string; shareText: string
}

export default function YearScreen() {
  const now = new Date().getFullYear()
  const [y, setY] = useState(now)
  const load = useLoad<Data>(`/api/app/year?y=${y}`)
  return (
    <Screen title="Year in Review" load={load}>{() => {
      const d = load.data!
      const r = d.review
      return (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[now, now - 1].map(x => <Chip key={x} label={String(x)} on={y === x} onPress={() => setY(x)} />)}
          </View>
          <Card style={{ gap: 12, backgroundColor: C.navy, borderColor: C.navy }}>
            <Text style={{ color: '#BFDBFE', fontWeight: '800', fontSize: 12.5 }}>{r.firstYear ? 'YOUR FIRST YEAR ON DENTISTIN' : `YOUR ${r.year} ON DENTISTIN`}</Text>
            {d.stats.length === 0
              ? <Text style={{ color: '#E2E8F0', lineHeight: 21 }}>Your year is just getting started. Share a case or answer a colleague and it shows up here.</Text>
              : d.stats.map(s => (
                <View key={s.label} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
                  <Text style={{ color: '#fff', fontSize: 28, fontWeight: '900', minWidth: 64 }}>{s.n.toLocaleString('en-IN')}</Text>
                  <Text style={{ color: '#E2E8F0', fontSize: 15, flex: 1 }}>{s.label}</Text>
                </View>
              ))}
            {r.thanks > 0 && <Text style={{ color: '#FDE68A' }}>🙏 {r.thanks} colleague{r.thanks === 1 ? '' : 's'} thanked you</Text>}
            {!!r.busiestMonth && <Text style={{ color: '#CBD5E1' }}>Busiest month: {r.busiestMonth}</Text>}
          </Card>
          {r.topCase && (
            <Card style={{ gap: 4 }}>
              <Text style={t.small}>Your top case{r.topCase.specialtyLabel ? ` · ${r.topCase.specialtyLabel}` : ''}</Text>
              <Text style={t.name} onPress={() => { if (r.topCase?.caseId) { tap(); router.push({ pathname: '/case/[id]', params: { id: r.topCase.caseId } }) } }}>{r.topCase.title}</Text>
              <Text style={t.small}>{count(r.topCase.views, 'view')} · {count(r.topCase.likes, 'like')} · {count(r.topCase.replies, 'reply', 'replies')}</Text>
            </Card>
          )}
          {d.stats.length > 0 && <Button label="Share My Year" kind="teal" onPress={() => Share.share({ message: d.shareText }).catch(() => {})} />}
        </>
      )
    }}</Screen>
  )
}
