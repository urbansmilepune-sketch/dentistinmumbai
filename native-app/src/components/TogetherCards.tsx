// Home's "Today" cards from dentistinindia.in (7 Dec 2026): what's waiting
// for you, my milestone, colleagues celebrating, the next Case Night, the
// 2-minute brief, and a row of tiles into the Together screens.
import { useCallback, useEffect, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { AppState, Pressable, ScrollView, Text, View } from 'react-native'
import { router, useFocusEffect } from 'expo-router'
import { Avatar, Card, tap } from './ui'
import { t } from './Screen'
import { BriefCard, type Brief } from './BriefCard'
import { Celebrating, TodayMilestone, type Celebration, type DueCard } from './Milestones'
import { NightCard, type Night } from './NightCard'
import { api } from '../lib/api'
import { openLink } from '../lib/links'
import { C } from '../lib/theme'
import { count } from '../lib/format'

export interface Together {
  student: boolean
  brief: Brief | null
  waiting: Array<{ key: string; icon: string; text: string; sub: string | null; href: string; cta: string; person: { name: string; photo: string | null } | null }>
  milestones: { ready: boolean; noDates: boolean; cards: DueCard[]; celebrating: Celebration[] } | null
  caseNight: Night | null
  yearCard: number | null
  communities: boolean
  mds?: boolean
  contests: boolean
  /** Weekly challenge (9 Dec 2026): last week's winners, 7 days on Home. */
  weekBest?: WeekBest[]
}

export interface WeekBest {
  entryId: string; typeName: string; weekLabel: string; name: string; slug: string | null
  cityName: string | null; photo: string | null; title: string; likes: number; mine: boolean; caseId: string | null
}

/** Week's Best on Home: last week's winners of the weekly challenge. */
function WeekBestCard({ list }: { list: WeekBest[] }) {
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 16, borderWidth: 2, borderColor: C.orange, overflow: 'hidden' }} accessibilityLabel="Week's Best">
      <View style={{ backgroundColor: C.orange, paddingHorizontal: 14, paddingVertical: 8 }}>
        <Text style={{ fontSize: 13.5, fontWeight: '800', color: C.navy }}>★ Week's Best · {list[0].weekLabel}</Text>
      </View>
      {list.map((w, i) => (
        <Pressable key={w.entryId} onPress={() => { tap(); if (w.caseId) router.push(`/case/${w.caseId}`); else router.push('/contests') }}
          style={[t.row, { padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }]} accessibilityRole="button">
          <Avatar name={w.name} photo={w.photo} size={44} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={t.small}>{w.typeName}</Text>
            <Text style={{ fontSize: 15, fontWeight: '800', color: C.ink }} numberOfLines={1}>{w.mine ? 'You won!' : w.name}{w.cityName ? ` · ${w.cityName}` : ''}</Text>
            <Text style={{ fontSize: 13.5, color: C.body }} numberOfLines={1}>{w.title} · {count(w.likes, 'like')}</Text>
          </View>
          <Text style={t.link}>{w.caseId ? 'See Case' : 'See'}</Text>
        </Pressable>
      ))}
      <Pressable onPress={() => { tap(); router.push({ pathname: '/contests', params: { view: 'week' } }) }} style={{ borderTopWidth: 1, borderTopColor: C.line, padding: 12, minHeight: 44 }} accessibilityRole="button">
        <Text style={t.link}>Enter This Week's Challenge</Text>
      </Pressable>
    </View>
  )
}

export function useTogether() {
  const [data, setData] = useState<Together | null>(null)
  useFocusEffect(useCallback(() => { api<Together>('/api/app/together').then(setData, () => {}) }, []))
  return data
}

export const TILES = (d: Pick<Together, 'communities' | 'student' | 'mds'> | null) => [
  { key: 'brief', label: '2-Minute Brief', emoji: '☕', go: '/brief' },
  ...(d?.communities ? [{ key: 'communities', label: 'Communities', emoji: '👥', go: '/communities' }] : []),
  ...(d?.mds ? [{ key: 'mds', label: 'Daily MDS Question', emoji: '📝', go: '/mds' }] : []),
  { key: 'milestones', label: 'Milestones', emoji: '🎉', go: '/milestones' },
  { key: 'case-night', label: 'Case Night', emoji: '🌙', go: '/case-night' },
  { key: 'seniors', label: 'Our Seniors', emoji: '🎓', go: '/seniors' },
  { key: 'mentors', label: 'Find a Mentor', emoji: '🧭', go: '/mentors' },
  { key: 'batch', label: 'My Batch', emoji: '🏫', go: '/batch' },
  { key: 'boards', label: 'Top Helpers', emoji: '🏆', go: '/boards' },
  { key: 'corner', label: 'Ask Anonymously', emoji: '💬', go: '/corner' },
  { key: 'help', label: 'Help a Colleague', emoji: '🤝', go: '/help' },
  { key: 'year', label: 'Year in Review', emoji: '📅', go: '/year' },
]

const BRIEF_SHOWN = 'din-brief-home-shown'

/** The brief shows in full on Home only the first time Home opens each day
 * (7 Dec 2026, Ashish). After that the 2-Minute Brief tile opens it.
 * 8 Dec 2026 fix: Home stays mounted all day (tabs never unmount and the app
 * resumes from the background), so a plain "show" flag stayed on until the
 * app was killed. Now it turns off as soon as Home loses focus or the app
 * goes to the background, so the full card is seen once, then only the tile. */
function useBriefOnHome(date: string | undefined): boolean {
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (!date) return
    let live = true
    AsyncStorage.getItem(BRIEF_SHOWN).then(v => {
      if (!live || v === date) return
      setShow(true)
      AsyncStorage.setItem(BRIEF_SHOWN, date).catch(() => {})
    }).catch(() => {})
    return () => { live = false }
  }, [date])
  // Leaving Home (opening a case, another tab) ends today's showing.
  useFocusEffect(useCallback(() => () => setShow(false), []))
  // So does sending the app to the background.
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => { if (s !== 'active') setShow(false) })
    return () => sub.remove()
  }, [])
  return show
}

export function TogetherCards() {
  const d = useTogether()
  const showBrief = useBriefOnHome(d?.brief?.date)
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
      {d.weekBest && d.weekBest.length > 0 && <WeekBestCard list={d.weekBest} />}
      {due.map(c => <TodayMilestone key={`${c.due.kind}-${c.due.occurredOn}`} card={c} />)}
      {d.caseNight && <NightCard n={d.caseNight} />}
      {d.brief && showBrief && <BriefCard brief={d.brief} />}
      {(d.milestones?.celebrating.length ?? 0) > 0 && <Celebrating list={d.milestones!.celebrating.slice(0, 3)} />}
      <TogetherTiles d={d} />
    </View>
  )
}

export function TogetherTiles({ d }: { d: Pick<Together, 'communities' | 'student' | 'mds'> | null }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {TILES(d).map(x => (
        <Pressable key={x.key} onPress={() => { tap(); router.push(x.go as never) }} style={{ backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 6, alignItems: 'center', width: 108 }}>
          <Text style={{ fontSize: 22 }} maxFontSizeMultiplier={1.3}>{x.emoji}</Text>
          {/* Wide enough for one long word ("Communities") even with a larger
              phone text size, so it never breaks mid-word. */}
          <Text style={{ fontSize: 12, fontWeight: '700', color: C.ink, textAlign: 'center', marginTop: 4 }} numberOfLines={2} maxFontSizeMultiplier={1.2}>{x.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  )
}
