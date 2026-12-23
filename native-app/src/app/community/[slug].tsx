// One community (7 Dec 2026, same as dentistinindia.in/c/<slug>): join or
// leave, the feed by tab, a simple composer (post, question, poll) and the
// member list. Cases with photos, and events (admin and moderators), too.
import { useState } from 'react'
import { Alert, Pressable, Share, Switch, Text, TextInput, View } from 'react-native'
import { Image } from 'expo-image'
import { router, useLocalSearchParams } from 'expo-router'
import { Avatar, Button, Card, Chip, tap } from '../../components/ui'
import { Screen, t, useLoad } from '../../components/Screen'
import { api, send } from '../../lib/api'
import { pickPhoto } from '../../lib/photo'
import { DateField, toIso } from '../../components/DateField'
import { openDentist } from '../../lib/links'
import { timeAgo, count } from '../../lib/format'
import { C } from '../../lib/theme'

interface Person { id: string; name: string; slug: string; photo: string | null; line: string }
export interface CPost {
  id: string; kind: string; kindLabel: string; title: string | null; body: string; photos: string[]; tags: string[]
  author: Person; mine: boolean; at: string; replies: number; helpful: number; solved: boolean; pinned: boolean
  poll: { options: string[]; counts: number[]; total: number; myVote: number | null } | null
  event: { at: string; place: string | null } | null; hidden: boolean
}
interface Data {
  id: string; slug: string; name: string; about: string | null; rules: string | null; kindLabel: string; privacy: string; privacyLabel: string
  place: string | null; members: number; founder: string; role: string | null; manager: boolean; code: string | null
  invite: { url: string; text: string } | null
  latest?: Array<{ id: string; kind: string; title: string | null; reply_count: number }>
  tab?: string; posts: CPost[]; memberList: Array<Person & { role?: string }>
}

const TABS = [{ key: 'posts', label: 'Posts' }, { key: 'library', label: 'Library' }, { key: 'events', label: 'Events' }, { key: 'members', label: 'Members' }]
const openCPost = (id: string) => { tap(); router.push({ pathname: '/community-post/[id]', params: { id } }) }

