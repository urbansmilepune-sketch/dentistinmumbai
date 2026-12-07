// Top Helpers (7 Dec 2026, same as dentistinindia.in/boards): the dentists
// who helped colleagues most this month, in my city, India or my college.
import { useState } from 'react'
import { Text, View } from 'react-native'
import { Avatar, Card, Chip, tap } from '../components/ui'
import { Screen, t, useLoad } from '../components/Screen'
import { openDentist } from '../lib/links'
import { C } from '../lib/theme'

interface Row { rank: number; id: string; name: string; slug: string; photo: string | null; line: string; helped: number; replies: number }
interface Data {
  scopes: Array<{ key: string; label: string }>
  board: { scope: string; place: string; monthLabel: string; month: string; rows: Row[]; me: Row | null }
  viewerId: string
  months: Array<{ key: string; label: string }>
}

export default function BoardsScreen() {
  const [scope, setScope] = useState<string | null>(null)
  const [month, setMonth] = useState<string | null>(null)
  const q = [scope && `scope=${scope}`, month && `m=${month}`].filter(Boolean).join('&')
  const load = useLoad<Data>(`/api/app/boards${q ? `?${q}` : ''}`)
  return (
    <Screen title="Top Helpers" load={load}>{() => {
      const d = load.data!
      const b = d.board
      return (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {d.scopes.map(s => <Chip key={s.key} label={s.label} on={b.scope === s.key} onPress={() => setScope(s.key)} />)}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {d.months.map(m => <Chip key={m.key} label={m.label} on={b.month === m.key} onPress={() => setMonth(m.key)} />)}
          </View>
          <Text style={t.sub}>Dentists who answered colleagues' cases and questions in {b.place}, {b.monthLabel}.</Text>
          <Card style={{ gap: 4, paddingVertical: 6 }}>
            {b.rows.length === 0
              ? <Text style={[t.sub, { padding: 8 }]}>Nobody on the board yet this month. Answer a case to be first.</Text>
              : b.rows.map((r, i) => <BoardRow key={r.id} r={r} me={r.id === d.viewerId} last={i === b.rows.length - 1} />)}
          </Card>
          {b.me && !b.rows.some(r => r.id === d.viewerId) && <Card><BoardRow r={b.me} me last /></Card>}
        </>
      )
    }}</Screen>
  )
}

function BoardRow({ r, me, last }: { r: Row; me: boolean; last: boolean }) {
  const medal = r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : null
  return (
    <View style={[t.row, { paddingVertical: 8, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }, me && { backgroundColor: C.tealSoft, borderRadius: 10, paddingHorizontal: 6 }]}>
      <Text style={{ width: 30, textAlign: 'center', fontWeight: '800', color: C.mute, fontSize: medal ? 20 : 14 }}>{medal ?? r.rank}</Text>
      <Avatar name={r.name} photo={r.photo} size={36} />
      <View style={{ flex: 1 }}>
        <Text style={t.name} onPress={() => { tap(); openDentist(r.slug) }}>{r.name}{me ? ' (You)' : ''}</Text>
        {!!r.line && <Text style={t.small} numberOfLines={1}>{r.line}</Text>}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ fontWeight: '800', color: C.ink }}>{r.helped}</Text>
        <Text style={t.small}>helped</Text>
      </View>
    </View>
  )
}
