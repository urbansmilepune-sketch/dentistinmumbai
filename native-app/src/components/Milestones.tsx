// Milestone cards for the app (7 Dec 2026, same as the website's Milestones
// parts 1-3): "Today Is Special" for my own due milestone, and colleagues
// celebrating with a Congratulate / Wish button.
import { useState } from 'react'
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native'
import { Avatar, Button, Card, tap } from './ui'
import { t } from './Screen'
import { send } from '../lib/api'
import { openDentist } from '../lib/links'
import { webUrl } from '../lib/config'
import { C } from '../lib/theme'

export interface DueCard {
  due: { kind: string; occurredOn: string; title: string; big: string; years: number; daysAgo: number }
  sharedId: string | null; congrats: number
}
export interface Celebration {
  milestoneId: string | null
  dentist: { id: string; name: string; slug: string; photo: string | null }
  kind: string; title: string; congrats: number; iCongratulated: boolean; proof: string
}

const when = (d: number) => (d === 0 ? 'Today' : d === 1 ? 'Yesterday' : `${d} days ago`)

export function TodayMilestone({ card }: { card: DueCard }) {
  const [sharedId, setSharedId] = useState(card.sharedId)
  const [hidden, setHidden] = useState(false)
  const [busy, setBusy] = useState(false)
  if (hidden) return null
  const birthday = card.due.kind === 'birthday'
  async function act(action: 'share' | 'skip') {
    setBusy(true)
    try {
      const r = await send<{ id: string | null }>('/api/milestones', { action, kind: card.due.kind, occurredOn: card.due.occurredOn })
      if (action === 'skip') setHidden(true); else setSharedId(r.id || 'shared')
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <View style={st.today}>
      <Text style={st.label}>{birthday ? 'Happy Birthday' : `Today Is Special · ${when(card.due.daysAgo)}`}</Text>
      <Text style={st.big}>{birthday ? '🎂' : card.due.big}</Text>
      <Text style={st.title}>{birthday ? 'Colleagues who follow you can wish you today.' : card.due.title}</Text>
      {birthday ? (
        card.congrats > 0 ? <Text style={st.wish}>{card.congrats} wished you</Text> : null
      ) : sharedId ? (
        <>
          <Text style={st.wish}>Shared with colleagues ✓{card.congrats ? ` · ${card.congrats} congratulated` : ''}</Text>
          {sharedId !== 'shared' && <Button label="Share as Status" kind="onDark" onPress={() => Share.share({ message: `${card.due.title} 🎉 ${webUrl(`/milestone/${sharedId}`)}` }).catch(() => {})} />}
        </>
      ) : (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Share On dentistIN" kind="light" busy={busy} onPress={() => act('share')} style={{ flex: 1 }} />
          <Button label="Not This Year" kind="onDark" disabled={busy} onPress={() => act('skip')} />
        </View>
      )}
    </View>
  )
}

export function CongratsButton({ c }: { c: Celebration }) {
  const birthday = c.kind === 'birthday'
  const [done, setDone] = useState(c.iCongratulated)
  const [busy, setBusy] = useState(false)
  if (done) return <Text style={{ fontSize: 13, fontWeight: '700', color: C.tealDark }}>{birthday ? 'Wished ✓' : 'Sent ✓'}</Text>
  return (
    <Pressable hitSlop={8} disabled={busy} style={st.congrats} onPress={async () => {
      tap(); setBusy(true)
      try { await send('/api/milestones/congrats', c.milestoneId ? { milestoneId: c.milestoneId } : { birthdayOf: c.dentist.id }); setDone(true) }
      catch (e) { Alert.alert('Could not send', (e as Error).message) }
      finally { setBusy(false) }
    }}>
      <Text style={st.congratsText}>{busy ? '…' : birthday ? 'Wish' : 'Congratulate'}</Text>
    </Pressable>
  )
}

export function Celebrating({ list, title = 'Colleagues Celebrating' }: { list: Celebration[]; title?: string }) {
  if (!list.length) return null
  return (
    <Card style={{ gap: 12 }}>
      <Text style={t.h}>{title}</Text>
      {list.map(c => {
        const birthday = c.kind === 'birthday'
        return (
          <View key={`${c.dentist.id}-${c.milestoneId || 'bd'}`} style={t.row}>
            <Pressable onPress={() => { tap(); openDentist(c.dentist.slug) }}><Avatar name={c.dentist.name} photo={c.dentist.photo} size={38} /></Pressable>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, color: C.ink, lineHeight: 19 }}>
                <Text style={{ fontWeight: '700' }}>{c.dentist.name}</Text>
                {birthday ? ' has a birthday today' : `: ${c.title}`}
                {c.kind === 'number' ? <Text style={{ color: C.mute }}>{c.proof === 'verified' ? '  · Verified' : '  · Self-Declared'}</Text> : null}
              </Text>
              {c.congrats > 0 && <Text style={t.small}>{c.congrats} {birthday ? 'wished' : 'congratulated'}</Text>}
            </View>
            <CongratsButton c={c} />
          </View>
        )
      })}
    </Card>
  )
}

const st = StyleSheet.create({
  today: { backgroundColor: C.teal, borderRadius: 16, padding: 16, gap: 10 },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', color: '#CFE4F6' },
  big: { fontSize: 34, fontWeight: '800', color: '#fff' },
  title: { fontSize: 16, fontWeight: '700', color: '#fff', lineHeight: 22 },
  wish: { fontSize: 14, color: '#E0F2FE', fontWeight: '600' },
  congrats: { paddingHorizontal: 12, height: 34, borderRadius: 999, backgroundColor: C.tealSoft, alignItems: 'center', justifyContent: 'center' },
  congratsText: { fontSize: 13, fontWeight: '800', color: C.tealDark },
})
