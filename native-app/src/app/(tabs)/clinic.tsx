// Clinic tab v2 (approved design, 3 Dec 2026).
// - Today / Patients / Bills at the top, a Mon-Sun week strip under it.
// - The day as a timeline: time on the left, a card per patient with the
//   plan sitting, money due and lab work. Arrived patients get a green bar.
// - New online bookings sit in the timeline as yellow cards with Accept and
//   Other Time. Requests on other days show in a banner above the day.
// - Swipe a booked card left for Done or Move. Tap a card for everything
//   else (Arrived, No-show, Start Visit, Patient File, Call, WhatsApp, Cancel).
// - Walk-in is the floating button. The clinic tools moved to Me.
// Status changes use the website's own route, so the patient gets the same
// confirmation / cancellation messages as from the dashboard.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Alert, Animated, AppState, Linking, PanResponder, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { showActions } from '../../components/ActionSheet'
import { Button, Card, Skeleton, tap } from '../../components/ui'
import { api, send } from '../../lib/api'
import { useHome } from '../../lib/useHome'
import { can } from '../../lib/role'
import { slot } from '../../lib/format'
import { C, R } from '../../lib/theme'
import { MeButton } from '../../components/MeButton'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { addDays, longDate, weekStart, whatsappUrl, type Appt, type ClinicDay } from '../../lib/clinic'
import Patients from '../patients'
import Bills from '../bills'

type View_ = 'today' | 'patients' | 'bills'

/** A card the dentist closed: hidden for 7 days, then back (7 Dec 2026). */
function useWeekHidden(key: string): [boolean, () => void] {
  const [hidden, setHidden] = useState(true)
  useEffect(() => {
    AsyncStorage.getItem(key).then(v => setHidden(!!v && Date.now() - Number(v) < 7 * 86400e3)).catch(() => setHidden(false))
  }, [key])
  const hide = useCallback(() => { setHidden(true); AsyncStorage.setItem(key, String(Date.now())).catch(() => {}) }, [key])
  return [hidden, hide]
}

function CloseX({ onPress, label }: { onPress: () => void; label: string }) {
  return (
    <Pressable onPress={() => { tap(); onPress() }} hitSlop={10} accessibilityRole="button" accessibilityLabel={label} style={{ padding: 2 }}>
      <Ionicons name="close" size={18} color={C.faint} />
    </Pressable>
  )
}
const GREEN = '#16A34A'

