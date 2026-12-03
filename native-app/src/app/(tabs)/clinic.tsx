// Clinic: the day's appointments and booking requests.
// - Pick a day from the strip (yesterday to next week).
// - Tap a patient for Done, Confirm, No-show, Cancel, Call or WhatsApp.
// - Move a booking to another time, open the patient's file.
// - Requests: Accept or Decline new online bookings.
// - Walk-in, Patients and Bills buttons at the top.
// Status changes use the website's own route, so the patient gets the same
// confirmation / cancellation messages as from the dashboard.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { showActions } from '../../components/ActionSheet'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Skeleton, tap } from '../../components/ui'
import { api, send } from '../../lib/api'
import { useHome } from '../../lib/useHome'
import { can } from '../../lib/role'
import { rupees, slot } from '../../lib/format'
import { C, R } from '../../lib/theme'
import { DayStrip } from '../../components/DayStrip'
import { STATUS, addDays, longDate, whatsappUrl, type Appt, type ClinicDay } from '../../lib/clinic'

export default function Clinic() {
  const home = useHome()
  // A receptionist or associate sees only their role's tools.
  const staff = home.data?.staff ?? null
  const A = 'associate_dentist' as const
  const RC = 'reception' as const
  const [date, setDate] = useState<string | null>(null)
  const [data, setData] = useState<ClinicDay | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const params = useLocalSearchParams<{ view?: string; date?: string }>()
  const [view, setView] = useState<'day' | 'requests'>('day')
  // Home's Requests tile opens this tab on Requests.
  useEffect(() => { if (params.view === 'requests') { setView('requests'); router.setParams({ view: undefined }) } }, [params.view])
  // From the week calendar: open that day.
  useEffect(() => { if (params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)) { setView('day'); setDate(params.date); router.setParams({ date: undefined }) } }, [params.date])
  const [busyId, setBusyId] = useState<string | null>(null)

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

  const today = data?.today ?? null
  const days = useMemo(() => (today ? Array.from({ length: 8 }, (_, i) => addDays(today, i - 1)) : []), [today])

  async function setStatus(a: Appt, status: string, okText: string) {
    setBusyId(a.id)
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

  function confirmCancel(a: Appt, decline = false) {
    Alert.alert(decline ? 'Decline this booking?' : 'Cancel this appointment?', `${a.patientName} will get a message that it is cancelled.`, [
      { text: 'Keep', style: 'cancel' },
      { text: decline ? 'Decline' : 'Cancel It', style: 'destructive', onPress: () => setStatus(a, 'cancelled', decline ? 'decline' : 'cancel') },
    ])
  }

  function moveIt(a: Appt) {
    router.push({ pathname: '/move', params: { id: a.id, name: a.patientName, date: a.date, time: a.time || '' } })
  }

  function actions(a: Appt) {
    tap()
    const opts: Array<{ text: string; run: () => void; destructive?: boolean }> = []
    if (a.status === 'pending') opts.push({ text: 'Accept Booking', run: () => setStatus(a, 'confirmed', 'accept') })
    if (a.status !== 'completed' && a.status !== 'cancelled') opts.push({ text: 'Mark Done', run: () => setStatus(a, 'completed', 'mark done') })
    if (a.status === 'pending' || a.status === 'confirmed') opts.push({ text: 'No-show', run: () => setStatus(a, 'no_show', 'mark no-show') })
    if (a.status === 'pending' || a.status === 'confirmed') opts.push({ text: 'Move to Another Time', run: () => moveIt(a) })
    if (a.patientId && a.status !== 'cancelled') opts.push({ text: 'Start Visit', run: () => router.push(`/visit/${a.patientId}`) })
    if (a.patientId) opts.push({ text: 'Patient File', run: () => router.push(`/patient/${a.patientId}`) })
    // Online bookings may not be linked to a patient yet: look them up by number.
    else if (a.phone) opts.push({ text: 'Find Patient File', run: () => router.push({ pathname: '/patients', params: { q: a.phone!.replace(/\D/g, '').slice(-10) } }) })
    if (a.phone) {
      opts.push({ text: 'Call', run: () => Linking.openURL(`tel:${a.phone}`) })
      opts.push({ text: 'WhatsApp', run: () => Linking.openURL(whatsappUrl(a.phone!)) })
    }
    if (a.status === 'pending' || a.status === 'confirmed') opts.push({ text: 'Cancel Appointment', run: () => confirmCancel(a), destructive: true })
    showActions({
      title: `${a.patientName}${a.time ? ` · ${slot(a.time)}` : ''}`,
      message: [a.treatment, a.notes].filter(Boolean).join(' · ') || undefined,
      options: opts.map(o => ({ text: o.text, onPress: o.run, destructive: o.destructive })),
    })
  }

  const reqCount = data?.requests.length ?? 0

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <View style={st.bar}>
        <Text style={st.title}>Clinic</Text>
        <View style={st.seg}>
          {(['day', 'requests'] as const).map(v => (
            <Pressable key={v} onPress={() => { tap(); setView(v) }} style={[st.segBtn, view === v && st.segOn]}>
              <Text style={[st.segText, view === v && { color: C.ink }]}>{v === 'day' ? 'Schedule' : `Requests${reqCount ? ` (${reqCount})` : ''}`}</Text>
            </Pressable>
          ))}
        </View>
        <View style={st.quick}>
          <Quick icon="person-add" label="Walk-in" onPress={() => router.push('/walkin')} />
          <Quick icon="people" label="Patients" onPress={() => router.push('/patients')} />
          {can(staff, [RC]) ? <Quick icon="wallet" label="Bills" onPress={() => router.push('/bills')} badge={home.data?.clinic.unpaid || 0} /> : null}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(date); home.reload() }} colors={[C.tealDark]} />}
      >
        {error && !data ? (
          <Card style={{ gap: 10 }}><Text style={{ color: C.body, fontSize: 14.5 }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={() => load(date)} /></Card>
        ) : !data ? (
          <View style={{ gap: 10 }}>{[0, 1, 2, 3].map(i => <Skeleton key={i} style={{ height: 70, borderRadius: R.card }} />)}</View>
        ) : view === 'day' ? (
          <>
            <DayStrip days={days} today={data.today} value={data.date} onChange={setDate} />

            <View style={st.summary}>
              <Text style={st.summaryText}>{longDate(data.date)}</Text>
              <Text style={st.summaryText}>{data.counts.total} booked · {data.counts.done} done · {data.counts.waiting} to see</Text>
            </View>

            {data.appointments.length === 0 ? (
              <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 26 }}>
                <Ionicons name="calendar-clear-outline" size={32} color={C.faint} />
                <Text style={{ color: C.body, fontSize: 15 }}>No appointments on this day.</Text>
              </Card>
            ) : data.appointments.map(a => <ApptRow key={a.id} a={a} busy={busyId === a.id} onPress={() => actions(a)} onDone={() => setStatus(a, 'completed', 'mark done')} />)}

            {home.data && !staff && (
              <View style={st.grid}>
                <Stat n={rupees(home.data.today.unpaidAmount)} label={`${home.data.clinic.unpaid} unpaid bills`} onPress={() => router.push('/bills')} />
                <Stat n={String(home.data.clinic.profileViews ?? 0)} label="Profile Views" />
              </View>
            )}
            <Text style={st.toolsHead}>Clinic</Text>
            <View style={st.tools}>
              {can(staff, [A, RC]) ? <Tool icon="calendar-outline" label="Week" onPress={() => router.push('/calendar')} /> : null}
              {can(staff, [A]) ? <Tool icon="clipboard-outline" label="Pending Plans" onPress={() => router.push('/plans')} /> : null}
              {can(staff, [RC]) ? <Tool icon="notifications-outline" label="Recalls" onPress={() => router.push('/recalls')} /> : null}
              {can(staff, [A]) ? <Tool icon="flask-outline" label="Lab Work" onPress={() => router.push('/lab')} /> : null}
              {can(staff, []) ? <Tool icon="cube-outline" label="Stock" onPress={() => router.push('/inventory')} /> : null}
              {can(staff, []) ? <Tool icon="trending-down-outline" label="Expenses" onPress={() => router.push('/expenses')} /> : null}
              {can(staff, []) ? <Tool icon="star-outline" label="Reviews" onPress={() => router.push('/reviews')} /> : null}
              {can(staff, []) ? <Tool icon="time-outline" label="Hours" onPress={() => router.push('/hours')} /> : null}
              {can(staff, [A]) ? <Tool icon="pricetags-outline" label="Fees" onPress={() => router.push('/treatments')} /> : null}
              {can(staff, []) ? <Tool icon="id-card-outline" label="Profile" onPress={() => router.push('/profile')} /> : null}
              {can(staff, [A]) ? <Tool icon="images-outline" label="Photos" onPress={() => router.push('/photos')} /> : null}
              {can(staff, []) ? <Tool icon="stats-chart-outline" label="Analytics" onPress={() => router.push('/analytics')} /> : null}
              {can(staff, [A]) ? <Tool icon="document-text-outline" label="Rx Templates" onPress={() => router.push('/templates')} /> : null}
              {can(staff, [A, RC]) ? <Tool icon="create-outline" label="Consent Forms" onPress={() => router.push('/consent')} /> : null}
              {can(staff, []) ? <Tool icon="chatbubbles-outline" label="Messages" onPress={() => router.push('/messages')} /> : null}
              {can(staff, []) ? <Tool icon="people-circle-outline" label="Team" onPress={() => router.push('/staff')} /> : null}
              {can(staff, []) ? <Tool icon="business-outline" label="Branches" onPress={() => router.push('/locations')} /> : null}
              {can(staff, []) ? <Tool icon="newspaper-outline" label="Articles" onPress={() => router.push('/articles')} /> : null}
              {can(staff, []) ? <Tool icon="rocket-outline" label="Grow" onPress={() => router.push('/grow')} /> : null}
            </View>
          </>
        ) : (
          <>
            {data.requests.length === 0 ? (
              <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 26 }}>
                <Ionicons name="checkmark-done-outline" size={32} color={C.faint} />
                <Text style={{ color: C.body, fontSize: 15, textAlign: 'center' }}>No booking requests waiting. New online bookings show here.</Text>
              </Card>
            ) : data.requests.map(a => (
              <Card key={a.id} style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.name}>{a.patientName}</Text>
                    <Text style={st.sub}>{[longDate(a.date), slot(a.time), a.treatment].filter(Boolean).join(' · ')}</Text>
                    {a.notes ? <Text style={st.note} numberOfLines={2}>{a.notes}</Text> : null}
                  </View>
                  {a.phone ? (
                    <Pressable hitSlop={8} onPress={() => Linking.openURL(`tel:${a.phone}`)} style={st.round} accessibilityLabel="Call patient">
                      <Ionicons name="call" size={18} color={C.tealDark} />
                    </Pressable>
                  ) : null}
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button label="Decline" kind="light" style={{ flex: 1 }} disabled={busyId === a.id} onPress={() => confirmCancel(a, true)} />
                  <Button label="Accept" style={{ flex: 1 }} busy={busyId === a.id} onPress={() => setStatus(a, 'confirmed', 'accept')} />
                </View>
              </Card>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

function ApptRow({ a, busy, onPress, onDone }: { a: Appt; busy: boolean; onPress: () => void; onDone: () => void }) {
  const s = STATUS[a.status] ?? STATUS.confirmed
  const open = a.status === 'pending' || a.status === 'confirmed'
  return (
    <Pressable onPress={onPress} style={[st.row, !open && { opacity: 0.7 }]} android_ripple={{ color: 'rgba(0,0,0,0.05)' }}>
      <View style={st.time}><Text style={st.timeText}>{slot(a.time) || '—'}</Text></View>
      <View style={{ flex: 1 }}>
        <Text style={st.name} numberOfLines={1}>{a.patientName}</Text>
        <Text style={st.sub} numberOfLines={1}>{a.treatment || 'Consultation'}</Text>
        <Text style={[st.pill, { backgroundColor: s.bg, color: s.fg }]}>{s.label}</Text>
      </View>
      {open && (
        <Pressable onPress={() => { tap(); onDone() }} disabled={busy} hitSlop={6} style={st.doneBtn} accessibilityLabel={`Mark ${a.patientName} done`}>
          {busy ? <Text style={st.doneText}>…</Text> : <><Ionicons name="checkmark" size={18} color="#fff" /><Text style={st.doneText}>Done</Text></>}
        </Pressable>
      )}
    </Pressable>
  )
}

function Stat({ n, label, onPress }: { n: string; label: string; onPress?: () => void }) {
  return (
    <Pressable style={st.stat} onPress={onPress ? () => { tap(); onPress() } : undefined} disabled={!onPress}>
      <Text style={st.statN}>{n}</Text>
      <Text style={st.statL}>{label}</Text>
    </Pressable>
  )
}

function Quick({ icon, label, onPress, badge = 0 }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; badge?: number }) {
  return (
    <Pressable onPress={() => { tap(); onPress() }} style={st.qBtn} android_ripple={{ color: 'rgba(0,0,0,0.06)' }} accessibilityLabel={label}>
      <Ionicons name={icon} size={18} color={C.tealDark} />
      <Text style={st.qText}>{label}</Text>
      {badge > 0 ? <Text style={st.qBadge}>{badge > 99 ? '99+' : badge}</Text> : null}
    </Pressable>
  )
}

