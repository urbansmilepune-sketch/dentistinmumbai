// One event or course row (date box, title, place, Interested). Used on Home
// and on the Events & Courses screen.
import { useEffect, useState } from 'react'
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import { tap } from './ui'
import { send } from '../lib/api'
import { openLink } from '../lib/links'
import { patchHomeEvent } from '../lib/useHome'
import { C } from '../lib/theme'
import type { HomeEvent } from '../lib/types'

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

export function EventRow({ e }: { e: HomeEvent }) {
  const [on, setOn] = useState(e.interested)
  useEffect(() => { setOn(e.interested) }, [e.interested])
  const [, m, d] = e.date.split('-').map(Number)
  async function interested() {
    const was = on
    setOn(!was)
    try {
      await send(`/api/events/${e.id}/interest`, { going: false, remind: !was })
      patchHomeEvent(e.id, !was)
    } catch (err) {
      setOn(was)
      Alert.alert('Could not save', (err as Error).message)
    }
  }
  const going = e.followingGoing.length
    ? `${e.followingGoing[0]}${e.followingGoing.length > 1 ? ` and ${e.followingGoing.length - 1} more you follow` : ' from people you follow'} interested`
    : e.interestedCount ? `${e.interestedCount} ${e.interestedCount === 1 ? 'dentist' : 'dentists'} interested` : null
  return (
    <Pressable style={st.ev} onPress={() => { tap(); openLink(e.href) }} accessibilityRole="button" accessibilityLabel={e.title}>
      <View style={st.date}>
        <Text style={st.dateM}>{MONTHS[(m || 1) - 1]}</Text>
        <Text style={st.dateD}>{d || ''}</Text>
      </View>
      <View style={{ flex: 1 }}>
        {e.featured && <Text style={st.featured}>Featured</Text>}
        <Text style={st.evTitle} numberOfLines={2}>{e.title}</Text>
        <Text style={st.meta} numberOfLines={1}>{[e.kindLabel, e.place, e.fee].filter(Boolean).join(' · ')}</Text>
        {going && <Text style={[st.meta, { marginTop: 3 }]}>{going}</Text>}
        <Pressable onPress={() => { tap(); interested() }} style={[st.outline, { alignSelf: 'flex-start', paddingHorizontal: 18, marginTop: 8 }, on && st.outlineOn]} accessibilityRole="button">
          <Text style={[st.outlineText, on && { color: C.mute }]}>{on ? 'Interested ✓' : 'Interested'}</Text>
        </Pressable>
      </View>
    </Pressable>
  )
}


const st = StyleSheet.create({
  ev: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  date: { width: 50, borderRadius: 10, borderWidth: 1, borderColor: C.line, overflow: 'hidden', alignItems: 'center' },
  dateM: { alignSelf: 'stretch', textAlign: 'center', backgroundColor: C.tealDark, color: '#fff', fontSize: 10.5, fontWeight: '700', paddingVertical: 2 },
  dateD: { fontSize: 19, fontWeight: '800', color: C.ink, paddingVertical: 4 },
  featured: { alignSelf: 'flex-start', fontSize: 11, fontWeight: '700', color: C.amberInk, backgroundColor: C.amberSoft, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', marginBottom: 4 },
  evTitle: { fontSize: 15, fontWeight: '700', color: C.ink },
  meta: { fontSize: 12.5, color: C.mute },
  outline: { alignSelf: 'stretch', height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: C.tealDark, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  outlineOn: { borderColor: '#CBD5E1' },
  outlineText: { fontSize: 14, fontWeight: '700', color: C.tealDark },
})
