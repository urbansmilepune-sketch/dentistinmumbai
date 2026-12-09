import { memo, useEffect, useState } from 'react'
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, tap } from './ui'
import { C, R } from '../lib/theme'
import { webUrl } from '../lib/config'
import { send } from '../lib/api'
import { patchFeedCase } from '../lib/useHome'
import { openDentist, openLink } from '../lib/links'
import type { FeedItem } from '../lib/types'
import { timeAgo } from '../lib/format'
import { PostCard } from './PostCard'

export { timeAgo }

// flat = edge-to-edge, as on Home (App Home v2).
function FeedCardInner({ item, flat }: { item: FeedItem; flat?: boolean }) {
  if (item.type === 'post') return <PostCard item={item} />
  return <CaseOrRec item={item} flat={flat} />
}

function CaseOrRec({ item, flat }: { item: Exclude<FeedItem, { type: 'post' }>; flat?: boolean }) {
  const a = item.author
  // Cases open in the app; a recommendation opens what was recommended.
  const open = () => {
    tap()
    if (item.type === 'case') router.push({ pathname: '/case/[id]', params: { id: item.id } })
    else openLink(item.itemHref)
  }
  return (
    <Pressable onPress={open} style={[st.card, flat && st.flat]} android_ripple={{ color: 'rgba(0,0,0,0.04)' }}>
      <View style={st.head}>
        {/* Name and photo open the dentist's profile; the rest opens the case. */}
        <Pressable style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }} onPress={() => { tap(); openDentist(a.slug) }} hitSlop={4} accessibilityRole="link" accessibilityLabel={`${a.name}, open profile`}>
          <Avatar name={a.name} photo={a.photo} size={40} />
          <View style={{ flex: 1 }}>
            <Text style={st.name} numberOfLines={1}>{a.name}</Text>
            <Text style={st.meta} numberOfLines={1}>{[a.city, timeAgo(item.createdAt)].filter(Boolean).join(' · ')}</Text>
          </View>
        </Pressable>
        {item.type === 'case' && item.inReview && <Text style={[st.badge, { backgroundColor: C.amberSoft, color: C.amberInk }]}>In Review</Text>}
        {item.type === 'rec' && <Text style={[st.badge, { backgroundColor: C.tealSoft, color: C.tealDark }]}>Recommends</Text>}
      </View>

      {item.type === 'case' ? (
        <>
          <Text style={st.title}>{item.title}</Text>
          {!!item.summary && <Text style={st.body} numberOfLines={3}>{item.summary}</Text>}
          {item.photos.length > 0 && (
            <View style={st.photos}>
              {item.photos.slice(0, 2).map((p, i) => (
                <Image key={p} source={p} style={[st.photo, item.photos.length === 1 && { aspectRatio: 16 / 10 }]} contentFit="cover" transition={150} recyclingKey={`${item.id}-${i}`} />
              ))}
              {item.photos.length > 2 && <Text style={st.more}>+{item.photos.length - 2}</Text>}
              {item.hasVideo && (
                <View style={st.video}>
                  <Ionicons name="play" size={12} color="#fff" />
                  <Text style={st.videoText}>Video</Text>
                </View>
              )}
            </View>
          )}
          {item.specialtyLabel && (
            <Text style={[st.spec, { color: item.specialtyColor || C.tealDark, backgroundColor: item.specialtyBg || C.tealSoft }]}>{item.specialtyLabel}</Text>
          )}
          <CaseActions item={item} onOpen={open} />
        </>
      ) : (
        <>
          <Text style={st.title}>{item.itemTitle}</Text>
          {!!item.itemSub && <Text style={st.meta}>{item.itemSub}</Text>}
          {!!item.reason && <Text style={st.body} numberOfLines={4}>“{item.reason}”</Text>}
          {!!item.detail && <Text style={[st.meta, { marginBottom: 14 }]}>{item.detail}</Text>}
        </>
      )}
    </Pressable>
  )
}

type CaseItem = Extract<FeedItem, { type: 'case' }>

