// Reports (Phase 3, Dec 2026): money for the clinic owner, the same numbers
// as the website's Analytics > Revenue & Reports and Profit & Loss tabs.
// Revenue: collected, billed, unpaid, by day, by payment, top treatments,
// visits. Profit and Loss: one month's income against expenses and salaries.
import { useCallback, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api } from '../lib/api'
import { C, R } from '../lib/theme'

type Range = 'today' | 'week' | 'month' | 'last_month'
const RANGES: Array<[Range, string]> = [['today', 'Today'], ['week', 'Week'], ['month', 'Month'], ['last_month', 'Last Month']]
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

interface Rev {
  range: Range; from: string; to: string
  money: { billed: number; collected: number; unpaid: number; collectedPct: number; perPatient: number; methods: Array<{ name: string; amount: number }> }
  days: Array<{ date: string; amount: number }>
  treatments: Array<{ name: string; amount: number }>
  visits: { total: number; completed: number; cancelled: number; no_show: number; pending: number; confirmed: number; firstTime: number; returning: number; newPatients: number; busiestDay: string | null; peakHour: string | null }
}
interface PL {
  month: number; year: number
  income: { treatment: number; consultation: number; total: number }
  expenses: Array<{ key: string; label: string; amount: number }>
  spent: number; net: number; margin: number
}

const inr = (n: number) => `${n < 0 ? '−' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`
const short = (n: number) => n >= 100000 ? `₹${(n / 100000).toFixed(n >= 1000000 ? 0 : 1)}L` : n >= 1000 ? `₹${Math.round(n / 1000)}k` : n ? `₹${Math.round(n)}` : ''
function istNow() { const d = new Date(Date.now() + 330 * 60 * 1000); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 } }

export default function Reports() {
  const [tab, setTab] = useState<'rev' | 'pl'>('rev')
  const [range, setRange] = useState<Range>('month')
  const [ym, setYm] = useState(istNow)
  const [rev, setRev] = useState<Rev | null>(null)
  const [pl, setPl] = useState<PL | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try {
      if (tab === 'rev') setRev(await api<Rev>(`/api/app/reports?range=${range}`))
      else setPl(await api<PL>(`/api/app/pl?month=${ym.m}&year=${ym.y}`))
      setError(null)
    } catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [tab, range, ym])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const pickRange = (r: Range) => { tap(); if (r !== range) { setRev(null); setRange(r) } }
  const shift = (n: number) => { tap(); setPl(null); setYm(({ y, m }) => { const t = y * 12 + (m - 1) + n; return { y: Math.floor(t / 12), m: (t % 12) + 1 } }) }
  const now = istNow()
  const atNow = ym.y === now.y && ym.m === now.m
  const shown = tab === 'rev' ? rev : pl

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Reports" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}>
        <View style={st.seg}>
          {([['rev', 'Revenue'], ['pl', 'Profit & Loss']] as const).map(([k, l]) => (
            <Pressable key={k} onPress={() => { tap(); setTab(k) }} style={[st.segBtn, tab === k && st.segOn]} accessibilityRole="tab" accessibilityState={{ selected: tab === k }}>
              <Text style={[st.segText, tab === k && st.segTextOn]}>{l}</Text>
            </Pressable>
          ))}
        </View>

        {tab === 'rev' ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {RANGES.map(([k, l]) => <Chip key={k} label={l} on={range === k} onPress={() => pickRange(k)} />)}
          </ScrollView>
        ) : (
          <View style={st.nav}>
            <Pressable onPress={() => shift(-1)} hitSlop={10} accessibilityLabel="Previous month"><Ionicons name="chevron-back" size={22} color={C.ink} /></Pressable>
            <Text style={st.month}>{MONTHS[ym.m - 1]} {ym.y}</Text>
            <Pressable onPress={() => !atNow && shift(1)} hitSlop={10} accessibilityLabel="Next month" disabled={atNow}><Ionicons name="chevron-forward" size={22} color={atNow ? C.line : C.ink} /></Pressable>
          </View>
        )}

        {error && !shown ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
          : !shown ? [0, 1, 2].map(i => <Skeleton key={i} style={{ height: 110, borderRadius: R.card }} />)
          : tab === 'rev' ? <Revenue d={rev!} /> : <ProfitLoss d={pl!} />}
      </ScrollView>
    </SafeAreaView>
  )
}

