// dentistIN Contests (5 Dec 2026; stage + podium redesign approved by Ashish
// 7 Dec 2026, mockup XRGqDyazrJtuBZFFqfT6zm): My Contest
// Dashboard (rank, likes, gap to the next place, Ask For Likes on my own
// WhatsApp) and the leaderboard with list chips (All India, my city, Endo,
// Prostho, Ortho, Implant, Female, Male, Students). Replaces Grow in the
// bottom bar when CONTESTS_ENABLED is on. Same data as dentistinindia.in/contests.
import { useCallback, useEffect, useState } from 'react'
import { Alert, FlatList, Image, Linking, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { C } from '../lib/theme'
import { webUrl } from '../lib/config'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { count } from '../lib/format'

/** Rank card picture straight to the share sheet (WhatsApp Status etc., 7 Dec 2026), not the browser. */
async function shareCard(url: string, name: string) {
  tap()
  try {
    const file = new File(Paths.cache, `${name}.png`)
    if (file.exists) file.delete()
    const got = await File.downloadFileAsync(url, file, { headers: { 'X-DentistIn-App': 'native' }, idempotent: true })
    await Sharing.shareAsync(got.uri, { mimeType: 'image/png', dialogTitle: 'Share My Rank Card' })
  } catch {
    Linking.openURL(url).catch(() => {})
  }
}

interface Row {
  rank: number; entryId: string; title: string; name: string; cityName: string | null
  likes: number; gap: number | null; mine: boolean; qualified?: boolean; liked: boolean; photo: string | null; caseId: string | null
  /** Followers this entrant needs (100, or 25 for a student; 12 Dec 2026). */
  need?: number
}
interface Data {
  enabled: boolean
  types: Array<{ slug: string; name: string }>
  type: { slug: string; name: string; reward_text: string | null } | null
  contest: { label: string; daysLeft: number; entriesOpen: boolean; likesOpen: boolean; entries_close_at?: string; likes_close_at?: string; announceAt?: string } | null
  inviteLink?: string | null
  excellence?: { entryId: string; title: string; name: string; reason: string | null } | null
  countdown?: { kind: 'likes' | 'winners'; label: string; at: string } | null
  tracks: Array<{ key: string; label: string }>
  track: string
  rows: Row[]; total: number; awarded: boolean
  me: { entryId: string; rank: number; likes: number; behind: number | null; asksLeft: number; followers?: number; prizeReady?: boolean } | null
  eligibility: { verified: boolean; followers: number; canEnter: boolean; canLike: boolean; prizeReady?: boolean; missing: string | null } | null
  rules: { minFollowers: number; maxAsks: number; minTrackEntries: number; maxEntries?: number; minWeekEntries?: number }
  /** Weekly challenge (9 Dec 2026): tabs show when on; week is set on the This Week board. */
  weeklyOn?: boolean
  week?: { label: string; name: string; end: string; minEntries: number; lastWinner: { entryId: string; title: string; name: string; cityName: string | null; likes: number; weekLabel: string } | null } | null
  entry?: { open: boolean; weekOnly: boolean } | null
  /** My College track (12 Dec 2026): Mr / Miss Dentist of the student's college. */
  college?: { name: string; minEntries: number; mr: CollegeTitle | null; miss: CollegeTitle | null } | null
}
interface CollegeTitle { entryId: string; name: string; title: string; likes: number }

const GREEN = '#16A34A'
const STAGE = '#0B3F73'
const GOLD = '#E0A526'
const day = (iso?: string) => iso ? new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' }) : ''
const initials = (n: string) => n.replace(/^Dr\.?\s+/i, '').split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase()

// Top 3 on plinths; empty places say "Your name here" until entries come in.
function Podium({ rows }: { rows: Row[] }) {
  const places = [{ r: rows[1], n: 2, h: 70, bg: '#9FB0C1' }, { r: rows[0], n: 1, h: 96, bg: '#D69E1C' }, { r: rows[2], n: 3, h: 54, bg: '#C4844A' }]
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }} accessibilityLabel="Top 3">
      {places.map(p => (
        <View key={p.n} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
          {p.r ? (p.r.photo ? <Image source={{ uri: p.r.photo }} style={st.av} /> : <View style={[st.av, { backgroundColor: C.tealDark }]}><Text style={st.avText}>{initials(p.r.name)}</Text></View>)
            : <View style={[st.av, st.avEmpty]}><Text style={{ fontSize: 22, color: C.mute, fontWeight: '800' }}>?</Text></View>}
          <Text style={{ fontSize: 13, fontWeight: '700', color: C.ink, textAlign: 'center' }} numberOfLines={1}>{p.r ? (p.r.mine ? 'You' : p.r.name) : 'Your name here'}</Text>
          <Text style={st.hint}>{p.r ? p.r.likes : 0} {p.r?.likes === 1 ? 'like' : 'likes'}</Text>
          <View style={{ alignSelf: 'stretch', height: p.h, backgroundColor: p.bg, borderTopLeftRadius: 10, borderTopRightRadius: 10, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontSize: 24, fontWeight: '800' }}>{p.n}</Text>
          </View>
        </View>
      ))}
    </View>
  )
}

