// One post on Home (App Home v2, 3 Dec 2026, approved mockup
// app-home-feed/mockup.html): a question or update on any topic, with photos,
// a poll you answer in one tap, likes, replies and a quick Follow. Same calm
// edge-to-edge style as the case cards on Home.
import { memo, useEffect, useState } from 'react'
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, tap } from './ui'
import { timeAgo } from '../lib/format'
import { C } from '../lib/theme'
import { webUrl } from '../lib/config'
import { openDentist } from '../lib/links'
import { send } from '../lib/api'
import { patchFeedPost } from '../lib/useHome'
import type { FeedItem } from '../lib/types'

type PostItem = Extract<FeedItem, { type: 'post' }>

export function topicLine(item: { kind: string; topicLabel?: string | null; productCategoryLabel?: string | null; poll?: string[] | null }): string {
  const bits = [item.topicLabel || (item.productCategoryLabel ? 'Product' : null), item.productCategoryLabel, item.poll ? 'Poll' : item.kind === 'question' ? 'Question' : null]
  return bits.filter(Boolean).join(' · ')
}

/** Poll choices: tap one to vote; then every choice shows its share. */
export function Poll({ postId, options, counts, myVote, mine, onVoted }: {
  postId: string; options: string[]; counts: number[] | null; myVote: number | null; mine?: boolean
  onVoted?: (vote: number, counts: number[]) => void
}) {
  const [vote, setVote] = useState<number | null>(myVote)
  const [n, setN] = useState<number[]>(counts ?? options.map(() => 0))
  const [busy, setBusy] = useState(false)
  useEffect(() => { setVote(myVote); if (counts) setN(counts) }, [myVote, counts])
  const total = n.reduce((a, b) => a + b, 0)
  const show = vote !== null || mine
  async function pick(i: number) {
    if (busy || vote === i) return
    const was = vote, before = n
    const next = [...n]
    if (was !== null) next[was] = Math.max(0, next[was] - 1)
    next[i] += 1
    setVote(i); setN(next); setBusy(true)
    try {
      const r = await send<{ myVote: number; counts: number[] }>(`/api/network-posts/${postId}/vote`, { option: i })
      const c = r.counts.slice(0, options.length)
      setVote(r.myVote); setN(c)
      patchFeedPost(postId, { myVote: r.myVote, pollCounts: c })
      onVoted?.(r.myVote, c)
    } catch (e) {
      setVote(was); setN(before)
      Alert.alert('Could not vote', (e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <View style={{ gap: 7, marginTop: 10 }}>
      {options.map((o, i) => {
        const pct = total ? Math.round((n[i] / total) * 100) : 0
        return (
          <Pressable key={i} onPress={() => { tap(); pick(i) }} accessibilityRole="button" accessibilityLabel={`Vote ${o}`}
            style={[st.opt, vote === i && { borderColor: C.tealDark }]}>
            {show && <View style={[st.fill, { width: `${pct}%` }]} />}
            <Text style={[st.optText, vote === i && { color: C.tealDark, fontWeight: '700' }]} numberOfLines={2}>{o}</Text>
            {show && <Text style={st.pct}>{pct}%</Text>}
          </Pressable>
        )
      })}
      <Text style={st.meta}>{total} {total === 1 ? 'vote' : 'votes'}{vote === null && !mine ? ' · tap to answer' : ''}</Text>
    </View>
  )
}

function PostCardInner({ item, following, onFollow }: { item: PostItem; following?: boolean; onFollow?: (slug: string, id: string) => void }) {
  const a = item.author
  const [liked, setLiked] = useState(!!item.liked)
  const [likes, setLikes] = useState(item.likes ?? 0)
  useEffect(() => { setLiked(!!item.liked); setLikes(item.likes ?? 0) }, [item.liked, item.likes])
  const open = () => { tap(); router.push({ pathname: '/post-view/[id]', params: { id: item.id } }) }
  const photos = item.photos ?? []
  const topReply = item.replies[item.replies.length - 1]

  async function like() {
    if (item.mine) return Alert.alert('Your own post', 'You can’t like your own post.')
    const was = liked, n = likes
    setLiked(!was); setLikes(n + (was ? -1 : 1))
    try {
      const r = await send<{ liked: boolean; like_count: number }>(`/api/network-posts/${item.id}/like`)
      setLiked(r.liked); setLikes(r.like_count)
      patchFeedPost(item.id, { liked: r.liked, likes: r.like_count })
    } catch (e) {
      setLiked(was); setLikes(n)
      Alert.alert('Could not like', (e as Error).message)
    }
  }
  function share() {
    Share.share({ message: `${a.name} on dentistIN:\n\n${item.body}\n\nJoin the discussion: ${webUrl('/claim')}` }).catch(() => {})
  }

  return (
    <Pressable onPress={open} style={st.card} android_ripple={{ color: 'rgba(0,0,0,0.04)' }}>
      <View style={st.head}>
        <Pressable onPress={() => { tap(); openDentist(a.slug) }} hitSlop={4}>
          <Avatar name={a.name} photo={a.photo} size={42} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={st.name} numberOfLines={1}>{a.name}</Text>
          <Text style={st.meta} numberOfLines={1}>{[a.city, timeAgo(item.createdAt)].filter(Boolean).join(' · ')}</Text>
        </View>
        {!item.mine && following === false && onFollow && (
          <Pressable hitSlop={8} onPress={() => { tap(); onFollow(a.slug, a.id) }} accessibilityRole="button" accessibilityLabel={`Follow ${a.name}`}>
            <Text style={st.follow}>+ Follow</Text>
          </Pressable>
        )}
      </View>
      {!!topicLine(item) && <Text style={st.topic}>{topicLine(item)}</Text>}
      <Text style={st.body} numberOfLines={photos.length ? 4 : 7}>{item.body}</Text>
      {photos.length > 0 && (
        <View style={st.photos}>
          {photos.slice(0, 2).map((p, i) => (
            <Image key={p} source={p} style={[st.photo, photos.length === 1 && { aspectRatio: 16 / 10 }]} contentFit="cover" transition={150} recyclingKey={`${item.id}-${i}`} />
          ))}
          {photos.length > 2 && <Text style={st.more}>+{photos.length - 2}</Text>}
        </View>
      )}
      {item.poll && <Poll postId={item.id} options={item.poll} counts={item.pollCounts ?? null} myVote={item.myVote ?? null} mine={item.mine} />}
      {(likes > 0 || item.replyCount > 0) && (
        <View style={st.stats}>
          <Text style={st.meta}>{likes ? `${likes} ${likes === 1 ? 'like' : 'likes'}` : ''}</Text>
          <Text style={st.meta}>{item.replyCount ? `${item.replyCount} ${item.replyCount === 1 ? 'reply' : 'replies'}` : ''}</Text>
        </View>
      )}
      <View style={st.acts}>
        <Act icon={liked ? 'heart' : 'heart-outline'} color={liked ? C.red : C.body} label="Like" onPress={like} />
        <Act icon="chatbubble-outline" label="Reply" onPress={open} />
        <Act icon="arrow-redo-outline" label="Send" onPress={share} />
      </View>
      {topReply && (
        <View style={st.reply}>
          <Avatar name={topReply.author.name} photo={topReply.author.photo} size={28} />
          <View style={st.bubble}>
            <Text style={st.replyText} numberOfLines={3}><Text style={{ fontWeight: '700', color: C.ink }}>{topReply.author.name}</Text>  {topReply.body}</Text>
          </View>
        </View>
      )}
    </Pressable>
  )
}

function Act({ icon, label, onPress, color = C.body }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable style={st.act} onPress={() => { tap(); onPress() }} hitSlop={4} accessibilityRole="button" accessibilityLabel={label}
      android_ripple={{ color: 'rgba(0,0,0,0.06)' }}>
      <Ionicons name={icon} size={19} color={color} />
      <Text style={[st.actText, color !== C.body && { color }]}>{label}</Text>
    </Pressable>
  )
}

export const PostCard = memo(PostCardInner)

export const st = StyleSheet.create({
  card: { backgroundColor: '#fff', paddingTop: 14, paddingHorizontal: 16, paddingBottom: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 15, fontWeight: '700', color: C.ink },
  meta: { fontSize: 12.5, color: C.mute },
  follow: { fontSize: 14, fontWeight: '700', color: C.tealDark },
  topic: { fontSize: 12.5, fontWeight: '700', color: C.tealDark, marginTop: 12 },
  body: { fontSize: 15, color: '#1E293B', lineHeight: 21, marginTop: 4 },
  photos: { flexDirection: 'row', gap: 4, marginTop: 10, marginHorizontal: -16 },
  photo: { flex: 1, aspectRatio: 1, backgroundColor: C.line },
  more: { position: 'absolute', right: 10, bottom: 10, backgroundColor: 'rgba(15,23,42,0.75)', color: '#fff', fontWeight: '700', fontSize: 12, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  opt: { minHeight: 42, borderRadius: 21, borderWidth: 1.5, borderColor: '#CBD5E1', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, overflow: 'hidden', gap: 8 },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#E6F4F1' },
  optText: { flex: 1, fontSize: 14, color: C.ink, fontWeight: '500' },
  pct: { fontSize: 13, fontWeight: '700', color: C.body },
  stats: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  acts: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, marginTop: 8 },
  act: { flex: 1, height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  actText: { fontSize: 13, fontWeight: '600', color: C.body },
  reply: { flexDirection: 'row', gap: 8, marginBottom: 10, marginTop: 2 },
  bubble: { flex: 1, backgroundColor: C.bg, borderRadius: 12, borderTopLeftRadius: 2, paddingHorizontal: 10, paddingVertical: 8 },
  replyText: { fontSize: 13.5, color: C.body, lineHeight: 19 },
})
