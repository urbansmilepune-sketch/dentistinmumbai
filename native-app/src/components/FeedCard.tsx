import { memo } from 'react'
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, tap } from './ui'
import { C, R } from '../lib/theme'
import { webUrl } from '../lib/config'
import type { FeedItem } from '../lib/types'

export function timeAgo(iso: string): string {
  const mins = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000))
  if (mins < 60) return `${Math.max(1, mins)}m`
  const h = Math.floor(mins / 60)
  if (h < 24) return `${h}h`
  const d = Math.floor(h / 24)
  if (d < 30) return `${d}d`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

function FeedCardInner({ item }: { item: FeedItem }) {
  const a = item.author
  // Cases open in the app; posts still open on the website.
  const open = () => {
    tap()
    if (item.type === 'case') router.push({ pathname: '/case/[id]', params: { id: item.id } })
    else Linking.openURL(webUrl(`/professional/${a.slug}`))
  }
  return (
    <Pressable onPress={open} style={st.card} android_ripple={{ color: 'rgba(0,0,0,0.04)' }}>
      <View style={st.head}>
        <Avatar name={a.name} photo={a.photo} size={40} />
        <View style={{ flex: 1 }}>
          <Text style={st.name} numberOfLines={1}>{a.name}</Text>
          <Text style={st.meta} numberOfLines={1}>{[a.city, timeAgo(item.createdAt)].filter(Boolean).join(' · ')}</Text>
        </View>
        {item.type === 'case' && item.inReview && <Text style={[st.badge, { backgroundColor: C.amberSoft, color: C.amberInk }]}>In review</Text>}
        {item.type === 'post' && item.kind === 'question' && <Text style={[st.badge, { backgroundColor: C.amberSoft, color: C.amberInk }]}>Asking</Text>}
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
            </View>
          )}
          {item.specialtyLabel && (
            <Text style={[st.spec, { color: item.specialtyColor || C.tealDark, backgroundColor: item.specialtyBg || C.tealSoft }]}>{item.specialtyLabel}</Text>
          )}
          <View style={st.acts}>
            <Act icon="heart-outline" label={String(item.likes)} />
            <Act icon="chatbubble-outline" label={String(item.replies)} />
            <Act icon="bookmark-outline" label="Save" />
            <Act icon="arrow-redo-outline" label="Share" />
          </View>
        </>
      ) : (
        <>
          <Text style={st.body}>{item.body}</Text>
          <View style={st.acts}>
            <Act icon="chatbubble-outline" label={item.replyCount ? `${item.replyCount} replies` : 'Reply'} />
          </View>
        </>
      )}
    </Pressable>
  )
}

function Act({ icon, label }: { icon: keyof typeof Ionicons.glyphMap; label: string }) {
  return (
    <View style={st.act}>
      <Ionicons name={icon} size={18} color={C.body} />
      <Text style={st.actText}>{label}</Text>
    </View>
  )
}

export const FeedCard = memo(FeedCardInner)

const st = StyleSheet.create({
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
  spec: { alignSelf: 'flex-start', marginTop: 10, fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  acts: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, marginTop: 12 },
  act: { flex: 1, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  actText: { fontSize: 13, fontWeight: '600', color: C.body },
})