function Revenue({ d }: { d: Rev }) {
  const m = d.money, v = d.visits
  const max = Math.max(1, ...d.days.map(x => x.amount))
  const many = d.days.length > 7
  const empty = !m.billed && !v.total
  return (
    <>
      <View style={st.total}>
        <View style={{ flex: 1 }}><Text style={st.tLabel}>Collected</Text><Text style={st.tN}>{inr(m.collected)}</Text></View>
        <View style={{ flex: 1 }}><Text style={st.tLabel}>Billed</Text><Text style={st.tN2}>{inr(m.billed)}</Text></View>
        <View style={{ flex: 1 }}><Text style={st.tLabel}>Unpaid</Text><Text style={[st.tN2, m.unpaid > 0 && { color: '#FCD34D' }]}>{inr(m.unpaid)}</Text></View>
      </View>
      {m.unpaid > 0 ? (
        <Pressable onPress={() => { tap(); router.push('/bills' as never) }} style={st.link}>
          <Text style={st.linkText}>{m.collectedPct}% of billed is collected. See unpaid bills</Text>
          <Ionicons name="chevron-forward" size={16} color={C.tealDark} />
        </Pressable>
      ) : null}

      {empty ? (
        <Card style={{ alignItems: 'center', paddingVertical: 22 }}>
          <Text style={{ color: C.body, fontSize: 15, textAlign: 'center' }}>No bills or appointments in this period yet.</Text>
        </Card>
      ) : null}

      {d.days.length > 1 && !empty ? (
        <Card style={{ gap: 10 }}>
          <Text style={st.h}>Collected by day</Text>
          <View style={st.chart}>
            {d.days.map(x => (
              <View key={x.date} style={st.col}>
                {!many ? <Text style={st.barN} numberOfLines={1}>{short(x.amount)}</Text> : null}
                {x.amount ? <View style={[st.bar, many && { width: '80%', borderRadius: 3 }, { height: Math.max(4, (x.amount / max) * 110) }]} /> : null}
                {!many ? <Text style={st.barL} numberOfLines={1}>{new Date(`${x.date}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })}</Text> : null}
              </View>
            ))}
          </View>
          {many ? (
            <View style={st.axis}>
              {[d.days[0], d.days[Math.floor(d.days.length / 2)], d.days[d.days.length - 1]].map(x => <Text key={x.date} style={st.barL}>{Number(x.date.slice(8, 10))} {MONTHS[Number(x.date.slice(5, 7)) - 1].slice(0, 3)}</Text>)}
            </View>
          ) : null}
          {many ? <Text style={st.sub}>Best day: {(() => { const b = d.days.reduce((a, x) => x.amount > a.amount ? x : a, d.days[0]); return b.amount ? `${Number(b.date.slice(8, 10))} ${MONTHS[Number(b.date.slice(5, 7)) - 1].slice(0, 3)}, ${inr(b.amount)}` : 'none yet' })()}</Text> : null}
        </Card>
      ) : null}

      {m.methods.length ? (
        <Card style={{ gap: 10 }}>
          <Text style={st.h}>How patients paid</Text>
          {m.methods.map(x => (
            <View key={x.name} style={{ gap: 4 }}>
              <View style={st.line}><Text style={st.lName}>{x.name}</Text><Text style={st.lAmt}>{inr(x.amount)}</Text></View>
              <View style={st.track}><View style={[st.fill, { width: `${Math.max(2, (x.amount / Math.max(1, m.collected)) * 100)}%` }]} /></View>
            </View>
          ))}
        </Card>
      ) : null}

      {d.treatments.length ? (
        <Card style={{ gap: 8 }}>
          <Text style={st.h}>Top treatments by money</Text>
          {d.treatments.map((x, i) => (
            <View key={x.name} style={[st.line, i > 0 && st.divider]}>
              <Text style={st.lName} numberOfLines={1}>{x.name}</Text><Text style={st.lAmt}>{inr(x.amount)}</Text>
            </View>
          ))}
          {m.perPatient ? <Text style={st.sub}>Average per paying patient: {inr(m.perPatient)}</Text> : null}
        </Card>
      ) : null}

      {v.total ? (
        <Card style={{ gap: 12 }}>
          <Text style={st.h}>Appointments</Text>
          <View style={st.statRow}>
            <Stat n={v.total} l="Booked" />
            <Stat n={v.completed} l="Completed" />
            <Stat n={v.cancelled + v.no_show} l="Cancelled or no-show" />
          </View>
          <View style={st.statRow}>
            <Stat n={v.firstTime} l="First visit" />
            <Stat n={v.returning} l="Came back" />
            <Stat n={v.newPatients} l="New patients added" />
          </View>
          {v.busiestDay || v.peakHour ? <Text style={st.sub}>{[v.busiestDay && `Busiest day: ${v.busiestDay}`, v.peakHour && `Busiest hour: ${v.peakHour}`].filter(Boolean).join(' · ')}</Text> : null}
        </Card>
      ) : null}
    </>
  )
}

function Stat({ n, l }: { n: number; l: string }) {
  return <View style={st.stat}><Text style={st.statN}>{n.toLocaleString('en-IN')}</Text><Text style={st.statL}>{l}</Text></View>
}

function ProfitLoss({ d }: { d: PL }) {
  const up = d.net >= 0
  return (
    <>
      <View style={[st.total, { flexDirection: 'column', gap: 2 }]}>
        <Text style={st.tLabel}>{up ? 'Profit' : 'Loss'} this month</Text>
        <Text style={[st.big, !up && { color: '#FCA5A5' }]}>{inr(d.net)}</Text>
        <Text style={st.tSub}>{d.income.total ? `${d.margin}% of income` : 'No paid bills this month yet'}</Text>
      </View>
      <Card style={{ gap: 8 }}>
        <Text style={st.h}>Income</Text>
        <Row l="Treatments" a={d.income.treatment} />
        <Row l="Consultations" a={d.income.consultation} />
        <Row l="Total Income" a={d.income.total} bold />
      </Card>
      <Card style={{ gap: 8 }}>
        <Text style={st.h}>Expenses</Text>
        {d.expenses.map(e => <Row key={e.key} l={e.label} a={e.amount} faint={!e.amount} />)}
        <Row l="Total Expenses" a={d.spent} bold />
      </Card>
      <Pressable onPress={() => { tap(); router.push('/expenses' as never) }} style={st.link}>
        <Text style={st.linkText}>Add or change expenses</Text>
        <Ionicons name="chevron-forward" size={16} color={C.tealDark} />
      </Pressable>
      <Text style={[st.sub, { paddingHorizontal: 4 }]}>Income counts paid bills only. Staff salaries are added on the website's Expenses page.</Text>
    </>
  )
}

function Row({ l, a, bold, faint }: { l: string; a: number; bold?: boolean; faint?: boolean }) {
  return (
    <View style={[st.line, bold && st.totalLine]}>
      <Text style={[st.lName, bold && { fontWeight: '800' }, faint && { color: C.faint }]}>{l}</Text>
      <Text style={[st.lAmt, bold && { fontWeight: '800' }, faint && { color: C.faint, fontWeight: '600' }]}>{inr(a)}</Text>
    </View>
  )
}

const st = StyleSheet.create({
  seg: { flexDirection: 'row', backgroundColor: '#E2E8F0', borderRadius: R.button, padding: 4 },
  segBtn: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  segOn: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segText: { fontSize: 14.5, fontWeight: '700', color: C.mute },
  segTextOn: { color: C.ink },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6 },
  month: { fontSize: 17, fontWeight: '800', color: C.ink },
  total: { flexDirection: 'row', backgroundColor: C.navy, borderRadius: R.card, padding: 16 },
  tLabel: { color: '#B9DDF6', fontSize: 12.5, fontWeight: '700' },
  tN: { color: '#fff', fontSize: 21, fontWeight: '800', marginTop: 2 },
  tN2: { color: '#fff', fontSize: 17, fontWeight: '800', marginTop: 4 },
  tSub: { color: '#CBD5E1', fontSize: 13 },
  big: { color: '#86EFAC', fontSize: 30, fontWeight: '800' },
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.tealSoft, borderRadius: R.button, paddingHorizontal: 14, minHeight: 44 },
  linkText: { color: C.tealDark, fontWeight: '700', fontSize: 14, flex: 1 },
  h: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  sub: { fontSize: 13, color: C.mute },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 150, gap: 2, borderBottomWidth: 1, borderBottomColor: C.line },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -4 },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '70%', backgroundColor: C.teal, borderRadius: 6 },
  barN: { fontSize: 10.5, fontWeight: '700', color: C.body, marginBottom: 2 },
  barL: { fontSize: 11, color: C.mute, marginTop: 4 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 26 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingTop: 8 },
  totalLine: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8, marginTop: 2 },
  lName: { fontSize: 15, color: C.body, flex: 1 },
  lAmt: { fontSize: 15, fontWeight: '700', color: C.ink },
  track: { height: 8, backgroundColor: C.bg, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: C.teal, borderRadius: 4 },
  statRow: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: C.bg, borderRadius: 12, padding: 10 },
  statN: { fontSize: 20, fontWeight: '800', color: C.ink },
  statL: { fontSize: 12, color: C.mute, marginTop: 2 },
})
