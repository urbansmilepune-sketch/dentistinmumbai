// One private chat with another dentist (3 Dec 2026). [id] is the chat id,
// or "new" with ?to=<slug> from a Message button (first message starts the
// chat as a request). Checks for new messages every 6 seconds while open.
// No photos here: dentists share one of their cases instead (faces covered,
// consent ticked). Uses /api/messages.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, Button, Card, tap } from '../../components/ui'
import { TopBar, BarIcon } from '../../components/TopBar'
import { showActions } from '../../components/ActionSheet'
import { api, send } from '../../lib/api'
import { openDentist, openLink } from '../../lib/links'
import { C, R } from '../../lib/theme'
import type { DmMessage, DmThread } from '../../lib/types'
import { chatTime as when } from '../../lib/format'

const PHONE_RE = /(?:\+?91[\s-]?)?[6-9]\d{2}[\s-]?\d{3}[\s-]?\d{4}\b|\b\d{10}\b/
const PATIENT_RE = /\bpatient'?s?\s+(?:name|number|phone|mobile|contact|address)\b/i
const REASONS = ['Spam or selling', 'Asking for patient details', 'Rude or harassing', 'Not a real dentist', 'Something else']

// What can change while a chat is open: new, edited or deleted messages.
const msgsKey = (ms: DmMessage[]) => ms.map(m => `${m.id}:${m.deleted ? 'x' : m.edited ? 'e' : ''}:${m.body}`).join('|')

function dayLabel(iso: string): string {
  const d = new Date(iso), now = new Date()
  if (d.toDateString() === now.toDateString()) return 'Today'
  if (d.toDateString() === new Date(now.getTime() - 86400000).toDateString()) return 'Yesterday'
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}