function Tool({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={() => { tap(); onPress() }} style={st.tool} android_ripple={{ color: 'rgba(0,0,0,0.06)' }} accessibilityLabel={label}>
      <Ionicons name={icon} size={22} color={C.tealDark} />
      <Text style={st.toolText} numberOfLines={1}>{label}</Text>
    </Pressable>
  )
}

const st = StyleSheet.create({
  toolsHead: { fontSize: 13, fontWeight: '800', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 6, paddingHorizontal: 4 },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tool: { width: '31.8%', minHeight: 74, borderRadius: R.card, backgroundColor: '#fff', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, alignItems: 'center', justifyContent: 'center', gap: 6, overflow: 'hidden' },
  toolText: { fontSize: 13, fontWeight: '700', color: C.ink },
  bar: { paddingTop: 10, paddingBottom: 10, paddingHorizontal: 16, backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line, gap: 10 },
  title: { fontSize: 22, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  seg: { flexDirection: 'row', backgroundColor: C.bg, borderRadius: 12, padding: 4 },
  segBtn: { flex: 1, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#fff', elevation: 1 },
  segText: { fontSize: 14, fontWeight: '700', color: C.mute },
  quick: { flexDirection: 'row', gap: 8 },
  qBtn: { flex: 1, height: 40, borderRadius: 12, backgroundColor: C.tealSoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, overflow: 'hidden' },
  qText: { fontSize: 14, fontWeight: '800', color: C.tealDark },
  qBadge: { minWidth: 20, paddingHorizontal: 5, height: 20, borderRadius: 10, backgroundColor: C.amber, color: '#fff', fontSize: 11.5, fontWeight: '800', textAlign: 'center', lineHeight: 20, overflow: 'hidden' },
  summary: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  summaryText: { fontSize: 13, color: C.mute, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: R.card, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, overflow: 'hidden' },
  time: { width: 64, alignItems: 'center' },
  timeText: { fontSize: 14, fontWeight: '800', color: C.ink },
  name: { fontSize: 16, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mute, marginTop: 1 },
  note: { fontSize: 13, color: C.body, marginTop: 4 },
  pill: { alignSelf: 'flex-start', marginTop: 5, fontSize: 11.5, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  doneBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 38, paddingHorizontal: 12, borderRadius: 19, backgroundColor: C.tealDark },
  doneText: { color: '#fff', fontWeight: '800', fontSize: 13.5 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.tealSoft, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', gap: 8, marginTop: 6 },
  stat: { flex: 1, backgroundColor: '#fff', borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, padding: 14 },
  statN: { fontSize: 20, fontWeight: '800', color: C.ink },
  statL: { fontSize: 12.5, color: C.mute, marginTop: 2 },
})
