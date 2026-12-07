// One community post with its replies (7 Dec 2026, same as
// dentistinindia.in/c/<slug>/p/<id>): reply, vote, mark a reply helpful
// (author of a question), report, and admin actions.
import { useState } from 'react'
import { Alert, Text, TextInput, View } from 'react-native'
import { useLocalSearchParams, router } from 'expo-router'
import { Image } from 'expo-image'
import { Avatar, Button, Card, tap } from '../../components/ui'
import { Screen, t, useLoad } from '../../components/Screen'
import { send } from '../../lib/api'
import { openDentist } from '../../lib/links'
import { timeAgo } from '../../lib/format'
import { C } from '../../lib/theme'
import type { CPost } from '../community/[slug]'

interface Reply { id: string; body: string; author: { name: string; slug: string; photo: string | null }; mine: boolean; at: string; helpful: boolean; hidden: boolean; edited?: boolean }
interface Data { community: { id: string; slug: string; name: string }; role: string | null; manager: boolean; post: CPost; replies: Reply[] }

export default function CommunityPostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const load = useLoad<Data>(`/api/app/community-posts/${encodeURIComponent(id)}`)
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  // Editing your own reply (7 Dec 2026): its text goes into the box below.
  const [editingId, setEditingId] = useState<string | null>(null)
  const err = (e: unknown) => Alert.alert('Could not save', (e as Error).message)
  async function sendReply() {
    setBusy(true)
    try {
      if (editingId) await send(`/api/community-replies/${editingId}`, { body: reply }, 'PATCH')
      else await send(`/api/community-posts/${id}/replies`, { body: reply })
      setReply(''); setEditingId(null); load.reload()
    }
    catch (e) { err(e) } finally { setBusy(false) }
  }
  function removeReply(replyId: string) {
    Alert.alert('Delete this reply?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => send(`/api/community-replies/${replyId}`, undefined, 'DELETE').then(() => { if (editingId === replyId) { setEditingId(null); setReply('') } load.reload() }, err) },
    ])
  }
  const vote = (option: number) => send(`/api/community-posts/${id}/vote`, { option }).then(load.reload, err)
  const helpful = (replyId: string, on: boolean) => send(`/api/community-posts/${id}/helpful`, { replyId, helpful: on }).then(load.reload, err)
  const patch = (action: string) => send(`/api/community-posts/${id}`, { action }, 'PATCH').then(() => action === 'delete' ? router.back() : load.reload(), err)
  function report(replyId?: string) {
    Alert.alert('Report this?', 'The admin will check it.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Report', style: 'destructive', onPress: () => send(`/api/community-posts/${id}/report`, { reason: 'Reported from the app', replyId }).then(() => Alert.alert('Thanks', 'We have told the admin.'), err) },
    ])
  }
  function more() {
    const d = load.data!
    const p = d.post
    const opts: Array<{ text: string; onPress: () => void; style?: 'destructive' }> = []
    if (p.mine && p.kind === 'question') opts.push({ text: p.solved ? 'Mark Unsolved' : 'Mark Solved', onPress: () => patch(p.solved ? 'unsolve' : 'solve') })
    if (d.manager) opts.push({ text: p.pinned ? 'Unpin' : 'Pin', onPress: () => patch(p.pinned ? 'unpin' : 'pin') })
    if (d.manager && p.hidden) opts.push({ text: 'Show Again', onPress: () => patch('restore') })
    if (p.mine || d.manager) opts.push({ text: 'Delete', style: 'destructive', onPress: () => patch('delete') })
    if (!p.mine) opts.push({ text: 'Report', style: 'destructive', onPress: () => report() })
    Alert.alert('Post', undefined, [...opts, { text: 'Cancel', onPress: () => {} }])
  }
  return (
    <Screen title={load.data?.community.name ?? 'Post'} load={load} right={load.data ? <Text style={[t.link, { paddingHorizontal: 8 }]} onPress={more}>•••</Text> : undefined}>{() => {
      const { post: p, replies } = load.data!
      return (
        <>
          <Card style={{ gap: 8 }}>
            <View style={t.row}>
              <Avatar name={p.author.name} photo={p.author.photo} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={t.name} onPress={() => { tap(); openDentist(p.author.slug) }}>{p.author.name}</Text>
                <Text style={t.small}>{p.kindLabel} · {timeAgo(p.at)}{p.solved ? ' · Solved ✓' : ''}</Text>
              </View>
            </View>
            {!!p.title && <Text style={[t.h, { fontSize: 17 }]}>{p.title}</Text>}
            <Text style={t.body} selectable>{p.body}</Text>
            {p.photos.map(u => <Image key={u} source={u} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12, backgroundColor: C.line }} contentFit="cover" />)}
            {p.event && <Text style={t.sub}>📅 {new Date(p.event.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}{p.event.place ? ` · ${p.event.place}` : ''}</Text>}
            {p.poll && p.poll.options.map((o, n) => {
              const pct = p.poll!.total ? Math.round(p.poll!.counts[n] / p.poll!.total * 100) : 0
              const mine = p.poll!.myVote === n
              return (
                <Text key={n} onPress={() => { tap(); vote(n) }} style={{ borderWidth: 1, borderColor: mine ? C.teal : C.line, borderRadius: 10, padding: 10, color: C.ink, fontWeight: mine ? '800' : '500' }}>
                  {o}{p.poll!.myVote !== null ? `   ${pct}%` : ''}
                </Text>
              )
            })}
          </Card>
          <Text style={t.h}>{replies.length} Repl{replies.length === 1 ? 'y' : 'ies'}</Text>
          {replies.map(r => (
            <Card key={r.id} style={{ gap: 6, opacity: r.hidden ? 0.6 : 1, borderColor: r.helpful ? C.teal : C.line }}>
              <View style={t.row}>
                <Avatar name={r.author.name} photo={r.author.photo} size={28} />
                <Text style={[t.small, { flex: 1 }]} numberOfLines={1}><Text style={t.name} onPress={() => { tap(); openDentist(r.author.slug) }}>{r.author.name}</Text> · {timeAgo(r.at)}{r.edited ? ' · Edited' : ''}</Text>
                {r.helpful && <Text style={t.pill}>Helpful</Text>}
              </View>
              <Text style={t.body} selectable>{r.body}</Text>
              <View style={[t.row, { gap: 16 }]}>
                {p.mine && !r.mine && <Text style={t.link} onPress={() => helpful(r.id, !r.helpful)}>{r.helpful ? 'Not Helpful' : 'Mark Helpful'}</Text>}
                {r.mine && <Text style={t.link} onPress={() => { tap(); setEditingId(r.id); setReply(r.body) }}>Edit</Text>}
                {(r.mine || load.data!.manager) && <Text style={[t.link, { color: C.mute }]} onPress={() => removeReply(r.id)}>Delete</Text>}
                {!r.mine && <Text style={[t.link, { color: C.mute }]} onPress={() => report(r.id)}>Report</Text>}
              </View>
            </Card>
          ))}
          <Card style={{ gap: 8 }}>
            {editingId && (
              <View style={t.row}>
                <Text style={[t.small, { flex: 1, fontWeight: '700' }]}>Editing your reply</Text>
                <Text style={[t.link, { color: C.mute }]} onPress={() => { setEditingId(null); setReply('') }}>Cancel</Text>
              </View>
            )}
            <TextInput value={reply} onChangeText={setReply} placeholder={editingId ? 'Edit your reply' : 'Write a reply'} placeholderTextColor={C.faint} multiline maxLength={2000} style={[t.input, { minHeight: 70, textAlignVertical: 'top' }]} />
            <Button label={editingId ? 'Save' : 'Reply'} busy={busy} disabled={reply.trim().length < 2} onPress={sendReply} />
          </Card>
        </>
      )
    }}</Screen>
  )
}
