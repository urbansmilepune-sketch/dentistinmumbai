// Tag Colleagues (9 Dec 2026, approved mockup
// https://claude.ai/artifact/6QnYEom9LnaoKkDwWZXrA9). Same server rules as
// the website (src/lib/tags.ts there): up to 10 per case or post, 30 a day.
//
//   TagPicker        "Tagged In This Case" chips + Tag Colleagues (Post a Case)
//   MentionList      the "Tag A Colleague" list while typing @ in a text box
//   MentionText      a reply with each @Dr. Name as a link to their profile
//   TaggedBar        "With Dr X and Dr Y", and my own tag's controls
import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, Share, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, tap } from './ui'
import { showActions } from './ActionSheet'
import { api, send } from '../lib/api'
import { openDentist } from '../lib/links'
import { webUrl } from '../lib/config'
import { C } from '../lib/theme'
import type { TagPerson } from '../lib/types'

export interface TagCandidate { id: string; name: string; slug: string; photo: string | null; line: string; follow: boolean }
export interface TaggedPerson { id: string; name: string; slug?: string }

export function useTagSearch(query: string | null): { people: TagCandidate[]; loading: boolean } {
  const [people, setPeople] = useState<TagCandidate[]>([])
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (query === null) return
    let stop = false
    const t = setTimeout(async () => {
      setLoading(true)
      try {
        const r = await api<{ people: TagCandidate[] }>(`/api/tags/search?q=${encodeURIComponent(query)}`)
        if (!stop) setPeople(r.people || [])
      } catch {
        if (!stop) setPeople([])
      } finally {
        if (!stop) setLoading(false)
      }
    }, 250)
    return () => { stop = true; clearTimeout(t) }
  }, [query])
  return { people, loading }
}

// "@pri" or "@Dr. Pri" at the end of the text.
const AT = /(^|\s)@([A-Za-z.]*(?: [A-Za-z.]*){0,2})$/

/** What is being typed after @ at the end of the text, or null. */
export function mentionQuery(text: string): string | null {
  const m = AT.exec(text)
  return m ? m[2].replace(/^dr\.?\s*/i, '') : null
}

/** Puts "@Dr. Name " in place of the @... being typed. */
export function addMention(text: string, p: { name: string }): string {
  return `${text.replace(/@[^@]*$/, '')}@${p.name} `
}

/** Tagged people whose "@Name" is still in the text. */
export function liveTagIds(text: string, people: TaggedPerson[]): string[] {
  return people.filter(p => text.includes(`@${p.name}`)).map(p => p.id)
}

/**
 * Text box helper: returns the props for a TextInput plus the list to show
 * under it. Use `ids()` when sending and `reset()` after.
 */
export function useMentions(text: string, setText: (t: string) => void) {
  const [people, setPeople] = useState<TaggedPerson[]>([])
  const query = mentionQuery(text)
  const { people: found, loading } = useTagSearch(query)
  return {
    query,
    list: query === null ? null : (
      <MentionList people={found} loading={loading} query={query} onPick={p => {
        tap()
        setText(addMention(text, p))
        setPeople(list => (list.some(x => x.id === p.id) ? list : [...list, { id: p.id, name: p.name, slug: p.slug }].slice(0, 10)))
      }} />
    ),
    ids: () => liveTagIds(text, people),
    people,
    reset: () => setPeople([]),
  }
}

