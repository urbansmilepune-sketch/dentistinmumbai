// Manage a community (7 Dec 2026, same as dentistinindia.in/c/<slug>/manage):
// invite link, join requests, reports, members and roles, and (admin) the
// community's details.
import { useState } from 'react'
import { Alert, Share, Text, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { Avatar, Button, Card, Chip, tap } from '../../components/ui'
import { Screen, t, useLoad } from '../../components/Screen'
import { CommunityForm, type Choice, type CommunityDetails } from '../../components/CommunityForm'
import { send } from '../../lib/api'
import { openDentist } from '../../lib/links'
import { timeAgo } from '../../lib/format'
import { C } from '../../lib/theme'

interface Person { id: string; name: string; slug: string; photo: string | null; line: string; role: string; joinedAt: string; viaLink: boolean }
interface Report { id: string; kind: 'post' | 'reply'; targetId: string; text: string; author: { name: string }; reasons: string[]; count: number; hidden: boolean; oldestAt: string }
interface Data {
  id: string; slug: string; name: string; myRole: string; meId: string; members: number
  invite: { url: string; text: string }; stats: { viaLink: number; newTodentistIN: number }
  pending: Person[]; reports: Report[]; memberList: Person[]
  details: CommunityDetails & { city: string | null }; kinds: Choice[]; privacy: Choice[]
}

export default function ManageCommunityScreen() {
  const { slug, fresh } = useLocalSearchParams<{ slug: string; fresh?: string }>()
  const load = useLoad<Data>(`/api/app/communities/${encodeURIComponent(slug)}/manage`)
  const [tab, setTab] = useState<'requests' | 'reports' | 'members' | 'details'>('requests')
  const err = (e: unknown) => Alert.alert('Could not save', (e as Error).message)
  const member = (dentistId: string, action: string) => send(`/api/communities/${load.data!.id}/members`, { dentistId, action }).then(load.reload, err)
  const report = (r: Report, decision: string) => send(`/api/communities/${load.data!.id}/reports`, { kind: r.kind, targetId: r.targetId, decision }).then(load.reload, err)
  return (
    <Screen title="Manage Community" load={load}>{() => {
      const d = load.data!
      const admin = d.myRole === 'admin'
      return (
        <>
          {fresh === '1' && (
            <View style={t.note}><Text style={t.noteText}><Text style={{ fontWeight: '800' }}>{d.name} is ready.</Text> Share the invite link in your WhatsApp group so members can move over, then post the first case or question.</Text></View>
          )}
          <Card style={{ gap: 8 }}>
            <Text style={t.h}>{d.name}</Text>
            <Text style={t.small}>You are {admin ? 'the admin' : 'a moderator'} · {d.members} member{d.members === 1 ? '' : 's'} · {d.stats.viaLink} joined by your link</Text>
            <Button label="Share Invite Link" kind="teal" onPress={() => Share.share({ message: d.invite.text }).catch(() => {})} />
          </Card>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label={`Requests (${d.pending.length})`} on={tab === 'requests'} onPress={() => setTab('requests')} />
            <Chip label={`Reports (${d.reports.length})`} on={tab === 'reports'} onPress={() => setTab('reports')} />
            <Chip label="Members" on={tab === 'members'} onPress={() => setTab('members')} />
            {admin && <Chip label="Details" on={tab === 'details'} onPress={() => setTab('details')} />}
          </View>
          {tab === 'requests' && (d.pending.length === 0 ? <Text style={t.sub}>No one is waiting to join.</Text> : d.pending.map(p => (
            <Card key={p.id} style={{ gap: 8 }}>
              <PersonRow p={p} />
              <View style={[t.row, { gap: 10 }]}>
                <Button label="Approve" style={{ flex: 1 }} onPress={() => member(p.id, 'approve')} />
                <Button label="Decline" kind="ghost" style={{ flex: 1 }} onPress={() => member(p.id, 'decline')} />
              </View>
            </Card>
          )))}
          {tab === 'reports' && (d.reports.length === 0 ? <Text style={t.sub}>No reports. All clear.</Text> : d.reports.map(r => (
            <Card key={r.id} style={{ gap: 8 }}>
              <Text style={t.small}>{r.kind === 'post' ? 'Post' : 'Reply'} by {r.author.name} · {r.count} report{r.count === 1 ? '' : 's'} · {timeAgo(r.oldestAt)}{r.hidden ? ' · hidden' : ''}</Text>
              <Text style={t.body} numberOfLines={5}>{r.text}</Text>
              {r.reasons.length > 0 && <Text style={t.small}>Reasons: {r.reasons.join(', ')}</Text>}
              <View style={[t.row, { gap: 8, flexWrap: 'wrap' }]}>
                <Button label="Keep" kind="ghost" onPress={() => report(r, 'keep')} />
                <Button label="Remove" onPress={() => report(r, 'remove')} />
                <Button label="Remove Member" kind="ghost" onPress={() => Alert.alert('Remove this member?', 'Their post goes too.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => report(r, 'remove_member') }])} />
              </View>
            </Card>
          )))}
          {tab === 'members' && d.memberList.map(p => (
            <Card key={p.id} style={{ gap: 6 }}>
              <PersonRow p={p} />
              {p.id !== d.meId && p.role !== 'admin' && (
                <View style={[t.row, { gap: 16 }]}>
                  {admin && <Text style={t.link} onPress={() => member(p.id, p.role === 'moderator' ? 'make_member' : 'make_moderator')}>{p.role === 'moderator' ? 'Make Member' : 'Make Moderator'}</Text>}
                  {admin && <Text style={t.link} onPress={() => Alert.alert(`Make ${p.name} the admin?`, 'You become a moderator.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Make Admin', onPress: () => member(p.id, 'make_admin') }])}>Make Admin</Text>}
                  <Text style={[t.link, { color: C.red }]} onPress={() => Alert.alert(`Remove ${p.name}?`, '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => member(p.id, 'remove') }])}>Remove</Text>
                </View>
              )}
            </Card>
          ))}
          {tab === 'details' && admin && (
            <CommunityForm kinds={d.kinds} privacy={d.privacy} city={d.details.city} communityId={d.id}
              initial={{ name: d.details.name, about: d.details.about, rules: d.details.rules, kind: d.details.kind, privacy: d.details.privacy, college: d.details.college }}
              onDone={() => { Alert.alert('Saved'); load.reload() }} />
          )}
        </>
      )
    }}</Screen>
  )
}

function PersonRow({ p }: { p: Person }) {
  return (
    <View style={t.row}>
      <Avatar name={p.name} photo={p.photo} size={36} />
      <View style={{ flex: 1 }}>
        <Text style={t.name} onPress={() => { tap(); openDentist(p.slug) }}>{p.name}</Text>
        <Text style={t.small} numberOfLines={1}>{[p.role === 'admin' ? 'Admin' : p.role === 'moderator' ? 'Moderator' : null, p.line].filter(Boolean).join(' · ')}</Text>
      </View>
    </View>
  )
}