export default function Clinic() {
  const home = useHome()
  const staff = home.data?.staff ?? null
  const showBills = can(staff, ['reception'])
  const [date, setDate] = useState<string | null>(null)
  const [data, setData] = useState<ClinicDay | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [view, setView] = useState<View_>('today')
  const [showRequests, setShowRequests] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [setupHidden, hideSetup] = useWeekHidden('din-hide-setup-card')
  const [growHidden, hideGrow] = useWeekHidden('din-hide-grow-card')
  const params = useLocalSearchParams<{ view?: string; date?: string }>()
  // Home's Requests tile: open the day view with the waiting requests shown.
  useEffect(() => { if (params.view === 'requests') { setView('today'); setShowRequests(true); router.setParams({ view: undefined }) } }, [params.view])
  // Home's Today tile and Open Clinic: always today, not the last day looked at (7 Dec 2026).
  useEffect(() => { if (params.view === 'today') { setView('today'); setDate(null); router.setParams({ view: undefined }) } }, [params.view])
  // From the week calendar: open that day.
  useEffect(() => { if (params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)) { setView('today'); setDate(params.date); router.setParams({ date: undefined }) } }, [params.date])

  const load = useCallback(async (d: string | null) => {
    try {
      const r = await api<ClinicDay>(`/api/app/clinic${d ? `?date=${d}` : ''}`)
      setData(r)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setRefreshing(false)
    }
  }, [])
  useFocusEffect(useCallback(() => { load(date) }, [date, load]))
  // Back in the app after a while (7 Dec 2026): load the day again so new
  // bookings and changes show without a pull-down.
  useEffect(() => {
    const sub = AppState.addEventListener('change', st => { if (st === 'active') load(date) })
    return () => sub.remove()
  }, [date, load])
  const notToday = !!data && data.date !== data.today

  const shown = data?.date ?? date
  const week = useMemo(() => (shown ? Array.from({ length: 7 }, (_, i) => addDays(weekStart(shown), i)) : []), [shown])

  async function setStatus(a: Appt, status: string, okText: string) {
    setBusyId(a.id)
    setOpenId(null)
    try {
      await send(`/api/dentist/appointments/${a.id}`, { status }, 'PATCH')
      await load(date)
      home.reload()
      tap()
    } catch (e) {
      Alert.alert(`Could not ${okText}`, (e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  async function setArrived(a: Appt, arrived: boolean) {
    setBusyId(a.id)
    try {
      await send('/api/app/clinic/arrived', { id: a.id, arrived })
      await load(date)
      tap()
    } catch (e) {
      Alert.alert('Could not update', (e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  function confirmCancel(a: Appt, decline = false) {
    Alert.alert(decline ? 'Decline this booking?' : 'Cancel this appointment?', `${a.patientName} will get a message that it is cancelled.`, [
      { text: 'Keep', style: 'cancel' },
      { text: decline ? 'Decline' : 'Cancel It', style: 'destructive', onPress: () => setStatus(a, 'cancelled', decline ? 'decline' : 'cancel') },
    ])
  }

  function moveIt(a: Appt) {
    setOpenId(null)
    router.push({ pathname: '/move', params: { id: a.id, name: a.patientName, date: a.date, time: a.time || '' } })
  }

  function actions(a: Appt) {
    tap()
    setOpenId(null)
    const live = a.status === 'pending' || a.status === 'confirmed'
    type Opt = { text: string; run: () => void; destructive?: boolean; top?: boolean; pair?: boolean }
    const opts: Opt[] = []
    // The two things done most go on top as big buttons (4 Dec 2026).
    if (a.status === 'pending') opts.push({ text: 'Accept Booking', run: () => setStatus(a, 'confirmed', 'accept'), top: true })
    if (a.patientId && a.status !== 'cancelled' && a.status !== 'pending') opts.push({ text: 'Start Visit', run: () => router.push(`/visit/${a.patientId}`), top: true })
    if (a.status === 'confirmed') opts.push(a.arrived
      ? { text: 'Not Arrived Yet', run: () => setArrived(a, false), top: true }
      : { text: 'Mark Arrived', run: () => setArrived(a, true), top: true })
    if (a.phone) {
      opts.push({ text: 'Call', run: () => Linking.openURL(`tel:${a.phone}`), pair: true })
      opts.push({ text: 'WhatsApp', run: () => Linking.openURL(whatsappUrl(a.phone!)), pair: true })
    }
    if (a.status === 'confirmed' || a.status === 'no_show') opts.push({ text: 'Mark Done', run: () => setStatus(a, 'completed', 'mark done') })
    if (live) opts.push({ text: 'Move to Another Time', run: () => moveIt(a) })
    if (a.patientId) opts.push({ text: 'Patient File', run: () => router.push(`/patient/${a.patientId}`) })
    // Online bookings may not be linked to a patient yet: look them up by number.
    else if (a.phone) opts.push({ text: 'Find Patient File', run: () => router.push({ pathname: '/patients', params: { q: a.phone!.replace(/\D/g, '').slice(-10) } }) })
    if (live) opts.push({ text: 'No-show', run: () => setStatus(a, 'no_show', 'mark no-show') })
    if (live) opts.push({ text: a.status === 'pending' ? 'Decline Booking' : 'Cancel Appointment', run: () => confirmCancel(a, a.status === 'pending'), destructive: true })
    showActions({
      title: `${a.patientName}${a.time ? ` · ${slot(a.time)}` : ''}`,
      message: [a.treatment, a.notes].filter(Boolean).join(' · ') || undefined,
      options: opts.map(o => ({ text: o.text, onPress: o.run, destructive: o.destructive, top: o.top, pair: o.pair })),
    })
  }

  // Requests waiting on other days than the one shown (that day's own
  // requests are already in its timeline).
  const otherRequests = useMemo(() => (data ? data.requests.filter(r => r.date !== data.date) : []), [data])
  const segs: Array<[View_, string]> = [['today', 'Today'], ['patients', 'Patients'], ...(showBills ? [['bills', 'Bills'] as [View_, string]] : [])]

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <View style={st.bar}>
        <View style={st.titleRow}>
          {staff ? null : <MeButton size={34} />}
          <Text style={[st.title, { flex: 1 }]}>Clinic</Text>
          <Pressable onPress={() => { tap(); setView('patients') }} hitSlop={10} style={st.icon} accessibilityLabel="Search Patients">
            <Ionicons name="search" size={24} color={C.ink} />
          </Pressable>
        </View>
        <View style={st.seg}>
          {segs.map(([v, label]) => (
            <Pressable key={v} onPress={() => { tap(); setView(v); if (v === 'today') setDate(null) }} style={[st.segBtn, view === v && st.segOn]} accessibilityState={{ selected: view === v }}>
              <Text style={[st.segText, view === v && { color: C.ink }]}>{v === 'today' && notToday && data ? shortDay(data.date) : label}</Text>
            </Pressable>
          ))}
        </View>
        {view === 'today' && week.length > 0 && data ? (
          <View style={st.week}>
            <Pressable onPress={() => { tap(); setDate(addDays(week[0], -7)) }} hitSlop={8} style={st.chev} accessibilityLabel="Previous Week">
              <Ionicons name="chevron-back" size={18} color={C.faint} />
            </Pressable>
            {week.map((d, i) => {
              const on = d === data.date
              const dt = new Date(`${d}T00:00:00Z`)
              return (
                <Pressable key={d} onPress={() => { tap(); setDate(d) }} style={[st.day, on && st.dayOn]} accessibilityState={{ selected: on }}
                  accessibilityLabel={longDate(d)}>
                  <Text style={[st.dayTop, on && { color: '#D9EDFB' }, d === data.today && !on && { color: C.tealDark }]}>{dt.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })}</Text>
                  <Text style={[st.dayNum, on && { color: '#fff' }, i === 6 && !on && { color: C.faint }]}>{dt.getUTCDate()}</Text>
                </Pressable>
              )
            })}
            <Pressable onPress={() => { tap(); setDate(addDays(week[0], 7)) }} hitSlop={8} style={st.chev} accessibilityLabel="Next Week">
              <Ionicons name="chevron-forward" size={18} color={C.faint} />
            </Pressable>
          </View>
        ) : null}
      </View>

      {view === 'patients' ? <Patients embedded /> : view === 'bills' ? <Bills embedded /> : (
        <ScrollView
          contentContainerStyle={{ padding: 14, paddingBottom: 110 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(date); home.reload() }} colors={[C.tealDark]} />}
          onScrollBeginDrag={() => setOpenId(null)}
        >
          {error && !data ? (
            <Card style={{ gap: 10 }}><Text style={{ color: C.body, fontSize: 14.5 }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={() => load(date)} /></Card>
          ) : !data ? (
            <View style={{ gap: 12 }}>{[0, 1, 2, 3].map(i => <Skeleton key={i} style={{ height: 84, borderRadius: 18, marginLeft: 66 }} />)}</View>
          ) : (
            <>
              {!staff && !setupHidden && typeof data.setupPct === 'number' && data.setupPct < 100 ? (
                <Pressable onPress={() => { tap(); router.push('/setup') }} style={st.setupCard} accessibilityRole="button" accessibilityLabel={`Profile ${data.setupPct}% done. Finish your profile`}>
                  <Text style={st.setupPct}>{data.setupPct}%</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={st.setupTitle}>Finish Your Profile</Text>
                    <Text style={st.setupSub}>{data.setupPct >= 80 ? 'You’re live. One step to 100%' : 'Steps 1 to 4 put you live for patients'}</Text>
                  </View>
                  <CloseX onPress={hideSetup} label="Hide for a week" />
                </Pressable>
              ) : null}
              {/* Contests took Grow's place in the bar (5 Dec 2026): Grow's tools live here. */}
              {!staff && !growHidden && home.data?.contestsOn ? (
                <Pressable onPress={() => { tap(); router.push('/grow') }} style={st.setupCard} accessibilityRole="button" accessibilityLabel="Grow Your Practice">
                  <Ionicons name="rocket-outline" size={24} color={C.tealDark} />
                  <View style={{ flex: 1 }}>
                    <Text style={st.setupTitle}>Grow Your Practice</Text>
                    <Text style={st.setupSub}>Google booking button, badge and profile link</Text>
                  </View>
                  <CloseX onPress={hideGrow} label="Hide for a week" />
                </Pressable>
              ) : null}
              {otherRequests.length > 0 && (
                <View style={{ marginBottom: 14 }}>
                  <Pressable onPress={() => { tap(); setShowRequests(v => !v) }} style={st.reqBanner} accessibilityState={{ expanded: showRequests }}>
                    <Ionicons name="mail-unread-outline" size={18} color={C.amberInk} />
                    <Text style={st.reqBannerText}>{otherRequests.length === 1 ? '1 new booking request' : `${otherRequests.length} new booking requests`}</Text>
                    <Ionicons name={showRequests ? 'chevron-up' : 'chevron-down'} size={18} color={C.amberInk} />
                  </Pressable>
                  {showRequests && otherRequests.map(a => (
                    <View key={a.id} style={{ marginTop: 10 }}>
                      <RequestCard a={a} withDate busy={busyId === a.id} onPress={() => actions(a)}
                        onAccept={() => setStatus(a, 'confirmed', 'accept')} onOther={() => moveIt(a)} />
                    </View>
                  ))}
                </View>
              )}

              {notToday ? (
                <Pressable onPress={() => { tap(); setDate(null) }} style={st.backToday} accessibilityRole="button">
                  <Ionicons name="return-up-back" size={16} color={C.tealDark} />
                  <Text style={st.backTodayText}>Back to Today</Text>
                </Pressable>
              ) : null}
              <Text style={st.dayLine}>
                {longDate(data.date)}{data.closed ? ' · Closed' : ''}{data.counts.total ? ` · ${data.counts.total} booked${data.counts.done ? `, ${data.counts.done} done` : ''}` : ''}
              </Text>

              {data.appointments.length === 0 ? (
                <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 26 }}>
                  <Ionicons name="calendar-clear-outline" size={32} color={C.faint} />
                  <Text style={{ color: C.body, fontSize: 15 }}>No appointments on this day.</Text>
                </Card>
              ) : data.appointments.map(a => (
                <View key={a.id} style={st.line}>
                  <View style={st.timeCol}>
                    <Text style={st.time}>{clock(a.time)[0]}</Text>
                    <Text style={st.ampm}>{clock(a.time)[1]}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    {a.status === 'pending' ? (
                      <RequestCard a={a} busy={busyId === a.id} onPress={() => actions(a)}
                        onAccept={() => setStatus(a, 'confirmed', 'accept')} onOther={() => moveIt(a)} />
                    ) : (
                      <SwipeCard id={a.id} enabled={a.status === 'confirmed'} openId={openId} setOpenId={setOpenId}
                        onDone={() => setStatus(a, 'completed', 'mark done')} onMove={() => moveIt(a)}>
                        <ApptCard a={a} busy={busyId === a.id} onPress={() => actions(a)} />
                      </SwipeCard>
                    )}
                  </View>
                </View>
              ))}
              {data.appointments.some(a => a.status === 'confirmed') ? (
                <Text style={st.hint}>Swipe a card left for Done or Move. Tap it for more.</Text>
              ) : null}
            </>
          )}
        </ScrollView>
      )}

      <Pressable onPress={() => { tap(); router.push('/walkin') }} style={st.fab} accessibilityLabel="Add Walk-In" android_ripple={{ color: 'rgba(255,255,255,0.2)' }}>
        <Ionicons name="add" size={24} color="#fff" />
        <Text style={st.fabText}>Walk-In</Text>
      </Pressable>
    </SafeAreaView>
  )
}

/** "2026-12-04" → "Fri 4 Dec", for the day button when it is not today. */
function shortDay(d: string): string {
  const dt = new Date(`${d}T00:00:00Z`)
  return `${dt.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })} ${dt.getUTCDate()} ${dt.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })}`
}

/** "10:30 AM" → ["10:30", "AM"]. */
function clock(t: string | null): [string, string] {
  const s = slot(t)
  if (!s) return ['—', '']
  const [hm, ap] = s.split(' ')
  return [hm, ap || '']
}

/** One line under the name: plan sitting (or treatment), money due, lab work. */
function details(a: Appt): string {
  const parts: string[] = []
  if (a.plan) parts.push(`${a.plan.title} · sitting ${a.plan.sitting} of ${a.plan.of}`)
  else parts.push(a.treatment || 'Consultation')
  if (a.due && a.due > 0) parts.push(`₹${Math.round(a.due).toLocaleString('en-IN')} due`)
  if (a.lab === 'at_lab') parts.push('lab work still at lab')
  return parts.join(' · ')
}

const PILL: Record<string, { label: string; bg: string; fg: string }> = {
  arrived: { label: 'Arrived', bg: '#DCFCE7', fg: '#166534' },
  completed: { label: 'Done', bg: '#DCFCE7', fg: '#166534' },
  no_show: { label: 'No-show', bg: '#F1F5F9', fg: '#475569' },
  cancelled: { label: 'Cancelled', bg: C.redSoft, fg: '#991B1B' },
  confirmed: { label: 'Booked', bg: '#E0F2FE', fg: '#075985' },
}
const LAB_READY = { label: 'Lab Ready', bg: '#EDE9FE', fg: '#5B21B6' }

function ApptCard({ a, busy, onPress }: { a: Appt; busy: boolean; onPress: () => void }) {
  const arrived = a.status === 'confirmed' && !!a.arrived
  const pill = arrived ? PILL.arrived : PILL[a.status]
  const faded = a.status === 'completed' || a.status === 'cancelled' || a.status === 'no_show'
  return (
    <Pressable onPress={onPress} style={[st.card, arrived && st.cardArrived, faded && { opacity: 0.65 }]} android_ripple={{ color: 'rgba(0,0,0,0.05)' }}>
      <View style={st.cardTop}>
        <Text style={st.name} numberOfLines={1}>{a.patientName}</Text>
        {busy ? <Text style={st.busy}>…</Text> : (
          pill ? <Text style={[st.pill, { backgroundColor: pill.bg, color: pill.fg }]}>{pill.label}</Text> : null
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
        <Text style={[st.sub, { flexShrink: 1, marginTop: 0 }]} numberOfLines={2}>{details(a)}</Text>
        {a.lab === 'ready' && !faded ? <Text style={[st.pill, { backgroundColor: LAB_READY.bg, color: LAB_READY.fg }]}>{LAB_READY.label}</Text> : null}
      </View>
    </Pressable>
  )
}

function RequestCard({ a, busy, withDate, onPress, onAccept, onOther }: {
  a: Appt; busy: boolean; withDate?: boolean; onPress: () => void; onAccept: () => void; onOther: () => void
}) {
  return (
    <Pressable onPress={onPress} style={st.req}>
      <View style={st.cardTop}>
        <Text style={st.name} numberOfLines={1}>{a.patientName}</Text>
        <Text style={[st.pill, { backgroundColor: '#FDE68A', color: C.amberInk }]}>New Request</Text>
      </View>
      <Text style={st.sub} numberOfLines={2}>
        {[withDate ? `${longDate(a.date)}${a.time ? `, ${slot(a.time)}` : ''}` : null, a.treatment || a.notes || 'Consultation', 'booked online'].filter(Boolean).join(' · ')}
      </Text>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
        <Button label="Accept" style={{ flex: 1, minHeight: 46 }} busy={busy} onPress={onAccept} />
        <Button label="Other Time" kind="ghost" style={{ flex: 1, minHeight: 46 }} disabled={busy} onPress={onOther} />
      </View>
    </Pressable>
  )
}

// Swipe left to show Done and Move. One card open at a time.
const ACTION_W = 84
function SwipeCard({ id, enabled, openId, setOpenId, onDone, onMove, children }: {
  id: string; enabled: boolean; openId: string | null; setOpenId: (id: string | null) => void
  onDone: () => void; onMove: () => void; children: ReactNode
}) {
  const x = useRef(new Animated.Value(0)).current
  const isOpen = openId === id
  const snap = useCallback((to: number) => {
    Animated.spring(x, { toValue: to, useNativeDriver: true, bounciness: 0, speed: 18 }).start()
  }, [x])
  useEffect(() => { snap(isOpen ? -ACTION_W * 2 : 0) }, [isOpen, snap])
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => enabled && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => {
      const base = isOpen ? -ACTION_W * 2 : 0
      x.setValue(Math.max(-ACTION_W * 2 - 20, Math.min(0, base + g.dx)))
    },
    onPanResponderRelease: (_, g) => {
      const base = isOpen ? -ACTION_W * 2 : 0
      const open = base + g.dx < -ACTION_W
      if (open && !isOpen) tap()
      setOpenId(open ? id : null)
      snap(open ? -ACTION_W * 2 : 0)
    },
    onPanResponderTerminate: () => snap(isOpen ? -ACTION_W * 2 : 0),
  }), [enabled, isOpen, id, setOpenId, snap, x])

  if (!enabled) return <>{children}</>
  return (
    <View style={st.swipeWrap}>
      <View style={st.actions}>
        <Pressable onPress={() => { tap(); onDone() }} style={[st.act, { backgroundColor: C.tealDark }]} accessibilityLabel="Mark Done">
          <Ionicons name="checkmark" size={20} color="#fff" />
          <Text style={st.actText}>Done</Text>
        </Pressable>
        <Pressable onPress={() => { tap(); onMove() }} style={[st.act, { backgroundColor: C.amber, borderTopRightRadius: 18, borderBottomRightRadius: 18 }]} accessibilityLabel="Move">
          <Ionicons name="swap-horizontal" size={20} color="#fff" />
          <Text style={st.actText}>Move</Text>
        </Pressable>
      </View>
      <Animated.View style={{ transform: [{ translateX: x }] }} {...pan.panHandlers}>
        {children}
      </Animated.View>
    </View>
  )
}

const st = StyleSheet.create({
  setupCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 14, borderWidth: 1.5, borderColor: '#9CC8EC' },
  setupPct: { fontSize: 22, fontWeight: '800', color: C.teal },
  setupTitle: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  setupSub: { fontSize: 13, color: C.mute, marginTop: 1 },
  bar: { paddingTop: 8, paddingBottom: 12, paddingHorizontal: 16, backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line, gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 28, fontWeight: '800', color: C.ink, letterSpacing: -0.6 },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', backgroundColor: C.bg, borderRadius: 14, padding: 4 },
  segBtn: { flex: 1, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#fff', elevation: 2, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  segText: { fontSize: 15, fontWeight: '700', color: C.mute },
  week: { flexDirection: 'row', alignItems: 'center' },
  chev: { width: 18, alignItems: 'center' },
  day: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 12 },
  dayOn: { backgroundColor: C.tealDark },
  dayTop: { fontSize: 13, fontWeight: '600', color: C.mute },
  dayNum: { fontSize: 20, fontWeight: '800', color: C.ink, marginTop: 2 },
  reqBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.amberSoft, borderRadius: 14, paddingHorizontal: 14, minHeight: 46 },
  reqBannerText: { flex: 1, fontSize: 14.5, fontWeight: '700', color: C.amberInk },
  backToday: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginLeft: 66, marginBottom: 10, paddingHorizontal: 12, minHeight: 36, borderRadius: 18, backgroundColor: '#EAF6FF', borderWidth: 1, borderColor: '#B9DDF6' },
  backTodayText: { fontSize: 14, fontWeight: '700', color: C.tealDark },
  dayLine: { fontSize: 13, fontWeight: '600', color: C.mute, marginBottom: 12, marginLeft: 66 },
  line: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  timeCol: { width: 56, paddingTop: 14 },
  time: { fontSize: 17, fontWeight: '800', color: C.ink },
  ampm: { fontSize: 11.5, fontWeight: '700', color: C.faint, marginTop: 1 },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 14, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  cardArrived: { borderLeftWidth: 6, borderLeftColor: GREEN },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontSize: 17, fontWeight: '800', color: C.ink },
  sub: { fontSize: 14.5, color: C.mute, marginTop: 4, lineHeight: 20 },
  pill: { fontSize: 12.5, fontWeight: '800', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  busy: { fontSize: 16, fontWeight: '800', color: C.mute },
  req: { backgroundColor: '#FFFBEB', borderRadius: 18, padding: 14, borderWidth: 1.5, borderColor: '#FCD34D' },
  swipeWrap: { borderRadius: 18, overflow: 'hidden' },
  actions: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'flex-end' },
  act: { width: ACTION_W, alignItems: 'center', justifyContent: 'center', gap: 2 },
  actText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  hint: { fontSize: 12.5, color: C.faint, textAlign: 'center', marginTop: 4 },
  fab: { position: 'absolute', right: 16, bottom: 18, flexDirection: 'row', alignItems: 'center', gap: 6, height: 56, paddingHorizontal: 22, borderRadius: 20, backgroundColor: C.tealDark, elevation: 6, shadowColor: C.tealDark, shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, overflow: 'hidden' },
  fabText: { color: '#fff', fontSize: 17, fontWeight: '800' },
})