export function MentionList({ people, loading, query, onPick }: { people: TagCandidate[]; loading: boolean; query: string; onPick: (p: TagCandidate) => void }) {
  return (
    <View style={st.list} accessibilityLabel="Tag A Colleague">
      <View style={st.listHead}>
        <Text style={st.listHeadText}>Tag A Colleague</Text>
        {loading && <ActivityIndicator size="small" color={C.teal} />}
      </View>
      {people.slice(0, 5).map((p, i) => (
        <Pressable key={p.id} onPress={() => onPick(p)} style={[st.person, i === 0 && { backgroundColor: '#EAF2FE' }]} accessibilityRole="button" accessibilityLabel={`Tag ${p.name}`}>
          <Avatar name={p.name} photo={p.photo} size={34} />
          <View style={{ flex: 1 }}>
            <Text style={st.personName}>{p.name}</Text>
            <Text style={st.personLine} numberOfLines={1}>{[p.line, p.follow ? 'You Follow' : ''].filter(Boolean).join(' · ')}</Text>
          </View>
        </Pressable>
      ))}
      {!loading && people.length === 0 && (
        <Text style={st.empty}>{query ? `No colleague called "${query}" can be tagged.` : 'Type a name to find a colleague.'}</Text>
      )}
      <Pressable onPress={() => { tap(); Share.share({ message: `I'd like to tag you in a case on dentistIN, where dentists across India share cases. Join me: ${webUrl('/claim')}` }).catch(() => {}) }} style={[st.person, st.invite]} accessibilityRole="button">
        <View style={st.plus}><Text style={{ color: C.mute, fontSize: 18 }}>+</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={st.personName}>Not on dentistIN yet?</Text>
          <Text style={st.personLine}>Invite them on WhatsApp, then tag them when they join</Text>
        </View>
      </Pressable>
    </View>
  )
}

/** "Tagged In This Case" chips + Tag Colleagues (approved mockup, screen 1). */
export function TagPicker({ people, onPeople, label = 'Tagged In This Case' }: { people: TaggedPerson[]; onPeople: (p: TaggedPerson[]) => void; label?: string }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const { people: found, loading } = useTagSearch(open ? q : null)
  const shown = found.filter(f => !people.some(p => p.id === f.id))
  return (
    <View style={{ gap: 8 }}>
      <Text style={st.label}>{label}</Text>
      <View style={st.chips}>
        {people.map(p => (
          <View key={p.id} style={st.chip}>
            <Text style={st.chipText}>{p.name}</Text>
            <Pressable hitSlop={8} onPress={() => onPeople(people.filter(x => x.id !== p.id))} accessibilityLabel={`Remove ${p.name}`}>
              <Ionicons name="close" size={16} color={C.mute} />
            </Pressable>
          </View>
        ))}
        {people.length < 10 && (
          <Pressable onPress={() => { tap(); setOpen(o => !o) }} style={st.tagBtn} accessibilityRole="button">
            <Ionicons name="at" size={15} color={C.teal} />
            <Text style={st.tagBtnText}>Tag Colleagues</Text>
          </Pressable>
        )}
      </View>
      {open && (
        <View style={{ gap: 6 }}>
          <TextInput value={q} onChangeText={setQ} autoFocus placeholder="Type a colleague's name" placeholderTextColor={C.faint} style={st.search} accessibilityLabel="Search Colleagues" />
          <MentionList people={shown} loading={loading} query={q} onPick={p => { tap(); onPeople([...people, { id: p.id, name: p.name, slug: p.slug }].slice(0, 10)); setQ('') }} />
        </View>
      )}
      <Text style={st.hint}>Up to 10 colleagues. They get an alert. Patient details are never in the alert.</Text>
    </View>
  )
}

/** A reply or post with each tagged "@Dr. Name" as a link. */
export function MentionText({ text, people, style }: { text: string; people?: Array<{ name: string; slug: string; status?: string }> | null; style?: StyleProp<TextStyle> }) {
  const live = (people || []).filter(p => p.status !== 'pending' && p.slug)
  if (!live.length) return <Text style={style} selectable>{text}</Text>
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const names = live.map(p => p.name).sort((a, b) => b.length - a.length)
  const parts = text.split(new RegExp(`(@(?:${names.map(esc).join('|')}))`, 'g'))
  return (
    <Text style={style} selectable>
      {parts.map((part, i) => {
        const p = part.startsWith('@') ? live.find(x => `@${x.name}` === part) : null
        return p
          ? <Text key={i} style={st.mention} onPress={() => openDentist(p.slug)}>{part}</Text>
          : <Text key={i}>{part}</Text>
      })}
    </Text>
  )
}

/**
 * "With Dr X and Dr Y" under a case or post, and when I am tagged, my
 * controls behind ⋯ (approved mockup, screen 4). The tagger is never told.
 */