export default function Chat() {
  const params = useLocalSearchParams<{ id: string; to?: string }>()
  const [convId, setConvId] = useState<string | null>(params.id && params.id !== 'new' ? params.id : null)
  const [thread, setThread] = useState<DmThread | null>(null)
  const [claimed, setClaimed] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  // Edit or delete your own message (7 Dec 2026): press and hold it.
  const [editingId, setEditingId] = useState<string | null>(null)
  const list = useRef<FlatList<DmMessage>>(null)

  const load = useCallback(async () => {
    try {
      const url = convId ? `/api/messages/${convId}` : `/api/messages/with/${encodeURIComponent(params.to || '')}`
      const r = await api<{ thread: DmThread; claimed: boolean }>(url)
      setThread(prev => (prev && msgsKey(prev.messages) === msgsKey(r.thread.messages) && prev.otherReadAt === r.thread.otherReadAt && prev.status === r.thread.status ? prev : r.thread))
      setClaimed(r.claimed)
      if (!convId && r.thread.id) setConvId(r.thread.id)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [convId, params.to])
  useEffect(() => {
    load()
    const t = setInterval(load, 6000)
    return () => clearInterval(t)
  }, [load])

  const warn = PHONE_RE.test(draft)
    ? 'Looks like a phone number. Please don’t share patient contact details here.'
    : PATIENT_RE.test(draft) ? 'Please don’t share patient names or contact details. Share a case instead.' : ''

  async function saveEdit() {
    const body = draft.trim()
    if (!editingId || !body || sending) return
    setSending(true)
    try {
      const r = await send<{ message: { id: string; body: string; edited: boolean } }>(`/api/dm-messages/${editingId}`, { body }, 'PATCH')
      tap()
      setThread(t => t && { ...t, messages: t.messages.map(x => (x.id === r.message.id ? { ...x, body: r.message.body, edited: r.message.edited || x.edited } : x)) })
      setEditingId(null)
      setDraft('')
    } catch (e) {
      Alert.alert('Could not save', (e as Error).message)
    } finally {
      setSending(false)
    }
  }

  function msgActions(m: DmMessage) {
    if (!m.mine || m.deleted) return
    tap()
    showActions({
      options: [
        ...(m.case ? [] : [{ text: 'Edit Message', onPress: () => { setEditingId(m.id); setDraft(m.body) } }]),
        { text: 'Delete for Everyone', destructive: true, onPress: () => confirmDelete(m) },
      ],
    })
  }
  function confirmDelete(m: DmMessage) {
    Alert.alert('Delete this message?', `It will be removed for you and ${thread?.other.name || 'them'}. They’ll see “This message was deleted”.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try {
          await send(`/api/dm-messages/${m.id}`, undefined, 'DELETE')
          if (editingId === m.id) { setEditingId(null); setDraft('') }
          setThread(t => t && { ...t, messages: t.messages.map(x => (x.id === m.id ? { ...x, body: '', case: null, deleted: true, edited: false } : x)) })
        } catch (e) { Alert.alert('Could not delete', (e as Error).message) }
      } },
    ])
  }

  async function sendMsg(caseId?: string) {
    if (editingId && !caseId) return saveEdit()
    if (!thread || sending) return
    const body = draft.trim()
    if (!body && !caseId) return
    setSending(true)
    try {
      const r = await send<{ conversationId: string; message: DmMessage }>('/api/messages', {
        ...(convId ? { conversationId: convId } : { toSlug: thread.other.slug }), body: caseId ? '' : body, caseId: caseId || null,
      })
      tap()
      if (!caseId) setDraft('')
      setConvId(r.conversationId)
      setThread(t => t && {
        ...t, id: r.conversationId,
        status: t.status === 'new' ? 'request' : t.requestSide === 'incoming' ? 'accepted' : t.status,
        requestSide: t.status === 'new' ? 'outgoing' : t.requestSide === 'incoming' ? null : t.requestSide,
        messages: [...t.messages, r.message],
      })
    } catch (e) {
      Alert.alert('Could not send', (e as Error).message)
    } finally {
      setSending(false)
    }
  }

  async function act(action: 'accept' | 'ignore' | 'mute' | 'unmute') {
    if (!convId) return
    try {
      await send(`/api/messages/${convId}`, { action })
      tap()
      if (action === 'ignore') return router.back()
      setThread(t => t && (action === 'accept' ? { ...t, status: 'accepted', requestSide: null } : { ...t, muted: action === 'mute' }))
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
  }

  function report() {
    if (!thread || !convId) return
    const name = thread.other.name
    showActions({
      title: 'Report this chat',
      message: `${name} won’t be told. Their last 5 messages go to the dentistIN team, who review it within a day.`,
      options: REASONS.map(reason => ({
        text: reason,
        onPress: () => Alert.alert(`Also block ${name}?`, 'They won’t be able to message you, and you won’t see their cases.', [
          { text: 'Report Only', onPress: () => doReport(reason, false) },
          { text: 'Report and Block', style: 'destructive', onPress: () => doReport(reason, true) },
        ]),
      })),
    })
  }
  async function doReport(reason: string, block: boolean) {
    try {
      await send(`/api/messages/${convId}/report`, { reason, block })
      Alert.alert('Thanks for reporting', block ? 'Reported and blocked.' : 'Our team will review it within a day.')
      if (block) router.back()
    } catch (e) { Alert.alert('Could not send the report', (e as Error).message) }
  }
  function block() {
    if (!thread) return
    Alert.alert(`Block ${thread.other.name}?`, 'They won’t be able to message you, and you won’t see their cases or replies. They won’t be told.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: async () => {
        try { await send('/api/dentist-blocks', { dentistId: thread.other.id }); router.back() }
        catch (e) { Alert.alert('Could not block', (e as Error).message) }
      } },
    ])
  }
  function menu() {
    if (!thread) return
    showActions({
      title: thread.other.name,
      options: [
        { text: 'Profile', onPress: () => openDentist(thread.other.slug) },
        ...(convId ? [{ text: thread.muted ? 'Turn alerts on for this chat' : 'Mute this chat', onPress: () => act(thread.muted ? 'unmute' : 'mute') }] : []),
        ...(convId ? [{ text: `Report ${thread.other.name}`, destructive: true, onPress: report }] : []),
        { text: `Block ${thread.other.name}`, destructive: true, onPress: block },
      ],
    })
  }
  async function shareCase() {
    try {
      const r = await api<{ cases: Array<{ id: string; title: string; status: string }> }>('/api/messages/cases')
      if (!r.cases.length) return Alert.alert('No cases yet', 'Post a case first. Photos stay inside the case, with faces covered.')
      showActions({
        title: 'Share One of Your Cases',
        message: 'Photos stay inside the case, with faces covered and consent ticked.',
        options: r.cases.map(c => ({ text: c.status === 'pending' ? `${c.title} (in review)` : c.title, onPress: () => sendMsg(c.id) })),
      })
    } catch (e) { Alert.alert('Could not load your cases', (e as Error).message) }
  }

  if (error && !thread) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
        <TopBar title="Messages" />
        <Card style={{ margin: 12, gap: 10 }}>
          <Text style={{ color: C.body, fontSize: 14.5 }}>{error}</Text>
          <Button label="Try Again" kind="ghost" onPress={load} />
        </Card>
      </SafeAreaView>
    )
  }

  const o = thread?.other
  const incoming = thread?.requestSide === 'incoming'
  const lastMine = thread ? [...thread.messages].reverse().find(m => m.mine) : undefined
  const seen = !!(lastMine && thread?.otherReadAt && thread.otherReadAt >= lastMine.at)

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar title={o?.name || 'Messages'} right={o ? <BarIcon name="ellipsis-vertical" label="Chat Options" onPress={menu} /> : undefined} />
      <View style={st.privacy}><Text style={st.privacyText}>Private chat. Don’t share patient names, phone numbers or faces.</Text></View>
      {thread?.job ? (
        <Pressable style={st.job} onPress={() => openLink(thread.job!.href)} accessibilityLabel={`Job: ${thread.job.title}`}>
          <Ionicons name="briefcase-outline" size={18} color="#15803D" />
          <View style={{ flex: 1 }}>
            <Text style={st.jobTitle} numberOfLines={1}>{thread.job.title} · {thread.job.clinic}</Text>
            <Text style={st.jobSub} numberOfLines={1}>{thread.job.open ? thread.job.pay : 'Position closed'}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={C.faint} />
        </Pressable>
      ) : null}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 0}>
        <FlatList
          ref={list}
          data={thread?.messages ?? []}
          keyExtractor={m => m.id}
          contentContainerStyle={{ padding: 12, gap: 8, flexGrow: 1, justifyContent: 'flex-end' }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
          ListHeaderComponent={thread && o ? (
            <View style={{ gap: 10, marginBottom: 6 }}>
              <Pressable style={st.who} onPress={() => openDentist(o.slug)}>
                <Avatar name={o.name} photo={o.photo} size={56} />
                <Text style={st.whoName}>{o.name}{o.verified ? '  ✓' : ''}</Text>
                {!!o.line && <Text style={st.whoLine}>{o.line}</Text>}
              </Pressable>
              {thread.status === 'new' && thread.invite?.needed ? (
                <Card style={{ backgroundColor: '#EAF6FF', borderColor: '#B9DDF6' }}>
                  <Text style={{ fontWeight: '700', color: '#084A7C', fontSize: 14.5 }}>{o.name} isn’t on dentistIN yet</Text>
                  <Text style={{ color: '#084A7C', fontSize: 13.5, marginTop: 4, lineHeight: 19 }}>
                    We’ll send your message as a WhatsApp invite. They read it after claiming their free profile. {thread.invite.left > 0 ? `You can invite ${thread.invite.left} more today.` : 'You’ve used today’s 3 invites.'}
                  </Text>
                </Card>
              ) : thread.status === 'new' ? (
                <Text style={st.note}>Your first message arrives as a request {o.name} can accept.</Text>
              ) : null}
            </View>
          ) : null}
          renderItem={({ item: m, index }) => {
            const prev = thread!.messages[index - 1]
            const newDay = !prev || new Date(prev.at).toDateString() !== new Date(m.at).toDateString()
            return (
              <View style={{ gap: 8 }}>
                {newDay ? <Text style={st.day}>{dayLabel(m.at)}</Text> : null}
                {m.deleted ? (
                  <View style={[st.bubble, st.deleted, m.mine ? { alignSelf: 'flex-end' } : { alignSelf: 'flex-start' }]}>
                    <Text style={st.deletedText}>This message was deleted</Text>
                    <Text style={st.bTime}>{when(m.at)}</Text>
                  </View>
                ) : m.case ? (
                  <Pressable onPress={() => openLink(m.case!.href)} onLongPress={m.mine ? () => msgActions(m) : undefined} style={[st.caseCard, m.mine ? { alignSelf: 'flex-end' } : { alignSelf: 'flex-start' }]}>
                    {m.case.photo ? <Image source={{ uri: m.case.photo }} style={{ width: '100%', height: 110 }} /> : null}
                    <View style={{ padding: 10 }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: C.tealDark }}>Shared a Case</Text>
                      <Text style={{ fontSize: 14, color: C.ink }} numberOfLines={2}>{m.case.title}</Text>
                      <Text style={st.bTime}>{when(m.at)}</Text>
                    </View>
                  </Pressable>
                ) : (
                  <Pressable onLongPress={m.mine ? () => msgActions(m) : undefined} delayLongPress={350} style={[st.bubble, m.mine ? st.mine : st.theirs]}
                    accessibilityHint={m.mine ? 'Press and hold to edit or delete' : undefined}>
                    <Text style={[st.bText, m.mine && { color: '#fff' }]}>{m.body}</Text>
                    <Text style={[st.bTime, m.mine && { color: 'rgba(255,255,255,0.75)' }]}>{m.edited ? 'Edited · ' : ''}{when(m.at)}{m === lastMine && seen ? ' · Seen' : ''}</Text>
                  </Pressable>
                )}
              </View>
            )
          }}
          ListFooterComponent={thread?.requestSide === 'outgoing' && thread.messages.length ? (
            <Text style={st.note}>Sent as a request. You can send up to 5 messages before they reply.</Text>
          ) : null}
        />
        <View style={st.footer}>
          {!thread ? null : thread.blockedReason ? (
            <Text style={st.note}>{thread.blockedReason}</Text>
          ) : incoming ? (
            <View style={{ gap: 8 }}>
              <Text style={st.note}>Accept to reply. {o?.name} won’t know you’ve seen this until you do.</Text>
              <Button label="Accept" onPress={() => act('accept')} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button label="Ignore" kind="ghost" style={{ flex: 1 }} onPress={() => act('ignore')} />
                <Button label="Block or Report" kind="ghost" style={{ flex: 1 }} onPress={menu} />
              </View>
            </View>
          ) : !claimed ? (
            <View style={{ gap: 8 }}>
              <Text style={st.note}>Claim your free dentistIN India profile to reply. It takes a minute.</Text>
              <Button label="Claim My Profile" onPress={() => router.push('/claim')} />
            </View>
          ) : thread.status === 'new' && thread.invite?.needed && thread.invite.left <= 0 ? null : (
            <View style={{ gap: 6 }}>
              {warn ? <Text style={st.warn}>{warn}</Text> : null}
              {editingId ? (
                <View style={st.editing}>
                  <Text style={st.editingText}>Editing Message</Text>
                  <Pressable hitSlop={10} onPress={() => { setEditingId(null); setDraft('') }} accessibilityLabel="Cancel editing"><Ionicons name="close" size={18} color={C.mute} /></Pressable>
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                {editingId ? null : (
                  <Pressable onPress={() => { tap(); shareCase() }} style={st.round} accessibilityLabel="Share one of your cases" hitSlop={6}>
                    <Ionicons name="add" size={24} color={C.ink} />
                  </Pressable>
                )}
                <TextInput value={draft} onChangeText={t => setDraft(t.slice(0, 2000))} placeholder="Message…" placeholderTextColor={C.faint} multiline style={st.input} />
                <Pressable onPress={() => sendMsg()} disabled={sending || !draft.trim()} style={[st.round, { backgroundColor: draft.trim() ? C.tealDark : '#CBD5E1', borderWidth: 0 }]} accessibilityLabel={editingId ? 'Save' : 'Send'}>
                  <Ionicons name={editingId ? 'checkmark' : 'send'} size={18} color="#fff" />
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  job: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F0FDF4', paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#BBF7D0' },
  jobTitle: { fontSize: 14, fontWeight: '700', color: C.ink },
  jobSub: { fontSize: 12.5, color: '#15803D', fontWeight: '600' },
  privacy: { backgroundColor: C.amberSoft, paddingVertical: 6, paddingHorizontal: 12 },
  privacyText: { color: C.amberInk, fontSize: 12.5, textAlign: 'center' },
  who: { alignItems: 'center', gap: 4, paddingVertical: 8 },
  whoName: { fontSize: 17, fontWeight: '800', color: C.ink, marginTop: 4 },
  whoLine: { fontSize: 13, color: C.mute },
  note: { fontSize: 13, color: C.mute, textAlign: 'center', lineHeight: 18 },
  day: { alignSelf: 'center', fontSize: 11.5, color: C.mute, backgroundColor: C.line, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 2, overflow: 'hidden' },
  bubble: { maxWidth: '80%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 },
  mine: { alignSelf: 'flex-end', backgroundColor: C.tealDark, borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderBottomLeftRadius: 4 },
  deleted: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderStyle: 'dashed' },
  deletedText: { fontSize: 14, color: C.faint, fontStyle: 'italic' },
  editing: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#EFF6FF', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  editingText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#1E3A8A' },
  bText: { fontSize: 15, color: C.ink, lineHeight: 21 },
  bTime: { fontSize: 10.5, color: C.faint, textAlign: 'right', marginTop: 2 },
  caseCard: { width: '78%', backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: R.card, overflow: 'hidden' },
  footer: { backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, padding: 10 },
  warn: { backgroundColor: C.amberSoft, color: C.amberInk, fontSize: 12.5, borderRadius: 10, padding: 8, overflow: 'hidden' },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line, backgroundColor: '#fff' },
  input: { flex: 1, minHeight: 44, maxHeight: 130, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 22, paddingHorizontal: 14, paddingTop: 11, paddingBottom: 11, fontSize: 16, color: C.ink },
})
