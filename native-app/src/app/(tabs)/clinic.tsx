// Clinic: the day's appointments and booking requests.
// - Pick a day from the strip (yesterday to next week).
// - Tap a patient for Done, Confirm, No-show, Cancel, Call or WhatsApp.
// - Requests: Accept or Decline new online bookings.
// Status changes use the website's own route, so the patient gets the same
// confirmation / cancellation messages as from the dashboard.
import { useCallback, useMemo, useState } from 'react'
import { ActionSheetIOS, Alert, Linking, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Skeleton, tap } from '../../components/ui'
import { api, send } from '../../lib/api'
import { useHome } from '../../lib/useHome'
import { rupees, slot } from '../../lib/format'
import { C, R } from '../../lib/theme'

interface Appt { id: string; patientName: string; phone: string | null; date: string; time: string | null; treatment: string | null; status: string; notes: string | null; ref: string | null }
interface ClinicDay { date: string; today: string; appointments: Appt[]; requests: Appt[]; counts: { total: number; done: number; waiting: number } }

const STATUS: Record<string, { label: string; bg: string; fg: string }> = {
  pending: { label: 'Request', bg: C.amberSoft, fg: C.amberInk },
  confirmed: { label: 'Booked', bg: '#E0F2FE', fg: '#075985' },
  completed: { label: 'Done', bg: '#DCFCE7', fg: '#166534' },
  no_show: { label: 'No-show', bg: '#F1F5F9', fg: '#475569' },
  cancelled: { label: 'Cancelled', bg: C.redSoft, fg: '#991B1B' },
}

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
function dayLabel(iso: string, today: string): [string, string] {
  const d = new Date(`${iso}T00:00:00Z`)
  const top = iso === today ? 'Today' : iso === addDays(today, 1) ? 'Tmrw' : d.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })
  return [top, String(d.getUTCDate())]
}
function longDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
}
function whatsappUrl(phone: string): string {
  const d = phone.replace(/\D/g, '')
  return `https://wa.me/${d.length === 10 ? `91${d}` : d}`
}

export default function Clinic() {
  const home = useHome()
  const [date, setDate] = useState<string | null>(null)
  const [data, setData] = useState<ClinicDay | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [view, setView] = useState<'day' | 'requests'>('day')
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
      { text: decline ? 'Decline' : 'Cancel it', style: 'destructive', onPress: () => setStatus(a, 'cancelled', decline ? 'decline' : 'cancel') },
    ])
  }

  function actions(a: Appt) {
    tap()
    const opts: Array<{ text: string; run: () => void; destructive?: boolean }> = []
    if (a.status === 'pending') opts.push({ text: 'Accept booking', run: () => setStatus(a, 'confirmed', 'accept') })
    if (a.status !== 'completed' && a.status !== 'cancelled') opts.push({ text: 'Mark done', run: () => setStatus(a, 'completed', 'mark done') })
    if (a.status === 'pending' || a.status === 'confirmed') opts.push({ text: 'No-show', run: () => setStatus(a, 'no_show', 'mark no-show') })
    if (a.phone) {
      opts.push({ text: 'Call', run: () => Linking.openURL(`tel:${a.phone}`) })
      opts.push({ text: 'WhatsApp', run: () => Linking.openURL(whatsappUrl(a.phone!)) })
    }
    if (a.status === 'pending' || a.status === 'confirmed') opts.push({ text: 'Cancel appointment', run: () => confirmCancel(a), destructive: true })
    const title = `${a.patientName}${a.time ? ` · ${slot(a.time)}` : ''}`
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { title, options: [...opts.map(o => o.text), 'Close'], cancelButtonIndex: opts.length, destructiveButtonIndex: opts.findIndex(o => o.destructive) },
        i => { if (i < opts.length) opts[i].run() },
      )
    } else {
      // Android shows at most 3 dialog buttons, so use a short list in steps.
      const main = opts.slice(0, 2)
      Alert.alert(title, [a.treatment, a.notes].filter(Boolean).join('\n') || undefined, [
        ...main.map(o => ({ text: o.text, onPress: o.run, style: o.destructive ? 'destructive' as const : 'default' as const })),
        ...(opts.length > 2 ? [{ text: 'More…', onPress: () => Alert.alert(title, undefined, [...opts.slice(2).map(o => ({ text: o.text, onPress: o.run, style: o.destructive ? 'destructive' as const : 'default' as const })), { text: 'Close', style: 'cancel' as const }], { cancelable: true }) }] : [{ text: 'Close', style: 'cancel' as const }]),
      ], { cancelable: true })
    }
  }

  const reqCount = data?.requests.length ?? 0
  const dash = home.data?.clinic.domain ? `https://${home.data.clinic.domain}/for-dentists/dashboard` : null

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
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(date); home.reload() }} colors={[C.tealDark]} />}
      >
        {error && !data ? (
          <Card style={{ gap: 10 }}><Text style={{ color: C.body, fontSize: 14.5 }}>{error}</Text><Button label="Try again" kind="ghost" onPress={() => load(date)} /></Card>
        ) : !data ? (
          <View style={{ gap: 10 }}>{[0, 1, 2, 3].map(i => <Skeleton key={i} style={{ height: 70, borderRadius: R.card }} />)}</View>
        ) : view === 'day' ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {days.map(d => {
                const [top, num] = dayLabel(d, data.today)
                const on = d === data.date
                return (
                  <Pressable key={d} onPress={() => { tap(); setDate(d) }} style={[st.day, on && st.dayOn]}>
                    <Text style={[st.dayTop, on && { color: '#99F6E4' }]}>{top}</Text>
                    <Text style={[st.dayNum, on && { color: '#fff' }]}>{num}</Text>
                  </Pressable>
                )
              })}
            </ScrollView>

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

            {home.data && (
              <View style={st.grid}>
                <Stat n={rupees(home.data.today.unpaidAmount)} label={`${home.data.clinic.unpaid} unpaid bills`} />
                <Stat n={String(home.data.clinic.profileViews ?? 0)} label="Profile views" />
              </View>
            )}
            {dash && <Button label="Bills, patients and more on the dashboard" kind="ghost" onPress={() => Linking.openURL(dash)} />}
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

function Stat({ n, label }: { n: string; label: string }) {
  return (
    <View style={st.stat}>
      <Text style={st.statN}>{n}</Text>
      <Text style={st.statL}>{label}</Text>
    </View>
  )
}

const st = StyleSheet.create({
  bar: { paddingTop: 10, paddingBottom: 10, paddingHorizontal: 16, backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line, gap: 10 },
  title: { fontSize: 22, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  seg: { flexDirection: 'row', backgroundColor: C.bg, borderRadius: 12, padding: 4 },
  segBtn: { flex: 1, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#fff', elevation: 1 },
  segText: { fontSize: 14, fontWeight: '700', color: C.mute },
  day: { width: 54, height: 62, borderRadius: 14, backgroundColor: '#fff', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: C.navy, borderColor: C.navy },
  dayTop: { fontSize: 11.5, fontWeight: '700', color: C.mute },
  dayNum: { fontSize: 19, fontWeight: '800', color: C.ink, marginTop: 2 },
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