// Like, reply, save and share right on the card (like LinkedIn): the heart
// turns red at once and the count moves; if the server says otherwise, it
// goes back. The saved Home copy is updated so every tab agrees.
function CaseActions({ item, onOpen }: { item: CaseItem; onOpen: () => void }) {
  const [liked, setLiked] = useState(!!item.liked)
  const [likes, setLikes] = useState(item.likes)
  const [saved, setSaved] = useState(!!item.saved)
  useEffect(() => { setLiked(!!item.liked); setLikes(item.likes) }, [item.liked, item.likes])
  useEffect(() => { setSaved(!!item.saved) }, [item.saved])

  async function like() {
    if (item.mine) return Alert.alert('Your own case', 'You can’t like your own case.')
    const was = liked, n = likes
    setLiked(!was); setLikes(n + (was ? -1 : 1))
    try {
      const r = await send<{ liked: boolean; like_count: number }>(`/api/cases/${item.id}/like`)
      setLiked(r.liked); setLikes(r.like_count)
      patchFeedCase(item.id, { liked: r.liked, likes: r.like_count })
    } catch (e) {
      setLiked(was); setLikes(n)
      Alert.alert('Could not like', (e as Error).message)
    }
  }
  async function save() {
    const was = saved
    setSaved(!was)
    try {
      const r = await send<{ saved: boolean }>(`/api/cases/${item.id}/save`)
      setSaved(r.saved)
      patchFeedCase(item.id, { saved: r.saved })
    } catch (e) {
      setSaved(was)
      Alert.alert('Could not save', (e as Error).message)
    }
  }
  function share() {
    if (item.inReview) return Alert.alert('Not yet', 'You can share this case once our team has checked it, usually the same day.')
    Share.share({ message: `${item.title}\n${webUrl(item.href)}` }).catch(() => {})
  }
  return (
    <View style={st.acts}>
      <Act icon={liked ? 'heart' : 'heart-outline'} color={liked ? C.red : C.body} label={likes ? String(likes) : 'Like'} onPress={like} label2={liked ? 'Unlike' : 'Like'} />
      <Act icon="chatbubble-outline" label={item.replies ? String(item.replies) : 'Reply'} onPress={onOpen} label2="Open replies" />
      <Act icon={saved ? 'bookmark' : 'bookmark-outline'} color={saved ? C.tealDark : C.body} label={saved ? 'Saved' : 'Save'} onPress={save} label2={saved ? 'Unsave' : 'Save'} />
      <Act icon="arrow-redo-outline" label="Share" onPress={share} label2="Share" />
    </View>
  )
}

function Act({ icon, label, onPress, color = C.body, label2 }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress?: () => void; color?: string; label2?: string }) {
  return (
    <Pressable style={st.act} onPress={onPress ? () => { tap(); onPress() } : undefined} hitSlop={4} accessibilityRole="button" accessibilityLabel={label2 || label}
      android_ripple={onPress ? { color: 'rgba(0,0,0,0.06)', borderless: false } : undefined}>
      <Ionicons name={icon} size={18} color={color} />
      <Text style={[st.actText, color !== C.body && { color }]}>{label}</Text>
    </Pressable>
  )
}

export const FeedCard = memo(FeedCardInner)

const st = StyleSheet.create({
  flat: { borderRadius: 0, borderWidth: 0, paddingHorizontal: 16 },
  card: { backgroundColor: '#fff', borderRadius: R.card, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, paddingTop: 14, paddingHorizontal: 14, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 15, fontWeight: '700', color: C.ink },
  meta: { fontSize: 12.5, color: C.mute, marginTop: 1 },
  badge: { fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  title: { fontSize: 16, fontWeight: '700', color: C.ink, marginTop: 10, lineHeight: 21 },
  body: { fontSize: 14.5, color: C.body, marginTop: 6, lineHeight: 20 },
  photos: { flexDirection: 'row', gap: 4, marginTop: 10 },
  photo: { flex: 1, aspectRatio: 1, borderRadius: 12, backgroundColor: C.line },
  more: { position: 'absolute', right: 8, bottom: 8, backgroundColor: 'rgba(15,23,42,0.75)', color: '#fff', fontWeight: '700', fontSize: 12, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  video: { position: 'absolute', left: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#0F172A', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  videoText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  spec: { alignSelf: 'flex-start', marginTop: 10, fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  acts: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, marginTop: 12 },
  act: { flex: 1, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  actText: { fontSize: 13, fontWeight: '600', color: C.body },
})