export function TaggedBar({ tags, myTag, byName, what, onChanged }: { tags?: TagPerson[]; myTag?: TagPerson | null; byName: string; what: 'case' | 'post'; onChanged: () => void }) {
  const [busy, setBusy] = useState(false)
  const live = (tags || []).filter(t => t.status === 'live')
  if (!live.length && !myTag) return null

  async function act(action: 'remove' | 'hide' | 'show' | 'approve' | 'stop') {
    if (!myTag || busy) return
    setBusy(true)
    try {
      await send(`/api/tags/${myTag.tagId}`, { action })
      if (action === 'stop') Alert.alert('Done', `You are removed, and ${byName} can't tag you again. You can undo this in Tag Settings.`)
      onChanged()
    } catch (e) {
      Alert.alert('Could not save', (e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function menu() {
    if (!myTag) return
    tap()
    showActions({
      title: `You are tagged in this ${what}`,
      message: `${byName} is not told what you choose.`,
      options: [
        ...(myTag.status === 'pending' ? [{ text: 'Approve', onPress: () => act('approve') }] : []),
        { text: `Remove Me From This ${what === 'case' ? 'Case' : 'Post'}`, onPress: () => act('remove') },
        ...(myTag.status === 'live' ? [{ text: myTag.hidden ? 'Show On My Profile' : 'Hide From My Profile', onPress: () => act(myTag.hidden ? 'show' : 'hide') }] : []),
        { text: `Stop ${byName} Tagging Me`, onPress: () => act('stop'), destructive: true },
      ],
    })
  }

  return (
    <View style={{ gap: 8 }}>
      {live.length > 0 && (
        <Text style={st.withLine}>
          With{' '}
          {live.map((t, i) => (
            <Text key={t.tagId}>
              {i > 0 ? (i === live.length - 1 ? ' and ' : ', ') : ''}
              <Text style={st.mention} onPress={() => openDentist(t.slug)}>{t.name}</Text>
            </Text>
          ))}
        </Text>
      )}
      {myTag && (
        <Pressable onPress={menu} style={st.mine} accessibilityRole="button" accessibilityLabel="Your tag options">
          <Text style={st.mineText}>{myTag.status === 'pending' ? `${byName} tagged you. It shows only after you approve.` : `You are tagged in this ${what}.`}</Text>
          {busy ? <ActivityIndicator size="small" color={C.teal} /> : <Ionicons name="ellipsis-horizontal" size={20} color={C.ink} />}
        </Pressable>
      )}
    </View>
  )
}

const st = StyleSheet.create({
  list: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 12, overflow: 'hidden' },
  listHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4 },
  listHeadText: { fontSize: 12.5, fontWeight: '700', color: C.mute },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, minHeight: 52 },
  personName: { fontSize: 14.5, fontWeight: '600', color: C.ink },
  personLine: { fontSize: 12.5, color: C.mute },
  empty: { fontSize: 13.5, color: C.mute, paddingHorizontal: 12, paddingBottom: 8 },
  invite: { borderTopWidth: 1, borderTopColor: C.line },
  plus: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.faint, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 13.5, fontWeight: '700', color: C.body },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 12, paddingRight: 8, minHeight: 34, borderRadius: 17, backgroundColor: '#EAF2FE' },
  chipText: { fontSize: 13.5, fontWeight: '500', color: C.ink },
  tagBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 36, borderRadius: 18, borderWidth: 1, borderColor: C.teal, backgroundColor: '#fff' },
  tagBtnText: { fontSize: 13.5, fontWeight: '700', color: C.teal },
  search: { height: 46, borderWidth: 1.5, borderColor: C.teal, borderRadius: 12, paddingHorizontal: 14, fontSize: 15.5, color: C.ink },
  hint: { fontSize: 12.5, color: C.mute, lineHeight: 17 },
  mention: { color: C.teal, fontWeight: '700' },
  withLine: { fontSize: 14.5, color: C.body, lineHeight: 21 },
  mine: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#EAF2FE', borderRadius: 12, paddingHorizontal: 12, minHeight: 48 },
  mineText: { flex: 1, fontSize: 14, fontWeight: '600', color: C.ink },
})
