// One post (App Home v2, 3 Dec 2026): the full text, photos, the poll, likes
// and every reply, with a reply box. Uses GET /api/app/posts/[id] and the
// website's /api/network-posts/[id]/replies, /like and /vote.
import { useCallback, useEffect, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { TopBar } from '../../components/TopBar'
import { Avatar, Button, Card, Skeleton, tap } from '../../components/ui'
import { SayThanks } from '../../components/SayThanks'
import { MentionText, TaggedBar, useMentions } from '../../components/Tagging'
import { Poll, topicLine } from '../../components/PostCard'
import { PhotoViewer } from '../../components/PhotoViewer'
import { reportOrBlock } from '../../components/ReportBlock'
import { api, send } from '../../lib/api'
import { shareMarkedPhoto } from '../../lib/markedPhoto'
import { webUrl } from '../../lib/config'
import { timeAgo } from '../../lib/format'
import { openDentist } from '../../lib/links'
import { patchFeedPost } from '../../lib/useHome'
import { C } from '../../lib/theme'
import type { PostDetail } from '../../lib/types'

export default function PostView() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [data, setData] = useState<PostDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  // Editing your own reply (7 Dec 2026): its text goes into the box below.
  const [editingId, setEditingId] = useState<string | null>(null)
  const [viewer, setViewer] = useState<number | null>(null)
  // Type @ to tag a colleague (9 Dec 2026).
  const mention = useMentions(reply, setReply)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try { setData(await api<PostDetail>(`/api/app/posts/${id}`)) } catch (e) { setError((e as Error).message) } finally { setLoading(false) }
  }, [id])
  useEffect(() => { load() }, [load])

  async function like() {
    if (!data) return
    if (data.mine) return Alert.alert('Your own post', 'You can’t like your own post.')
    const was = data
    setData({ ...data, liked: !data.liked, likes: data.likes + (data.liked ? -1 : 1) })
    try {
      const r = await send<{ liked: boolean; like_count: number }>(`/api/network-posts/${data.id}/like`)
      setData(d => d && { ...d, liked: r.liked, likes: r.like_count })
      patchFeedPost(data.id, { liked: r.liked, likes: r.like_count })
    } catch (e) {
      setData(was)
      Alert.alert('Could not like', (e as Error).message)
    }
  }

  async function sendReply() {
    const body = reply.trim()
    if (!data || body.length < 2) return
    setBusy(true)
    if (editingId) {
      try {
        const r = await send<{ body: string }>(`/api/network-post-replies/${editingId}`, { body }, 'PATCH')
        const id = editingId
        setData(d => d && { ...d, replies: d.replies.map(x => (x.id === id ? { ...x, body: r.body, edited: true } : x)) })
        setEditingId(null)
        setReply('')
      } catch (e) {
        Alert.alert('Could not save', (e as Error).message)
      } finally {
        setBusy(false)
      }
      return
    }
    try {
      await send(`/api/network-posts/${data.id}/replies`, { body, tagged_ids: mention.ids() })
      setReply('')
      mention.reset()
      patchFeedPost(data.id, { replyCount: data.replies.length + 1 })
      await load()
    } catch (e) {
      Alert.alert('Could not reply', (e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function removeReply(replyId: string) {
    Alert.alert('Delete your reply?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          try {
            const r = await send<{ replyCount: number }>(`/api/network-post-replies/${replyId}`, undefined, 'DELETE')
            if (editingId === replyId) { setEditingId(null); setReply('') }
            setData(d => d && { ...d, replies: d.replies.filter(x => x.id !== replyId) })
            if (data) patchFeedPost(data.id, { replyCount: r.replyCount })
          } catch (e) { Alert.alert('Could not delete', (e as Error).message) }
        },
      },
    ])
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }} edges={['top', 'bottom']}>
      <TopBar title="Post" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ paddingBottom: 20 }} keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={load} colors={[C.tealDark]} />}>
          {!data ? (
            error ? <Card style={{ margin: 16 }}><Text style={{ color: C.body, fontSize: 15 }}>{error}</Text></Card> : (
              <View style={{ padding: 16, gap: 12 }}>
                <Skeleton style={{ height: 44, width: 200 }} />
                <Skeleton style={{ height: 120 }} />
              </View>
            )
          ) : (
            <>
              <View style={st.post}>
                <Pressable style={st.head} onPress={() => { tap(); openDentist(data.author.slug) }}>
                  <Avatar name={data.author.name} photo={data.author.photo} size={44} />
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Text style={st.name}>{data.author.name}</Text>
                      {data.author.verified && <Ionicons name="checkmark-circle" size={15} color={C.tealDark} />}
                    </View>
                    <Text style={st.meta}>{[data.author.city, timeAgo(data.createdAt)].filter(Boolean).join(' · ')}</Text>
                  </View>
                  {/* Report or block (Apple rule 1.2, 22 Dec 2026). Blocked authors' posts disappear. */}
                  {!data.mine && (
                    <Pressable hitSlop={12} accessibilityLabel="Report or Block" onPress={() => { tap(); reportOrBlock({ kind: 'post', id: data.id, author: data.author, onBlocked: () => router.back() }) }}>
                      <Ionicons name="ellipsis-vertical" size={20} color={C.mute} />
                    </Pressable>
                  )}
                </Pressable>
                {!!topicLine(data) && <Text style={st.topic}>{topicLine(data)}</Text>}
                <MentionText text={data.body} people={data.tags} style={st.body} />
                <TaggedBar tags={data.tags} myTag={data.myTag} byName={data.author.name} what="post" onChanged={load} />
                {data.photos.map((p, i) => (
                  <Pressable key={p} onPress={() => { tap(); setViewer(i) }}>
                    <Image source={p} style={st.photo} contentFit="cover" transition={150} />
                  </Pressable>
                ))}
                {data.poll && <Poll postId={data.id} options={data.poll} counts={data.pollCounts} myVote={data.myVote} mine={data.mine} />}
                <View style={st.acts}>
                  <Pressable style={st.act} onPress={() => { tap(); like() }} accessibilityRole="button">
                    <Ionicons name={data.liked ? 'heart' : 'heart-outline'} size={20} color={data.liked ? C.red : C.body} />
                    <Text style={[st.actText, data.liked && { color: C.red }]}>{data.likes ? data.likes : 'Like'}</Text>
                  </Pressable>
                  <Pressable style={st.act} onPress={() => { tap(); Share.share({ message: `${data.author.name} on dentistIN:\n\n${data.body}\n\nJoin the discussion: ${webUrl('/claim')}` }).catch(() => {}) }} accessibilityRole="button">
                    <Ionicons name="arrow-redo-outline" size={20} color={C.body} />
                    <Text style={st.actText}>Send</Text>
                  </Pressable>
                </View>
              </View>
              <Text style={st.repliesHead}>{data.replies.length ? `${data.replies.length} ${data.replies.length === 1 ? 'reply' : 'replies'}` : 'No replies yet. Be the first.'}</Text>
              {data.replies.map(r => (
                <View key={r.id} style={st.reply}>
                  <Pressable onPress={() => { tap(); openDentist(r.author.slug) }}><Avatar name={r.author.name} photo={r.author.photo} size={34} /></Pressable>
                  <View style={st.bubble}>
                    <Text style={st.replyName}>{r.author.name} <Text style={st.meta}>· {timeAgo(r.createdAt)}{r.edited ? ' · Edited' : ''}</Text></Text>
                    {r.product && <Text style={st.product}>{[r.product.brand, r.product.name].filter(Boolean).join(' ')}</Text>}
                    <MentionText text={r.body} people={r.mentions} style={st.replyBody} />
                    {!r.mine && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <SayThanks replyId={r.id} thanked={r.thankedByMe} style={{ marginTop: 6 }} />
                        <Text style={[st.ownAct, { color: C.mute }]} onPress={() => { tap(); reportOrBlock({ kind: 'post-reply', id: r.id, postId: data.id, author: r.author, onBlocked: load }) }}>Report</Text>
                      </View>
                    )}
                    {r.mine && (
                      <View style={st.ownActs}>
                        <Text style={st.ownAct} onPress={() => { tap(); setEditingId(r.id); setReply(r.body) }}>Edit</Text>
                        <Text style={[st.ownAct, { color: C.mute }]} onPress={() => { tap(); removeReply(r.id) }}>Delete</Text>
                      </View>
                    )}
                  </View>
                </View>
              ))}
            </>
          )}
        </ScrollView>
        {data && editingId && (
          <View style={st.editing}>
            <Text style={st.editingText}>Editing your reply</Text>
            <Pressable hitSlop={10} onPress={() => { setEditingId(null); setReply('') }} accessibilityLabel="Cancel editing"><Ionicons name="close" size={18} color={C.mute} /></Pressable>
          </View>
        )}
        {data && !editingId && mention.list && <View style={{ paddingHorizontal: 12, paddingBottom: 6 }}>{mention.list}</View>}
        {data && (
          <View style={st.box}>
            <TextInput value={reply} onChangeText={setReply} placeholder={editingId ? 'Edit your reply' : 'Write a reply. Type @ to tag'} placeholderTextColor={C.faint} multiline maxLength={1000} style={st.input} />
            <Button label={editingId ? 'Save' : 'Reply'} busy={busy} disabled={reply.trim().length < 2} onPress={sendReply} style={{ minHeight: 44 }} />
          </View>
        )}
      </KeyboardAvoidingView>
      {data && viewer !== null && <PhotoViewer photos={data.photos.map(u => ({ url: u }))} index={viewer} onClose={() => setViewer(null)} onSave={i => shareMarkedPhoto(`post:${data.id}:${i}`)} />}
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  post: { padding: 16, borderBottomWidth: 8, borderBottomColor: C.bg },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 16, fontWeight: '700', color: C.ink },
  meta: { fontSize: 12.5, color: C.mute, fontWeight: '400' },
  topic: { fontSize: 12.5, fontWeight: '700', color: C.tealDark, marginTop: 14 },
  body: { fontSize: 16, color: '#1E293B', lineHeight: 23, marginTop: 4 },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: 12, marginTop: 10, backgroundColor: C.line },
  acts: { flexDirection: 'row', gap: 10, marginTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingTop: 6 },
  act: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 8 },
  actText: { fontSize: 14, fontWeight: '600', color: C.body },
  repliesHead: { fontSize: 14, fontWeight: '700', color: C.body, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 },
  reply: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingVertical: 6 },
  bubble: { flex: 1, backgroundColor: C.bg, borderRadius: 12, borderTopLeftRadius: 2, padding: 10 },
  replyName: { fontSize: 13.5, fontWeight: '700', color: C.ink },
  product: { fontSize: 12.5, fontWeight: '700', color: C.tealDark, marginTop: 2 },
  replyBody: { fontSize: 14.5, color: C.body, lineHeight: 20, marginTop: 2 },
  ownActs: { flexDirection: 'row', gap: 18, marginTop: 6 },
  ownAct: { fontSize: 13, fontWeight: '700', color: C.tealDark, paddingVertical: 4 },
  editing: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingTop: 8, backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  editingText: { flex: 1, fontSize: 13, fontWeight: '600', color: C.mute },
  box: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, backgroundColor: '#fff' },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15.5, color: C.ink },
})
