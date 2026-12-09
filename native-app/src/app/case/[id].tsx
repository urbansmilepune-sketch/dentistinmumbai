// A case inside the app: photos (tap for full screen), the question, the
// case text, like / save / share, follow the author, and the discussion with
// replies one level deep (same as the website).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView,
  Share, StyleSheet, Text, TextInput, View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, Button, Card, Skeleton, tap } from '../../components/ui'
import { SayThanks } from '../../components/SayThanks'
import { MentionText, TaggedBar, useMentions } from '../../components/Tagging'
import { openDentist } from '../../lib/links'
import { BarIcon, TopBar } from '../../components/TopBar'
import { PhotoViewer } from '../../components/PhotoViewer'
import { CaseVideo } from '../../components/CaseVideo'
import { reportOrBlock } from '../../components/ReportBlock'
import { timeAgo } from '../../components/FeedCard'
import { api, send } from '../../lib/api'
import { shareCardPicture, shareMarkedPhoto } from '../../lib/markedPhoto'
import { homeSnapshot, patchFeedCase } from '../../lib/useHome'
import { PHOTO_KINDS } from '../../lib/specialties'
import { C, R } from '../../lib/theme'
import type { CaseComment, CaseDetail, CaseResponse } from '../../lib/types'

const KIND_LABEL = Object.fromEntries(PHOTO_KINDS.map(k => [k.kind, k.label])) as Record<string, string>

function photoLabel(kind: string, monthsAfter: number | null): string {
  const base = KIND_LABEL[kind] || 'Photo'
  return monthsAfter ? `${base} · ${monthsAfter} months` : base
}