function Fold({ title, lines }: { title: string; lines: string[] }) {
  const [open, setOpen] = useState(false)
  return (
    <View style={st.fold}>
      <Pressable onPress={() => { tap(); setOpen(o => !o) }} style={st.foldHead} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Text style={st.rulesTitle}>{title}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={C.mute} />
      </Pressable>
      {open ? <View style={{ gap: 6, paddingBottom: 12 }}>{lines.map((l, i) => <Text key={i} style={st.rule}>• {l}</Text>)}</View> : null}
    </View>
  )
}

// Ticking countdown: likes close, or (1st-2nd) last month's winners at 8 PM IST.
function Countdown({ label, at }: { label: string; at: string }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id) }, [])
  const s = Math.max(0, Math.floor((new Date(at).getTime() - now) / 1000))
  const parts = [[Math.floor(s / 86400), 'days'], [Math.floor((s % 86400) / 3600), 'hrs'], [Math.floor((s % 3600) / 60), 'min'], [s % 60, 'sec']] as const
  return (
    <View style={{ gap: 8 }} accessibilityLabel={label}>
      <Text style={{ color: '#F6D27A', fontSize: 13, fontWeight: '700' }}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {parts.map(([n, l]) => (
          <View key={l} style={st.cdBox}>
            <Text style={st.cdNum}>{l === 'days' ? n : String(n).padStart(2, '0')}</Text>
            <Text style={{ fontSize: 12, color: '#C4D6EA' }}>{l}</Text>
          </View>
        ))}
      </View>
    </View>
  )
}

// Race to 100: enter now, reach 100 followers by month end to win a prize.
function Race({ followers, min }: { followers: number; min: number }) {
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 14, fontWeight: '700', color: C.ink }}>Race to {min} Followers</Text>
        <Text style={{ fontSize: 14, fontWeight: '700', color: C.ink }}>{followers} / {min}</Text>
      </View>
      <View style={{ height: 8, backgroundColor: C.line, borderRadius: 4, overflow: 'hidden' }}>
        <View style={{ width: `${Math.min(100, Math.round(followers / min * 100))}%`, height: '100%', backgroundColor: C.tealDark }} />
      </View>
      <Text style={st.hint}>Reach {min} verified followers before the month ends and your entry can win a prize.</Text>
    </View>
  )
}
interface Candidate { id: string; name: string; cityName: string | null }

