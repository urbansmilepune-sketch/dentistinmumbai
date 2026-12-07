// Home's "Today" cards from dentistinindia.in (7 Dec 2026): what's waiting
// for you, my milestone, colleagues celebrating, the next Case Night, the
// 2-minute brief, and a row of tiles into the Together screens.
import { useCallback, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { router, useFocusEffect } from 'expo-router'
import { Avatar, Card, tap } from './ui'
import { t } from './Screen'
import { BriefCard, type Brief } from './BriefCard'
import { Celebrating, TodayMilestone, type Celebration, type DueCard } from './Milestones'
import { NightCard, type Night } from './NightCard'
import { api } from '../lib/api'
import { openLink } from '../lib/links'
import { C } from '../lib/theme'

export interface Together {
  student: boolean
  brief: Brief | null
  waiting: Array<{ key: string; icon: string; text: string; sub: string | null; href: string; cta: string; person: { name: string; photo: string | null } | null }>
  milestones: { ready: boolean; noDates: boolean; cards: DueCard[]; celebrating: Celebration[] } | null
  caseNight: Night | null
  yearCard: number | null
  communities: boolean
  contests: boolean
}

export function useTogether() {
  const [data, setData] = useState<Together | null>(null)
  useFocusEffect(useCallback(() => { api<Together>('/api/app/together').then(setData, () => {}) }, []))
  return data
}

export const TILES = (d: Pick<Together, 'communities' | 'student'> | null) => [
  { key: 'brief', label: '2-Minute Brief', emoji: '☕', go: '/brief' },
  ...(d?.communities ? [{ key: 'communities', label: 'Communities', emoji: '👥', go: '/communities' }] : []),
  { key: 'milestones', label: 'Milestones', emoji: '🎉', go: '/milestones' },
  { key: 'case-night', label: 'Case Night', emoji: '🌙', go: '/case-night' },
  { key: 'seniors', label: 'Our Seniors', emoji: '🎓', go: '/seniors' },
  { key: 'mentors', label: 'Find a Mentor', emoji: '🧭', go: '/mentors' },
  { key: 'batch', label: 'My Batch', emoji: '🏫', go: '/batch' },
  { key: 'boards', label: 'Top Helpers', emoji: '🏆', go: '/boards' },
  { key: 'corner', label: 'Dentists\' Corner', emoji: '💬', go: '/corner' },
  { key: 'help', label: 'Help a Colleague', emoji: '🤝', go: '/help' },
  { key: 'year', label: 'Year in Review', emoji: '📅', go: '/year' },
]

export function TogetherCards() {
  const d = useTogether()
  if (!d) return null
  const due = d.milestones?.cards ?? []
  return (
    <View style={{ paddingHorizontal: 12, paddingTop: 12, gap: 12 }}>
      {d.waiting.length > 0 && (
        <Card style={{ gap: 10 }}>
          <Text style={t.h}>Waiting for You</Text>
          {d.waiting.slice(0, 4).map(w => (
            <Pressable key={w.key} onPress={() => { tap(); openLink(w.href) }} style={[t.row, { alignItems: 'flex-start' }]}>
              {w.person ? <Avatar name={w.person.name} photo={w.person.photo} size={34} /> : <Text style={{ fontSize: 22, width: 34, textAlign: 'center' }}>{w.icon}</Text>}
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14.5, color: C.ink, lineHeight: 20 }}>{w.text}</Text>
                {!!w.sub && <Text style={t.small} numberOfLines={1}>{w.sub}</Text>}
              </View>
              <Text style={t.link}>{w.cta}</Text>
            </Pressable>
          ))}
        </Card>
      )}
      {due.map(c => <TodayMilestone key={`${c.due.kind}-${c.due.occurredOn}`} card={c} />)}
      {d.caseNight && <NightCard n={d.caseNight} />}
      {d.brief && <BriefCard brief={d.brief} />}
      {(d.milestones?.celebrating.length ?? 0) > 0 && <Celebrating list={d.milestones!.celebrating.slice(0, 3)} />}
      <TogetherTiles d={d} />
    </View>
  )
}

export function TogetherTiles({ d }: { d: Pick<Together, 'communities' | 'student'> | null }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {TILES(d).map(x => (
        <Pressable key={x.key} onPress={() => { tap(); router.push(x.go as never) }} style={{ backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center', width: 96 }}>
          <Text style={{ fontSize: 22 }}>{x.emoji}</Text>
          <Text style={{ fontSize: 12, fontWeight: '700', color: C.ink, textAlign: 'center', marginTop: 4 }} numberOfLines={2}>{x.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  )
}