export default function CaseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [data, setData] = useState<CaseDetail | null>(null)
  // Private messages (3 Dec 2026): on once the website switches them on.
  const messagesOn = !!homeSnapshot()?.messagesOn
  const messageAuthor = (c: CaseComment) => router.push({ pathname: '/chat/[id]', params: { id: 'new', to: c.author.slug } })
  const [hiddenBy, setHiddenBy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [viewer, setViewer] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  const [replyTo, setReplyTo] = useState<CaseComment | null>(null)
  // Editing your own reply (7 Dec 2026): its text goes into the box below.
  const [editing, setEditing] = useState<CaseComment | null>(null)
  const [posting, setPosting] = useState(false)
  const input = useRef<TextInput>(null)
  // Type @ to tag a colleague (9 Dec 2026).
  const mention = useMentions(draft, setDraft)
  const scroller = useRef<ScrollView>(null)

  const load = useCallback(async () => {
    try {
      const r = await api<CaseResponse>(`/api/app/cases/${encodeURIComponent(String(id))}`)
      if (r.hidden) setHiddenBy(r.authorName)
      else setData(r)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setRefreshing(false)
    }
  }, [id])
  useEffect(() => { load() }, [load])

  const patch = (p: Partial<CaseDetail>) => setData(d => (d ? { ...d, ...p } : d))

  async function like() {
    if (!data || data.isAuthor) return
    const was = data.liked
    patch({ liked: !was, likes: data.likes + (was ? -1 : 1) })
    try {
      const r = await send<{ liked: boolean; like_count: number }>(`/api/cases/${data.id}/like`)
      patch({ liked: r.liked, likes: r.like_count })
      patchFeedCase(data.id, { liked: r.liked, likes: r.like_count })
    } catch (e) {
      patch({ liked: was, likes: data.likes })
      Alert.alert('Could not like', (e as Error).message)
    }
  }

  async function save() {
    if (!data) return
    const was = data.saved
    patch({ saved: !was })
    try {
      const r = await send<{ saved: boolean }>(`/api/cases/${data.id}/save`)
      patch({ saved: r.saved })
      patchFeedCase(data.id, { saved: r.saved })
    } catch (e) {
      patch({ saved: was })
      Alert.alert('Could not save', (e as Error).message)
    }
  }

  async function follow() {
    if (!data) return
    const was = data.following
    patch({ following: !was })
    try {
      const r = await send<{ following: boolean }>(`/api/professional/${data.author.slug}/follow`)
      patch({ following: r.following })
    } catch (e) {
      patch({ following: was })
      Alert.alert('Could not follow', (e as Error).message)
    }
  }

  function share() {
    if (!data) return
    if (data.status !== 'approved') {
      Alert.alert('Not yet', 'You can share this case once our team has checked it, usually the same day.')
      return
    }
    const link = () => Share.share({ message: `${data.title}\n${data.shareUrl}` }).catch(() => {})
    if (!data.cardUrl) { link(); return }
    // The card picture carries the dentistIN logo, the case link and a QR code,
    // so it still leads back when forwarded on its own (9 Dec 2026).
    Alert.alert('Share This Case', 'The picture has the dentistIN link and QR code on it.', [
      { text: 'Share Picture', onPress: async () => { if (!(await shareCardPicture(data.cardUrl!, `dentistin-case-${data.id.slice(0, 8)}`))) link() } },
      { text: 'Share Link', onPress: link },
      { text: 'Cancel', style: 'cancel' },
    ])
  }

  async function helpful(c: CaseComment) {
    if (!data || c.mine) return
    const flip = (m: boolean, n: number) => patch({ comments: data.comments.map(x => (x.id === c.id ? { ...x, markedByMe: m, helpful: n } : x)) })
    flip(!c.markedByMe, c.helpful + (c.markedByMe ? -1 : 1))
    try {
      const r = await send<{ marked: boolean; count: number }>(`/api/case-comments/${c.id}/helpful`)
      flip(r.marked, r.count)
    } catch (e) {
      flip(c.markedByMe, c.helpful)
      Alert.alert('Could not save', (e as Error).message)
    }
  }

  function startEdit(c: CaseComment) {
    tap()
    setReplyTo(null)
    setEditing(c)
    setDraft(c.body)
    setTimeout(() => input.current?.focus(), 50)
  }
  function stopEdit() { setEditing(null); setDraft('') }

  function remove(c: CaseComment) {
    Alert.alert('Delete your reply?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          try {
            await send(`/api/case-comments/${c.id}`, undefined, 'DELETE')
            load()
          } catch (e) { Alert.alert('Could not delete', (e as Error).message) }
        },
      },
    ])
  }

  async function post() {
    const text = draft.trim()
    if (!data || !text || posting) return
    setPosting(true)
    if (editing) {
      try {
        const r = await send<{ content: string; edited_at: string | null }>(`/api/case-comments/${editing.id}`, { content: text }, 'PATCH')
        const id = editing.id
        patch({ comments: data.comments.map(x => (x.id === id ? { ...x, body: r.content, edited: true } : x)) })
        stopEdit()
      } catch (e) {
        Alert.alert('Could not save', (e as Error).message)
      } finally {
        setPosting(false)
      }
      return
    }
    try {
      await send(`/api/cases/${data.id}/comments`, { content: text, kind: 'comment', parent_id: replyTo?.id, tagged_ids: mention.ids() })
      setDraft('')
      mention.reset()
      setReplyTo(null)
      await load()
      setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 200)
    } catch (e) {
      Alert.alert('Could not post', (e as Error).message)
    } finally {
      setPosting(false)
    }
  }

  const threads = useMemo(() => {
    const all = data?.comments ?? []
    const tops = all.filter(c => !c.parentId)
    return tops.map(t => ({ top: t, answers: all.filter(c => c.parentId === t.id) }))
  }, [data])

  if (hiddenBy) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
        <TopBar title="Case" />
        <Card style={{ margin: 16, gap: 10 }}>
          <Text style={st.h2}>This case is hidden</Text>
          <Text style={st.body}>You blocked {hiddenBy}, so their cases and replies are hidden for you.</Text>
        </Card>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar
        title="Case"
        right={data ? (
          <>
            <BarIcon name={data.saved ? 'bookmark' : 'bookmark-outline'} color={data.saved ? C.tealDark : C.ink} onPress={save} label="Save Case" />
            <BarIcon name="share-social-outline" onPress={share} label="Share Case" />
            {!data.isAuthor ? <BarIcon name="ellipsis-vertical" label="Report or Block" onPress={() => reportOrBlock({ kind: 'case', id: data.id, author: data.author, onBlocked: load })} /> : null}
          </>
        ) : null}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scroller}
          contentContainerStyle={{ paddingBottom: 24 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        >
          {!data ? (
            error ? (
              <Card style={{ margin: 16, gap: 12 }}>
                <Text style={st.body}>{error}</Text>
                <Button label="Try Again" kind="ghost" onPress={load} />
              </Card>
            ) : <CaseSkeleton />
          ) : (
            <>
              {data.status !== 'approved' && (
                <View style={[st.banner, data.status === 'pending' ? { backgroundColor: C.amberSoft } : { backgroundColor: C.redSoft }]}>
                  <Text style={[st.bannerText, { color: data.status === 'pending' ? C.amberInk : '#991B1B' }]}>
                    {data.sentBack ? 'New photos needed. Our team asked for photos with the face covered or cropped.'
                      : data.status === 'pending' ? (data.isAuthor ? 'In review. Dentists can see and reply now. It goes public once our team checks it, usually the same day.' : 'New case, in review. Only dentists can see it for now.')
                        : 'This case was not approved.'}
                  </Text>
                  {data.sentBack && data.isAuthor ? <Button label="Replace Photos" style={{ marginTop: 8 }} onPress={() => router.push(`/case-photos/${data.id}`)} /> : null}
                </View>
              )}

              <View style={st.authorRow}>
                <Pressable style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }} onPress={() => { tap(); openDentist(data.author.slug) }} accessibilityRole="link" accessibilityLabel={`${data.author.name}, open profile`}>
                  <Avatar name={data.author.name} photo={data.author.photo} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={st.authorName} numberOfLines={1}>{data.author.name}{data.author.verified ? '  ✓' : ''}</Text>
                    <Text style={st.meta} numberOfLines={1}>{[data.author.clinic, data.author.city, timeAgo(data.createdAt)].filter(Boolean).join(' · ')}</Text>
                  </View>
                </Pressable>
                {!data.isAuthor && messagesOn && (
                  <Pressable onPress={() => { tap(); router.push({ pathname: '/chat/[id]', params: { id: 'new', to: data.author.slug } }) }} style={[st.follow, st.following]} accessibilityLabel={`Message ${data.author.name}`}>
                    <Ionicons name="chatbubble-ellipses-outline" size={18} color={C.ink} />
                  </Pressable>
                )}
                {!data.isAuthor && (
                  <Pressable onPress={() => { tap(); follow() }} style={[st.follow, data.following && st.following]}>
                    <Text style={[st.followText, data.following && { color: C.body }]}>{data.following ? 'Following' : 'Follow'}</Text>
                  </Pressable>
                )}
              </View>

              <View style={{ paddingHorizontal: 16 }}>
                <Text style={st.title}>{data.title}</Text>
                {(!!data.tags?.length || !!data.myTag) && (
                  <View style={{ marginTop: 8 }}>
                    <TaggedBar tags={data.tags} myTag={data.myTag} byName={data.author.name} what="case" onChanged={load} />
                  </View>
                )}
                {data.guidedBy ? (
                  <Text style={{ fontSize: 14, color: C.body, marginTop: 6 }}>Guided by <Text style={{ fontWeight: '700', color: C.ink }}>{data.guidedBy}</Text>{data.guideDepartment ? `, ${data.guideDepartment}` : ''}</Text>
                ) : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                  {data.specialtyLabel && <Text style={[st.pill, { color: data.specialtyColor, backgroundColor: data.specialtyBg }]}>{data.specialtyLabel}</Text>}
                  <Text style={[st.pill, { color: C.body, backgroundColor: '#fff' }]}>{'★'.repeat(data.complexity)} complexity</Text>
                  {data.facts.map(f => <Text key={f} style={[st.pill, { color: C.body, backgroundColor: '#fff' }]}>{f}</Text>)}
                </View>
                {data.question ? (
                  <View style={st.question}>
                    <Text style={st.qLabel}>{data.isAuthor ? 'You Asked' : 'The Question'}</Text>
                    <Text style={st.qText}>{data.question}</Text>
                  </View>
                ) : null}
              </View>

              {data.photos.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingVertical: 14 }}>
                  {data.photos.map((p, i) => (
                    <Pressable key={p.id} onPress={() => { tap(); setViewer(i) }}>
                      <Image source={p.url} style={st.thumb} contentFit="cover" transition={150} />
                      <Text style={st.thumbLabel}>{photoLabel(p.kind, p.monthsAfter)}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              )}

              {data.video ? <CaseVideo caseId={data.id} video={data.video} /> : null}

              <View style={st.actions}>
                <Action icon={data.liked ? 'heart' : 'heart-outline'} color={data.liked ? C.red : C.body} label={data.likes ? String(data.likes) : 'Like'} onPress={like} disabled={data.isAuthor} />
                <Action icon="chatbubble-outline" label={data.comments.length ? String(data.comments.length) : 'Reply'} onPress={() => input.current?.focus()} />
                <Action icon={data.saved ? 'bookmark' : 'bookmark-outline'} color={data.saved ? C.tealDark : C.body} label={data.saved ? 'Saved' : 'Save'} onPress={save} />
                <Action icon="arrow-redo-outline" label="Share" onPress={share} />
              </View>

              {data.isAuthor && data.discussionOn && (data.status === 'approved' || data.status === 'pending') && (
                <Pressable style={st.askCard} onPress={() => { tap(); router.push({ pathname: '/colleagues', params: { caseId: data.id, title: data.title } }) }}>
                  <Ionicons name="people-outline" size={22} color={C.amberInk} />
                  <View style={{ flex: 1 }}>
                    <Text style={st.askTitle}>Ask Colleagues for an Opinion</Text>
                    <Text style={st.askSub}>Up to 3 dentists you trust get this case on WhatsApp</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={C.amberInk} />
                </Pressable>
              )}

              <View style={{ paddingHorizontal: 16, gap: 14, marginTop: 6 }}>
                {data.sections.map(sct => (
                  <View key={sct.label}>
                    <Text style={st.secLabel}>{sct.label}</Text>
                    <Text style={st.body}>{sct.body}</Text>
                  </View>
                ))}
                {data.materials.length > 0 && (
                  <View>
                    <Text style={st.secLabel}>Materials</Text>
                    <Text style={st.body}>{data.materials.join(', ')}</Text>
                  </View>
                )}
              </View>

              <Text style={[st.h2, { paddingHorizontal: 16, marginTop: 24, marginBottom: 8 }]}>
                Discussion{data.comments.length ? ` (${data.comments.length})` : ''}
              </Text>
              {!data.discussionOn ? (
                <Text style={[st.meta, { paddingHorizontal: 16 }]}>The author turned replies off for this case.</Text>
              ) : threads.length === 0 ? (
                <Text style={[st.meta, { paddingHorizontal: 16 }]}>No replies yet. Be the first to share your view.</Text>
              ) : (
                <View style={{ paddingHorizontal: 12, gap: 10 }}>
                  {threads.map(t => (
                    <Card key={t.top.id} style={{ gap: 12 }}>
                      <Comment c={t.top} onReport={c => reportOrBlock({ kind: 'comment', id: c.id, author: c.author, onBlocked: load })} onHelpful={helpful} onReply={() => { if (editing) stopEdit(); setReplyTo(t.top); input.current?.focus() }} onDelete={remove} onEdit={data.canComment ? startEdit : undefined} canReply={data.canComment} onMessage={messagesOn ? messageAuthor : undefined} />
                      {t.answers.map(a => (
                        <View key={a.id} style={st.answer}>
                          <Comment c={a} onReport={c => reportOrBlock({ kind: 'comment', id: c.id, author: c.author, onBlocked: load })} onHelpful={helpful} onReply={() => { if (editing) stopEdit(); setReplyTo(t.top); input.current?.focus() }} onDelete={remove} onEdit={data.canComment ? startEdit : undefined} canReply={data.canComment} onMessage={messagesOn ? messageAuthor : undefined} />
                        </View>
                      ))}
                    </Card>
                  ))}
                </View>
              )}
            </>
          )}
        </ScrollView>

        {data?.canComment ? (
          <View style={st.composer}>
            {editing && (
              <View style={st.replyingTo}>
                <Text style={st.replyingText} numberOfLines={1}>Editing your reply</Text>
                <Pressable hitSlop={10} onPress={stopEdit} accessibilityLabel="Cancel editing"><Ionicons name="close" size={18} color={C.mute} /></Pressable>
              </View>
            )}
            {replyTo && (
              <View style={st.replyingTo}>
                <Text style={st.replyingText} numberOfLines={1}>Replying to {replyTo.author.name}</Text>
                <Pressable hitSlop={10} onPress={() => setReplyTo(null)}><Ionicons name="close" size={18} color={C.mute} /></Pressable>
              </View>
            )}
            {!editing && mention.list}
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              <TextInput
                ref={input} value={draft} onChangeText={setDraft} multiline maxLength={4000}
                placeholder={editing ? 'Edit your reply' : replyTo ? 'Write your answer' : 'Share your view. Type @ to tag'}
                placeholderTextColor={C.faint} style={st.input}
              />
              <Pressable onPress={post} disabled={!draft.trim() || posting} style={[st.sendBtn, (!draft.trim() || posting) && { opacity: 0.45 }]} accessibilityLabel={editing ? 'Save reply' : 'Send reply'}>
                {posting ? <ActivityIndicator color="#fff" /> : <Ionicons name={editing ? 'checkmark' : 'send'} size={18} color="#fff" />}
              </Pressable>
            </View>
          </View>
        ) : data && data.discussionOn && (data.status === 'approved' || data.status === 'pending') ? (
          <View style={st.cantWrap}>
            <Text style={[st.cantReply, { flex: 1 }]}>Only State Dental Council-verified dentists can reply.</Text>
            <Button label="Get Verified" kind="ghost" onPress={() => router.push({ pathname: '/verify', params: { next: 'back' } })} />
          </View>
        ) : null}
      </KeyboardAvoidingView>

      {data && (
        <PhotoViewer
          photos={data.photos.map(p => ({ url: p.url, label: photoLabel(p.kind, p.monthsAfter), caption: p.caption }))}
          index={viewer}
          onClose={() => setViewer(null)}
          onSave={i => shareMarkedPhoto(`case:${data.photos[i].id}`)}
        />
      )}
    </SafeAreaView>
  )
}