export default function CommunityScreen() {
  const { slug, i } = useLocalSearchParams<{ slug: string; i?: string }>()
  const [tab, setTab] = useState('posts')
  const load = useLoad<Data>(`/api/app/communities/${encodeURIComponent(slug)}?tab=${tab}${i ? `&i=${encodeURIComponent(i)}` : ''}`)
  const member = (r: string | null) => r === 'admin' || r === 'moderator' || r === 'member'
  async function join() {
    try {
      const r = await send<{ state?: string }>(`/api/communities/${load.data!.id}/join`, { code: load.data!.code })
      if (r.state === 'pending') Alert.alert('Request sent', 'The admin will approve you soon.')
      load.reload()
    } catch (e) { Alert.alert('Could not join', (e as Error).message) }
  }
  function leave() {
    Alert.alert('Leave this community?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: () => send(`/api/communities/${load.data!.id}/leave`, {}).then(load.reload, e => Alert.alert('Could not leave', (e as Error).message)) }])
  }
  return (
    <Screen title={load.data?.name ?? 'Community'} load={load}>{() => {
      const d = load.data!
      const isMember = member(d.role)
      return (
        <>
          <Card style={{ gap: 6 }}>
            <Text style={[t.h, { fontSize: 18 }]}>{d.name}</Text>
            <Text style={t.small}>{[d.kindLabel, d.place, d.privacyLabel, count(d.members, 'member')].filter(Boolean).join(' · ')}</Text>
            {!!d.about && <Text style={t.body}>{d.about}</Text>}
            <Text style={t.small}>Started by {d.founder}</Text>
            {!isMember && !!d.rules && <Text style={t.sub}>Rules: {d.rules}</Text>}
            {isMember ? (
              <View style={[t.row, { gap: 16, marginTop: 4 }]}>
                {d.invite && <Text style={t.link} onPress={() => Share.share({ message: d.invite!.text }).catch(() => {})}>Invite Dentists</Text>}
                {d.manager && <Text style={t.link} onPress={() => router.push({ pathname: '/community-manage/[slug]', params: { slug: d.slug } })}>Manage</Text>}
                {d.role !== 'admin' && <Text style={[t.link, { color: C.mute }]} onPress={leave}>Leave</Text>}
              </View>
            ) : d.role === 'pending'
              ? <Text style={t.link}>Request sent. Waiting for the admin.</Text>
              : <Button label={d.privacy === 'open' || d.code ? 'Join' : 'Ask to Join'} onPress={join} />}
          </Card>
          {!isMember ? (
            (d.latest ?? []).map(p => (
              <Card key={p.id} style={{ gap: 2 }}><Text style={t.small}>{p.kind}</Text><Text style={t.name}>{p.title ?? 'Post'}</Text><Text style={t.small}>{count(p.reply_count, 'reply', 'replies')}</Text></Card>
            ))
          ) : (
            <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{TABS.map(x => <Chip key={x.key} label={x.label} on={tab === x.key} onPress={() => setTab(x.key)} />)}</View>
              {tab === 'posts' && <Composer id={d.id} manager={d.manager} reload={load.reload} />}
              {tab === 'members'
                ? d.memberList.map(p => (
                  <Card key={p.id} style={[t.row, { paddingVertical: 10 }]}>
                    <Avatar name={p.name} photo={p.photo} size={34} />
                    <View style={{ flex: 1 }}><Text style={t.name} onPress={() => { tap(); openDentist(p.slug) }}>{p.name}</Text><Text style={t.small} numberOfLines={1}>{p.line}</Text></View>
                    {p.role && p.role !== 'member' && <Text style={t.pill}>{p.role === 'admin' ? 'Admin' : 'Moderator'}</Text>}
                  </Card>
                ))
                : d.posts.length === 0 ? <Text style={t.sub}>Nothing here yet.</Text> : d.posts.map(p => <PostRow key={p.id} p={p} />)}
            </>
          )}
        </>
      )
    }}</Screen>
  )
}

function PostRow({ p }: { p: CPost }) {
  return (
    <Card style={{ gap: 6, opacity: p.hidden ? 0.6 : 1 }}>
      <View style={t.row}>
        <Avatar name={p.author.name} photo={p.author.photo} size={30} />
        <Text style={[t.small, { flex: 1 }]} numberOfLines={1}>{p.author.name} · {timeAgo(p.at)}</Text>
        <Text style={t.pill}>{p.pinned ? '📌 ' : ''}{p.kindLabel}{p.solved ? ' ✓' : ''}</Text>
      </View>
      {!!p.title && <Text style={t.name} onPress={() => openCPost(p.id)}>{p.title}</Text>}
      <Text style={t.body} numberOfLines={4} onPress={() => openCPost(p.id)}>{p.body}</Text>
      {p.event && <Text style={t.small}>📅 {new Date(p.event.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}{p.event.place ? ` · ${p.event.place}` : ''}</Text>}
      {p.poll && <Text style={t.small}>Poll · {p.poll.total} vote{p.poll.total === 1 ? '' : 's'}</Text>}
      <Text style={t.link} onPress={() => openCPost(p.id)}>{p.replies ? `${p.replies} repl${p.replies === 1 ? 'y' : 'ies'}` : 'Reply'}</Text>
    </Card>
  )
}

function Composer({ id, manager, reload }: { id: string; manager: boolean; reload: () => void }) {
  type K = 'post' | 'case' | 'question' | 'poll' | 'event'
  const [kind, setKind] = useState<K>('post')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [opts, setOpts] = useState(['', ''])
  const [photos, setPhotos] = useState<string[]>([])
  const [consent, setConsent] = useState(false)
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [place, setPlace] = useState('')
  const [uploading, setUploading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  async function addPhoto(from: 'camera' | 'library') {
    try {
      const uri = await pickPhoto(from)
      if (!uri) return
      setUploading(true)
      const form = new FormData()
      form.append('file', { uri, name: 'photo.jpg', type: 'image/jpeg' } as unknown as Blob)
      form.append('kind', 'before')
      const r = await api<{ url: string }>('/api/cases/upload-photo', { method: 'POST', body: form })
      setPhotos(p => [...p, r.url].slice(0, 4))
    } catch (e) { Alert.alert('Could not add the photo', (e as Error).message) }
    finally { setUploading(false) }
  }
  function eventAt(): string | null {
    const iso = toIso(date)
    const m = /^(\d{1,2})[:.](\d{2})\s*(am|pm)?$/i.exec(time.trim())
    if (!iso || !m) return null
    let h = Number(m[1]); const min = Number(m[2])
    if (m[3]) { const pm = m[3].toLowerCase() === 'pm'; if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12 }
    if (h > 23 || min > 59) return null
    return new Date(`${iso}T${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}:00+05:30`).toISOString()
  }
  async function post() {
    setBusy(true)
    try {
      await send(`/api/communities/${id}/posts`, {
        kind, title, body,
        photos: kind === 'case' ? photos : [], consent: kind === 'case' && photos.length > 0 ? consent : false,
        poll: kind === 'poll' ? opts.map(o => o.trim()).filter(Boolean) : null,
        eventAt: kind === 'event' ? eventAt() : null, eventPlace: kind === 'event' ? place : null,
      })
      setTitle(''); setBody(''); setOpts(['', '']); setPhotos([]); setConsent(false); setDate(''); setTime(''); setPlace(''); setOpen(false); reload()
    } catch (e) { Alert.alert('Could not post', (e as Error).message) }
    finally { setBusy(false) }
  }
  if (!open) return <Button label="Write a Post" kind="ghost" onPress={() => setOpen(true)} />
  const kinds: Array<[K, string]> = [['post', 'Post'], ['case', 'Case'], ['question', 'Question'], ['poll', 'Poll'], ...(manager ? [['event', 'Event'] as [K, string]] : [])]
  const needsTitle = kind === 'case' || kind === 'question' || kind === 'event' || kind === 'poll'
  const ok = body.trim().length >= 10 && (!needsTitle || kind === 'poll' || title.trim().length > 0)
    && (kind !== 'poll' || opts.filter(o => o.trim()).length >= 2)
    && (kind !== 'case' || photos.length === 0 || consent)
    && (kind !== 'event' || !!eventAt())
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {kinds.map(([k, l]) => <Chip key={k} label={l} on={kind === k} onPress={() => setKind(k)} />)}
      </View>
      {needsTitle && <TextInput value={title} onChangeText={setTitle} placeholder={kind === 'poll' ? 'Poll question' : kind === 'event' ? 'Event title' : 'Short title'} placeholderTextColor={C.faint} maxLength={120} style={t.input} />}
      <TextInput value={body} onChangeText={setBody} placeholder={kind === 'case' ? 'Case details: history, findings, treatment, your question' : 'Write here (no patient names or numbers)'} placeholderTextColor={C.faint} multiline maxLength={3000} style={[t.input, { minHeight: 90, textAlignVertical: 'top' }]} />
      {kind === 'poll' && opts.map((o, n) => (
        <TextInput key={n} value={o} onChangeText={v => setOpts(x => x.map((y, j) => j === n ? v : y))} placeholder={`Choice ${n + 1}`} placeholderTextColor={C.faint} maxLength={60} style={t.input} />
      ))}
      {kind === 'poll' && opts.length < 4 && <Text style={t.link} onPress={() => setOpts(x => [...x, ''])}>+ Add a Choice</Text>}
      {kind === 'case' && (
        <>
          {photos.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {photos.map(u => (
                <Pressable key={u} onPress={() => setPhotos(p => p.filter(x => x !== u))} accessibilityLabel="Remove photo">
                  <Image source={u} style={{ width: 72, height: 72, borderRadius: 10, backgroundColor: C.line }} contentFit="cover" />
                </Pressable>
              ))}
            </View>
          )}
          {photos.length < 4 && (
            <View style={[t.row, { gap: 10 }]}>
              <Button label="Camera" kind="ghost" busy={uploading} style={{ flex: 1 }} onPress={() => addPhoto('camera')} />
              <Button label="Gallery" kind="ghost" busy={uploading} style={{ flex: 1 }} onPress={() => addPhoto('library')} />
            </View>
          )}
          {photos.length > 0 && (
            <View style={[t.row, { justifyContent: 'space-between' }]}>
              <Text style={[t.sub, { flex: 1 }]}>The patient agreed to share these photos. No face or name is visible.</Text>
              <Switch value={consent} onValueChange={setConsent} trackColor={{ true: C.teal }} />
            </View>
          )}
        </>
      )}
      {kind === 'event' && (
        <>
          <DateField label="Date" value={date} onChange={setDate} />
          <TextInput value={time} onChangeText={setTime} placeholder="Time, e.g. 7:30 pm" placeholderTextColor={C.faint} maxLength={10} style={t.input} />
          <TextInput value={place} onChangeText={setPlace} placeholder="Place or online link (optional)" placeholderTextColor={C.faint} maxLength={120} style={t.input} />
        </>
      )}
      <View style={[t.row, { gap: 10 }]}>
        <Button label="Cancel" kind="light" onPress={() => setOpen(false)} style={{ flex: 1 }} />
        <Button label="Post" busy={busy} disabled={!ok || uploading} onPress={post} style={{ flex: 1 }} />
      </View>
    </Card>
  )
}
