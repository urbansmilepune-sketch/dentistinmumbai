// The next Case Night card (7 Dec 2026), on the Case Night screen and Home.
import { useState } from 'react'
import { Alert, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Avatar, Button, Card, tap } from './ui'
import { t } from './Screen'
import { send } from '../lib/api'
import { openDentist } from '../lib/links'
import { C } from '../lib/theme'
import { count } from '../lib/format'

const openCase = (id: string) => { tap(); router.push({ pathname: '/case/[id]', params: { id } }) }

export interface Night {
  id: string; caseId: string; caseTitle: string; caseHref: string; teaser: string
  host: { id: string; name: string; slug: string; photo: string | null; line: string }
  startsAt: string; minutes: number; note: string | null; status: string
  rsvps: number; replies: number; viewerRsvp: boolean; when: string; state: 'upcoming' | 'live' | 'ended'
}
export function NightCard({ n }: { n: Night }) {
  const [on, setOn] = useState(n.viewerRsvp)
  const [busy, setBusy] = useState(false)
  async function rsvp() {
    setBusy(true)
    try { await send('/api/case-night/rsvp', { nightId: n.id, on: !on }); setOn(!on) }
    catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <Card style={{ gap: 10, backgroundColor: C.navy, borderColor: C.navy }}>
      <Text style={{ color: n.state === 'live' ? '#FCA5A5' : '#BFDBFE', fontWeight: '800', fontSize: 12.5 }}>{n.state === 'live' ? '● LIVE NOW' : `CASE NIGHT · ${n.when.toUpperCase()}`}</Text>
      <Text style={{ color: '#fff', fontSize: 18, fontWeight: '800' }}>{n.caseTitle}</Text>
      {!!n.teaser && <Text style={{ color: '#E2E8F0', lineHeight: 20 }} numberOfLines={4}>{n.teaser}</Text>}
      <View style={t.row}>
        <Avatar name={n.host.name} photo={n.host.photo} size={30} />
        <Text style={{ color: '#E2E8F0', flex: 1 }} onPress={() => { tap(); openDentist(n.host.slug) }}>Hosted by {n.host.name}</Text>
      </View>
      {!!n.note && <Text style={{ color: '#CBD5E1' }}>{n.note}</Text>}
      <Text style={{ color: '#CBD5E1', fontSize: 12.5 }}>{count(n.rsvps + (on && !n.viewerRsvp ? 1 : !on && n.viewerRsvp ? -1 : 0), 'dentist')} joining</Text>
      {n.state === 'upcoming'
        ? <Button label={on ? 'Reminder Set ✓' : 'Remind Me'} kind={on ? 'onDark' : 'teal'} busy={busy} onPress={rsvp} />
        : <Button label={n.state === 'live' ? 'Join the Discussion' : 'Read the Discussion'} kind="teal" onPress={() => openCase(n.caseId)} />}
      {n.state === 'upcoming' && <Text style={{ color: '#BFDBFE', fontWeight: '700' }} onPress={() => openCase(n.caseId)}>See the Case</Text>}
    </Card>
  )
}