function Comment({ c, onHelpful, onReply, onDelete, onEdit, onReport, canReply, onMessage }: {
  c: CaseComment; onReport: (c: CaseComment) => void; onHelpful: (c: CaseComment) => void; onReply: () => void; onDelete: (c: CaseComment) => void; canReply: boolean
  /** Your own reply: put its text back in the box to change it. */
  onEdit?: (c: CaseComment) => void
  /** Private messages on: "Message" opens a chat with this reply's author. */
  onMessage?: (c: CaseComment) => void
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Pressable onPress={() => { tap(); openDentist(c.author.slug) }} hitSlop={4} accessibilityLabel={`${c.author.name}, open profile`}>
        <Avatar name={c.author.name} photo={c.author.photo} size={34} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={st.cName} numberOfLines={1} onPress={() => { tap(); openDentist(c.author.slug) }}>
          {c.author.name}{c.author.verified ? ' ✓' : ''}{c.byAuthor ? <Text style={st.authorTag}>  Author</Text> : null}
        </Text>
        {!!c.author.line && <Text style={st.cLine} numberOfLines={1}>{c.author.line}</Text>}
        {c.markedByAuthor && <Text style={st.bestTag}>Marked helpful by the author</Text>}
        <MentionText text={c.body} people={c.mentions} style={st.cBody} />
        <View style={st.cActs}>
          <Text style={st.cTime}>{timeAgo(c.createdAt)}{c.edited ? ' · Edited' : ''}</Text>
          {!c.mine && (
            <Pressable hitSlop={8} onPress={() => { tap(); onHelpful(c) }}>
              <Text style={[st.cAct, c.markedByMe && { color: C.tealDark }]}>{c.markedByMe ? 'Helpful ✓' : 'Helpful'}{c.helpful ? ` · ${c.helpful}` : ''}</Text>
            </Pressable>
          )}
          {c.mine && c.helpful > 0 && <Text style={st.cTime}>{c.helpful} found this helpful</Text>}
          {!c.mine && <SayThanks commentId={c.id} thanked={c.thankedByMe} style={st.cAct} />}
          {canReply && <Pressable hitSlop={8} onPress={() => { tap(); onReply() }}><Text style={st.cAct}>Reply</Text></Pressable>}
          {c.mine && onEdit && <Pressable hitSlop={8} onPress={() => onEdit(c)}><Text style={st.cAct}>Edit</Text></Pressable>}
          {c.mine && <Pressable hitSlop={8} onPress={() => onDelete(c)}><Text style={[st.cAct, { color: C.mute }]}>Delete</Text></Pressable>}
          {!c.mine && onMessage && <Pressable hitSlop={8} onPress={() => { tap(); onMessage(c) }}><Text style={st.cAct}>Message</Text></Pressable>}
          {!c.mine && <Pressable hitSlop={8} onPress={() => { tap(); onReport(c) }} accessibilityLabel="Report or block"><Ionicons name="ellipsis-horizontal" size={16} color={C.mute} /></Pressable>}
        </View>
      </View>
    </View>
  )
}