export default function Contests() {
  const params = useLocalSearchParams<{ view?: string }>()
  // This Week first (mockup 4CPPop7jQqfzh9H7DZqTpQ); the server ignores it while the weekly challenge is off.
  const [view, setView] = useState<'week' | 'month'>(params.view === 'month' ? 'month' : 'week')
  const [type, setType] = useState<string | null>(null)
  const [track, setTrack] = useState<string | null>(null)
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [asking, setAsking] = useState(false)
  const [liking, setLiking] = useState<string | null>(null)
  const [picker, setPicker] = useState<{ people: Candidate[] | null; picked: string[] } | null>(null)

  const load = useCallback(async (ty: string | null, tr: string | null, vw: 'week' | 'month') => {
    try {
      const p = new URLSearchParams()
      if (vw === 'week') p.set('view', 'week')
      if (ty) p.set('type', ty)
      if (tr) p.set('track', tr)
      setData(await api<Data>(`/api/contests?${p.toString()}`))
      setError(null)
    } catch (e) { setError((e as Error).message) } finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load(type, track, view) }, [load, type, track, view]))

  // WhatsApp: the dentist's own number, so no limit (Ashish, 5 Dec 2026).
  const share = async () => {
    if (!data?.me) return
    try {
      const r = await send<{ url: string }>(`/api/contests/entries/${data.me.entryId}/share`)
      await Linking.openURL(r.url)
    } catch (e) { Alert.alert('Share on WhatsApp', (e as Error).message) }
  }

  // Inside dentistIN: pick up to 5 colleagues per entry; each gets an alert.
  const openPicker = async () => {
    if (!data?.me) return
    setPicker({ people: null, picked: [] })
    try {
      const r = await api<{ asksLeft: number; candidates: Candidate[] }>(`/api/contests/entries/${data.me.entryId}/ask`)
      setPicker({ people: r.candidates, picked: [] })
      setData(d => d && d.me ? { ...d, me: { ...d.me, asksLeft: r.asksLeft } } : d)
    } catch (e) { setPicker(null); Alert.alert('Ask colleagues', (e as Error).message) }
  }
  const togglePick = (id: string) => setPicker(p => {
    if (!p) return p
    const left = data?.me?.asksLeft ?? 0
    return { ...p, picked: p.picked.includes(id) ? p.picked.filter(x => x !== id) : p.picked.length >= left ? p.picked : [...p.picked, id] }
  })
  const sendAsks = async () => {
    if (!data?.me || !picker?.picked.length) return
    setAsking(true)
    try {
      const r = await send<{ sent: number; asksLeft: number }>(`/api/contests/entries/${data.me.entryId}/ask`, { dentistIds: picker.picked })
      setData(d => d && d.me ? { ...d, me: { ...d.me, asksLeft: r.asksLeft } } : d)
      setPicker(null)
      Alert.alert('Ask colleagues', `Asked ${r.sent} ${r.sent === 1 ? 'colleague' : 'colleagues'} in dentistIN.`)
    } catch (e) { Alert.alert('Ask colleagues', (e as Error).message) } finally { setAsking(false) }
  }

  const like = async (r: Row) => {
    setLiking(r.entryId)
    try {
      const res = await send<{ liked: boolean }>(`/api/contests/entries/${r.entryId}/like`)
      setData(d => d && { ...d, rows: d.rows.map(x => x.entryId === r.entryId ? { ...x, liked: res.liked, likes: x.likes + (res.liked ? 1 : -1) } : x) })
    } catch (e) { Alert.alert('Like', (e as Error).message) } finally { setLiking(null) }
  }

  const c = data?.contest
  const wk = data?.week ?? null
  const canEnter = wk ? !!data?.entry?.open : !!c?.entriesOpen
  const typeLabel = (n: string) => wk ? n.replace(/of the Month/i, 'of the Week') : n
  const trackName = data?.tracks.find(t => t.key === data.track)?.label || 'All India'

  const header = data && data.enabled && c ? (
    <View style={{ gap: 12, marginBottom: 6 }}>
      {data.weeklyOn ? (
        <View style={st.seg} accessibilityRole="tablist">
          {(['week', 'month'] as const).map(v => (
            <Pressable key={v} onPress={() => { tap(); setView(v) }} style={[st.segBtn, (v === 'week') === !!wk && st.segOn]} accessibilityRole="tab" accessibilityState={{ selected: (v === 'week') === !!wk }}>
              <Text style={[st.segText, (v === 'week') === !!wk && { color: C.ink }]}>{v === 'week' ? 'This Week' : 'This Month'}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
        {data.types.map(t => <Chip key={t.slug} label={typeLabel(t.name)} on={t.slug === data.type?.slug} onPress={() => { setType(t.slug); setTrack(null) }} />)}
      </ScrollView>
      <View style={st.hero}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: '#F6D27A', fontSize: 13, fontWeight: '700' }}>{wk ? `Weekly Challenge · ${wk.label}` : c.label} · All India</Text>
            <Text style={st.heroTitle}>{wk ? wk.name : data.type?.name}</Text>
          </View>
          <View style={st.trophy}><Ionicons name="trophy" size={44} color={GOLD} /></View>
        </View>
        {wk ? (
          <Text style={{ color: '#DBE8F6', fontSize: 14.5, lineHeight: 21 }}>
            Post this week. No follower minimum. <Text style={{ color: '#fff', fontWeight: '700' }}>Most likes from verified dentists by Sunday 8 PM wins Week’s Best.</Text> Your entry stays in {data.type?.name} too, with the same likes.
          </Text>
        ) : (
          <Text style={{ color: '#DBE8F6', fontSize: 14.5, lineHeight: 21 }}>
            Dentists across India like your entry. <Text style={{ color: '#fff', fontWeight: '700' }}>Most likes from verified dentists wins.</Text>{data.type?.reward_text ? ` ${data.type.reward_text}` : ''}
          </Text>
        )}
        {data.countdown ? <Countdown label={data.countdown.label} at={data.countdown.at} /> : null}
        <Text style={{ color: '#C4D6EA', fontSize: 13 }}>{wk ? `Week’s Best picked Sunday 8 PM · needs ${wk.minEntries}+ entries${data.entry?.weekOnly ? ' · new entries count for this week only' : ''}` : c.entriesOpen ? `Entries close ${day(c.entries_close_at)} · winners live ${day(c.announceAt)}, 8 PM` : `Entries closed · winners live ${day(c.announceAt)}, 8 PM`}</Text>
        {data.me ? (
          <View style={st.meCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={st.hint}>Your rank in {trackName}</Text>
              <Text style={st.hint}>{data.me.likes} verified likes</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
              <Text style={st.rank}>#{data.me.rank}</Text>
              <Text style={{ fontSize: 14, color: C.body }}>of {count(data.total, 'entry', 'entries')}</Text>
            </View>
            <Text style={st.gap}>{data.me.behind === null ? 'You are leading. Keep sharing.' : `${data.me.behind} ${data.me.behind === 1 ? 'like' : 'likes'} behind #${data.me.rank - 1}.`}</Text>
            {!wk && data.me.prizeReady === false ? <Race followers={data.me.followers ?? 0} min={data.rules.minFollowers} /> : null}
            <Button kind="ghost" label="Share My Rank Card" onPress={() => {
              const q = data.track && data.track !== 'national' ? `track=${encodeURIComponent(data.track)}&` : ''
              shareCard(webUrl(`/api/og/contest/${data.me!.entryId}?${q}format=story`), `rank-${data.me!.entryId}`)
            }} />
            {c.likesOpen && (
              <>
                <Pressable onPress={() => { tap(); share() }} style={st.ask} accessibilityRole="button">
                  <Ionicons name="logo-whatsapp" size={18} color="#fff" />
                  <Text style={st.askText}>Share On WhatsApp</Text>
                </Pressable>
                <Button kind="ghost" label={data.me.asksLeft > 0 ? `Ask Colleagues In dentistIN · ${data.me.asksLeft} Left` : 'All 5 In-App Asks Used'} disabled={data.me.asksLeft <= 0} onPress={() => (picker ? setPicker(null) : openPicker())} />
                {picker ? (
                  <View style={{ gap: 6 }}>
                    {picker.people === null ? <Skeleton style={{ height: 44, borderRadius: 10 }} />
                      : picker.people.length === 0 ? <Text style={st.hint}>No verified colleagues to ask yet. Follow colleagues, or share on WhatsApp.</Text>
                      : (
                        <>
                          <Text style={st.hint}>Pick up to {data.me.asksLeft}. They get a dentistIN alert.</Text>
                          {picker.people.slice(0, 30).map(p => {
                            const on = picker.picked.includes(p.id)
                            return (
                              <Pressable key={p.id} onPress={() => { tap(); togglePick(p.id) }} style={st.pick} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                                <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? C.tealDark : C.faint} />
                                <Text style={{ flex: 1, fontSize: 14.5, color: C.ink }} numberOfLines={1}>{p.name}{p.cityName ? ` · ${p.cityName}` : ''}</Text>
                              </Pressable>
                            )
                          })}
                          <Button label={picker.picked.length ? `Send To ${picker.picked.length} ${picker.picked.length === 1 ? 'Colleague' : 'Colleagues'}` : 'Pick Colleagues'} busy={asking} disabled={!picker.picked.length} onPress={sendAsks} />
                        </>
                      )}
                  </View>
                ) : null}
              </>
            )}
          </View>
        ) : canEnter ? (
          <View style={st.meCard}>
            {data.eligibility && !data.eligibility.canEnter ? (
              <Text style={{ fontSize: 14, color: C.body, lineHeight: 20 }}>{data.eligibility.missing}</Text>
            ) : (
              <Text style={{ fontSize: 14, color: C.body, lineHeight: 20 }}>{wk ? 'Enter a case or photo this week. Most likes from verified dentists by Sunday 8 PM wins Week’s Best.' : 'Enter one of this month’s cases or photos. Most likes from verified dentists wins.'}</Text>
            )}
            {!wk && data.eligibility?.canEnter && data.eligibility.prizeReady === false ? <Race followers={data.eligibility.followers} min={data.rules.minFollowers} /> : null}
            <Button label={data.eligibility?.verified === false ? 'Get Verified' : wk ? 'Enter This Week' : 'Enter This Month'} onPress={() => { if (data.eligibility?.verified === false) router.push({ pathname: '/verify', params: { next: '/contests' } }); else router.push({ pathname: '/contest-enter', params: { type: data.type?.slug || '' } }) }} />
          </View>
        ) : null}
      </View>
      {data.excellence ? (
        <Card style={{ gap: 4, borderColor: '#C9A44C', backgroundColor: '#FFFBEB' }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: '#9A6700' }}>Clinical Excellence · picked by dentistIN</Text>
          <Text style={st.rowTitle}>{data.excellence.title}</Text>
          <Text style={st.hint}>{data.excellence.name}{data.excellence.reason ? ` · ${data.excellence.reason}` : ''}</Text>
        </Card>
      ) : null}
      {data.college ? (
        <Card style={{ gap: 6, borderColor: C.orange, backgroundColor: '#FDF0E6' }}>
          <Text style={{ fontSize: 14, fontWeight: '800', color: C.ink }}>Mr Dentist and Miss Dentist · {data.college.name}</Text>
          {data.college.mr || data.college.miss ? ([['Mr Dentist', data.college.mr], ['Miss Dentist', data.college.miss]] as const).map(([label, t]) => t ? (
            <Pressable key={label} onPress={() => { tap(); Linking.openURL(webUrl(`/contests/e/${t.entryId}`)).catch(() => {}) }}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: '#9A3412' }}>{label}{data.contest?.likesOpen ? ' so far' : ''}</Text>
              <Text style={st.rowTitle}>{t.name}</Text>
              <Text style={st.hint}>{t.title} · {t.likes} {t.likes === 1 ? 'like' : 'likes'}</Text>
            </Pressable>
          ) : null) : (
            <Text style={st.hint}>The top man and top woman of your college by likes this month. Starts once {data.college.minEntries} students of your college have entered ({data.total} so far). Invite your classmates.</Text>
          )}
        </Card>
      ) : null}
      {wk?.lastWinner ? (
        <Card style={{ gap: 4, borderColor: C.orange, backgroundColor: '#FDF0E6' }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: C.ink }}>Last Week’s Best · {wk.lastWinner.weekLabel}</Text>
          <Text style={st.rowTitle}>{wk.lastWinner.title}</Text>
          <Text style={st.hint}>{wk.lastWinner.name}{wk.lastWinner.cityName ? ` · ${wk.lastWinner.cityName}` : ''} · {count(wk.lastWinner.likes, 'like')}</Text>
        </Card>
      ) : null}
      <Card style={{ gap: 10 }}>
        <Text style={st.rulesTitle}>How It Works</Text>
        {(wk ? [
          ['document-text', '#1877F2', 'Post this week', 'Enter a case or photo. Entries made Monday to Sunday 8 PM count for this week.'],
          ['heart', C.orange, 'Collect likes', 'Only likes from verified dentists given this week count. No follower minimum.'],
          ['star', C.navy, 'Week’s Best, Sunday 8 PM', 'A badge on your profile and 7 days on everyone’s Home. Your entry stays in the month.'],
        ] : [
          ['document-text', '#1877F2', 'Post a case or photo', `Any one from this month. Up to ${data.rules.maxEntries ?? 5} entries.`],
          ['heart', GOLD, 'Collect likes', 'Share on your WhatsApp as often as you like. Only verified dentists’ likes count.'],
          ['trophy', GREEN, 'Win on the 2nd', 'Winners go live on the 2nd of next month at 8 PM, with a share card.'],
        ]).map(([icon, col, t, d], i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <View style={[st.stepIcon, { backgroundColor: `${col}22` }]}><Ionicons name={icon as 'heart'} size={20} color={col} /></View>
            <View style={{ flex: 1 }}><Text style={{ fontSize: 14.5, fontWeight: '700', color: C.ink }}>{i + 1}. {t}</Text><Text style={st.hint}>{d}</Text></View>
          </View>
        ))}
      </Card>
      <Text style={st.section}>Leaderboard</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
        {data.tracks.map(t => <Chip key={t.key} label={t.label} on={t.key === data.track} onPress={() => setTrack(t.key)} />)}
      </ScrollView>
      <Podium rows={data.rows} />
    </View>
  ) : null

  const footer = data && data.enabled && c ? (
    <View style={{ gap: 10, marginTop: 6 }}>
      <Text style={st.hint}>Verified likes only · {data.total} {data.total === 1 ? 'entry' : 'entries'}{wk ? (data.awarded ? '' : ` · Week’s Best needs ${wk.minEntries} entries`) : data.awarded ? '' : ` · Awarded once this list has ${data.rules.minTrackEntries} entries`}</Text>
      {wk ? null : <Text style={st.section}>What You Can Win</Text>}
      {(wk ? [] : [
        ['1', '#C98E12', 'Popular Winner', data.type?.reward_text || 'Cash, dental materials or equipment.'],
        ['★', '#1877F2', 'Clinical Excellence', 'Picked by dentistIN for result, records, write-up and teaching value.'],
        ['3', '#8EA0B2', 'Top 3 in each list', `Featured page, certificate and a rank share card. Lists with ${data.rules.minTrackEntries}+ entries are awarded.`],
      ]).map(([m, col, t, d]) => (
        <Card key={t} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
          <View style={[st.medal, { backgroundColor: col }]}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>{m}</Text></View>
          <View style={{ flex: 1 }}><Text style={{ fontSize: 15, fontWeight: '800', color: C.ink }}>{t}</Text><Text style={[st.hint, { lineHeight: 18 }]}>{d}</Text></View>
        </Card>
      ))}
      {data.inviteLink ? (
        <View style={st.invite}>
          <Text style={{ color: '#fff', fontSize: 17, fontWeight: '800' }}>More colleagues, more likes</Text>
          <Text style={{ color: '#C4D6EA', fontSize: 14, lineHeight: 20 }}>Every verified colleague you bring can like your entry.</Text>
          <Pressable onPress={() => { tap(); Share.share({ message: `Hi, I'm in dentistIN's ${data.type?.name || 'Contests'} for dentists across India. Join free, get verified and you can like my entry and enter yours:\n${data.inviteLink}` }).catch(() => {}) }} style={st.goldBtn} accessibilityRole="button">
            <Text style={st.goldText}>Invite A Colleague</Text>
          </Pressable>
        </View>
      ) : null}
      <Text style={st.section}>Rules</Text>
      <Fold title="How winners are picked" lines={[
        'Popular Winner: no judges. Most likes from dentists with the verification badge wins. Students count too. A tie goes to the entry that got there first.',
        'Clinical Excellence: picked by dentistIN. Later a jury of dentists with 25+ cases and 500+ followers takes over; nobody judges their own entry.',
      ]} />
      <Fold title="Who can enter and win" lines={[
        'To enter: the verification badge.',
        `To win a prize: ${data.rules.minFollowers} verified followers by the time likes close (Race to ${data.rules.minFollowers}).`,
        `Only entries posted this month count. Up to ${data.rules.maxEntries ?? 5} entries a month.`,
      ]} />
      {data.weeklyOn ? <Fold title="Weekly challenge" lines={[
        'Same contests and lists as the month. A week runs from Sunday 8 PM to the next Sunday 8 PM, India time.',
        'Entries made in the week count. Only likes from verified dentists given that week count for the week. The same like also counts for the month.',
        `No follower minimum for the week. The week’s #1 in All India wins Week’s Best once the week has ${data.rules.minWeekEntries ?? 3}+ entries and at least one like.`,
        'Week’s Best is recognition only: a badge on your profile and 7 days on Home. No cash or goods.',
        `A weekly entry is also your entry for the month and uses one of your ${data.rules.maxEntries ?? 5} monthly entries. After the 25th, new entries count for their week only.`,
      ]} /> : null}
      <Fold title="Likes and fair play" lines={[
        'One like per dentist per entry, none on your own.',
        `Share on WhatsApp as often as you like. Inside dentistIN you can ask up to ${data.rules.maxAsks} colleagues per entry each month.`,
        'Like spikes and accounts that only like each other are checked before results.',
      ]} />
      <View style={st.privacy}>
        <Ionicons name="lock-closed-outline" size={16} color={C.mute} />
        <Text style={[st.hint, { flex: 1 }]}>Others see only name, city, entry and like count. Who liked, follower lists and contact details stay private.</Text>
      </View>
    </View>
  ) : null

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Contests" />
      {error && !data ? (
        <View style={{ padding: 14 }}><Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={() => load(type, track, view)} /></Card></View>
      ) : !data ? (
        <View style={{ padding: 14, gap: 10 }}>{[0, 1, 2, 3, 4].map(i => <Skeleton key={i} style={{ height: 72, borderRadius: 14 }} />)}</View>
      ) : !data.enabled ? (
        <View style={{ padding: 14 }}><Card><Text style={{ color: C.body, fontSize: 15, lineHeight: 22 }}>Contests open soon: Case of the Month and Dental Photo of the Month, for verified dentists across India.</Text></Card></View>
      ) : (
        <FlatList
          data={data.rows}
          keyExtractor={r => r.entryId}
          contentContainerStyle={{ padding: 14, paddingBottom: 40, gap: 8 }}
          ListHeaderComponent={header}
          ListFooterComponent={footer}
          ListEmptyComponent={
            <View style={st.emptyCall}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: C.ink }}>Be the first on the board</Text>
              <Text style={[st.hint, { textAlign: 'center' }]}>The first entries get the most days to collect likes.</Text>
            </View>
          }
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(type, track, view) }} colors={[C.tealDark]} />}
          renderItem={({ item: r }) => (
            <Pressable onPress={() => { if (r.caseId) { tap(); router.push(`/case/${r.caseId}`) } }} style={[st.row, r.mine && st.rowMine]} accessibilityLabel={`Rank ${r.rank}, ${r.title}, ${r.likes} likes`}>
              <Text style={[st.rowRank, r.rank <= 3 && { color: '#9A6700' }]}>{r.rank}</Text>
              {r.photo ? <Image source={{ uri: r.photo }} style={st.thumb} /> : <View style={st.thumb} />}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.rowTitle} numberOfLines={1}>{r.title}</Text>
                <Text style={st.hint} numberOfLines={1}>{r.mine ? 'You' : r.name}{r.cityName ? ` · ${r.cityName}` : ''}{r.qualified === false ? ` · Race to ${r.need ?? data.rules.minFollowers}` : ''}</Text>
              </View>
              <View style={{ alignItems: 'flex-end', minWidth: 52 }}>
                <Text style={st.rowLikes}>{r.likes}</Text>
                <Text style={st.hint}>{r.gap === null ? 'Leader' : `-${r.gap}`}</Text>
              </View>
              {!r.mine && c?.likesOpen && data.eligibility?.canLike ? (
                <Pressable onPress={() => { tap(); like(r) }} disabled={liking === r.entryId} hitSlop={8} style={st.likeBtn} accessibilityLabel={r.liked ? 'Unlike' : 'Like'} accessibilityState={{ selected: r.liked }}>
                  <Ionicons name={r.liked ? 'heart' : 'heart-outline'} size={22} color={r.liked ? C.red : C.mute} />
                </Pressable>
              ) : null}
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  seg: { flexDirection: 'row', backgroundColor: C.line, borderRadius: 12, padding: 4, gap: 4 },
  segBtn: { flex: 1, minHeight: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#fff' },
  segText: { fontSize: 14, fontWeight: '700', color: C.mute },
  hero: { backgroundColor: STAGE, borderRadius: 16, padding: 16, gap: 12 },
  heroTitle: { color: '#fff', fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  trophy: { width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  cdBox: { flex: 1, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', borderRadius: 10, paddingVertical: 6, alignItems: 'center' },
  cdNum: { fontSize: 24, fontWeight: '800', color: '#fff' },
  section: { fontSize: 18, fontWeight: '800', color: C.ink, marginTop: 6 },
  stepIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  av: { width: 54, height: 54, borderRadius: 27, borderWidth: 3, borderColor: GOLD, alignItems: 'center', justifyContent: 'center' },
  avText: { color: '#fff', fontWeight: '800', fontSize: 17 },
  avEmpty: { borderStyle: 'dashed', borderWidth: 2, borderColor: C.faint },
  emptyCall: { borderWidth: 2, borderStyle: 'dashed', borderColor: C.line, borderRadius: 14, padding: 18, alignItems: 'center', gap: 4 },
  medal: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  invite: { backgroundColor: STAGE, borderRadius: 16, padding: 16, gap: 8 },
  goldBtn: { minHeight: 46, borderRadius: 10, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  goldText: { color: '#1B1300', fontSize: 15, fontWeight: '800' },
  fold: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14 },
  foldHead: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroPill: { color: '#fff', fontSize: 13, backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  meCard: { backgroundColor: '#fff', borderRadius: 14, padding: 14, gap: 8 },
  rank: { fontSize: 40, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  gap: { fontSize: 14, fontWeight: '700', color: '#15803D' },
  ask: { minHeight: 46, borderRadius: 10, backgroundColor: GREEN, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  askText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  chips: { gap: 8, paddingRight: 8 },
  hint: { fontSize: 13, color: C.mute },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 10 },
  rowMine: { borderColor: GREEN, borderWidth: 2, backgroundColor: '#ECFDF3' },
  rowRank: { width: 26, fontSize: 16, fontWeight: '800', color: C.body },
  thumb: { width: 48, height: 48, borderRadius: 8, backgroundColor: C.line },
  rowTitle: { fontSize: 14.5, fontWeight: '700', color: C.ink },
  rowLikes: { fontSize: 16, fontWeight: '800', color: C.ink },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  likeBtn: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  rulesTitle: { fontSize: 15, fontWeight: '800', color: C.ink },
  rule: { fontSize: 13.5, color: C.body, lineHeight: 19 },
  privacy: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', paddingHorizontal: 2 },
})