function Action({ icon, label, onPress, color = C.body, disabled }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; color?: string; disabled?: boolean }) {
  return (
    <Pressable style={[st.act, disabled && { opacity: 0.4 }]} disabled={disabled} onPress={() => { tap(); onPress() }} android_ripple={{ color: 'rgba(0,0,0,0.06)' }}>
      <Ionicons name={icon} size={20} color={color} />
      <Text style={st.actText}>{label}</Text>
    </Pressable>
  )
}

function CaseSkeleton() {
  return (
    <View style={{ padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Skeleton style={{ width: 44, height: 44, borderRadius: 22 }} />
        <Skeleton style={{ flex: 1, height: 16 }} />
      </View>
      <Skeleton style={{ height: 26, width: '85%' }} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[0, 1, 2].map(i => <Skeleton key={i} style={{ width: 150, height: 150, borderRadius: 14 }} />)}
      </View>
      <Skeleton style={{ height: 14 }} />
      <Skeleton style={{ height: 14, width: '70%' }} />
    </View>
  )
}

const st = StyleSheet.create({
  banner: { margin: 12, marginBottom: 0, borderRadius: 12, padding: 12 },
  bannerText: { fontSize: 13.5, fontWeight: '600', lineHeight: 19 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, paddingBottom: 10 },
  authorName: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  meta: { fontSize: 13, color: C.mute, marginTop: 1 },
  follow: { height: 36, paddingHorizontal: 16, borderRadius: 999, backgroundColor: C.tealDark, alignItems: 'center', justifyContent: 'center' },
  following: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.line },
  followText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  title: { fontSize: 22, fontWeight: '800', color: C.ink, letterSpacing: -0.3, lineHeight: 28 },
  pill: { fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  question: { marginTop: 14, backgroundColor: C.amberSoft, borderRadius: 14, padding: 12 },
  qLabel: { fontSize: 12, fontWeight: '800', color: C.amberInk, textTransform: 'uppercase', letterSpacing: 0.3 },
  qText: { fontSize: 15.5, color: C.ink, marginTop: 4, lineHeight: 21, fontWeight: '600' },
  thumb: { width: 150, height: 150, borderRadius: 14, backgroundColor: C.line },
  thumbLabel: { fontSize: 12, fontWeight: '700', color: C.body, marginTop: 5 },
  actions: { flexDirection: 'row', marginHorizontal: 12, backgroundColor: '#fff', borderRadius: R.card, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, overflow: 'hidden' },
  act: { flex: 1, height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  actText: { fontSize: 13.5, fontWeight: '700', color: C.body },
  askCard: { flexDirection: 'row', alignItems: 'center', gap: 12, margin: 12, marginBottom: 0, padding: 14, borderRadius: R.card, backgroundColor: C.amberSoft },
  askTitle: { fontSize: 15, fontWeight: '800', color: C.ink },
  askSub: { fontSize: 13, color: C.body, marginTop: 1 },
  secLabel: { fontSize: 12, fontWeight: '800', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4 },
  body: { fontSize: 15, color: C.body, lineHeight: 22 },
  h2: { fontSize: 18, fontWeight: '800', color: C.ink },
  answer: { marginLeft: 22, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: C.line },
  cName: { fontSize: 14.5, fontWeight: '700', color: C.ink },
  authorTag: { fontSize: 12, fontWeight: '800', color: C.tealDark },
  cLine: { fontSize: 12.5, color: C.mute, marginTop: 1 },
  bestTag: { alignSelf: 'flex-start', marginTop: 5, fontSize: 11.5, fontWeight: '800', color: '#166534', backgroundColor: '#DCFCE7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  cBody: { fontSize: 15, color: C.ink, marginTop: 6, lineHeight: 21 },
  cActs: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 8 },
  cTime: { fontSize: 12.5, color: C.mute },
  cAct: { fontSize: 13, fontWeight: '700', color: C.body },
  composer: { backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, padding: 10, gap: 6 },
  replyingTo: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  replyingText: { flex: 1, fontSize: 13, color: C.mute, fontWeight: '600' },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, backgroundColor: C.bg, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 15, color: C.ink },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.tealDark, alignItems: 'center', justifyContent: 'center' },
  cantWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  cantReply: { fontSize: 13.5, color: C.body },
})
