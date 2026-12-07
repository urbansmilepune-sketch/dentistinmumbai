// Consultant requests (3 Dec 2026): requests to me as a consultant and the
// ones I sent as a GP, with the fee on each. A consultant accepts what the GP
// asked or offers a new price; a GP accepts the new price, negotiates again
// (up to 3 rounds) or cancels. Same POST /api/consultants/requests/<id> as
// the website, so WhatsApp buttons, the website and the app all agree.
import { useCallback, useRef, useState } from 'react'
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar, BarIcon } from '../components/TopBar'
import { api, send } from '../lib/api'
import { C, R } from '../lib/theme'
import { feeLabel, hasAsk, inr, linesTotal, type FeeLine } from '../lib/consultantFees'

interface Fee {
  status: 'listed' | 'gp_asked' | 'consultant_offered' | 'agreed'
  lines: FeeLine[]; round: number; visitCharge: number | null; visitAsk: number | null
  listedTotal: number | null; agreedTotal: number | null; history: Array<{ by: string; total: number; note: string | null }>
}
interface Req {
  id: string; status: string; mode: string; other: { name: string; slug: string | null; clinic: string }
  when: string; procedures: string; note: string | null; suggestedDay: string | null; rating: string | null
  number: string | null; callTime: boolean; fee: Fee | null
}
interface Data { enabled: boolean; maxRounds?: number; isConsultant: boolean; toMe: Req[]; sent: Req[] }

const STATUS: Record<string, [string, string, string]> = {
  sent: ['Waiting for Reply', C.amberSoft, C.amberInk], accepted: ['Confirmed', '#DCFCE7', '#166534'],
  other_day: ['New Day Suggested', C.amberSoft, C.amberInk], declined: ['Can’t Take It', C.bg, C.mute], cancelled: ['Cancelled', C.bg, C.mute],
}
const mid = (l: FeeLine, a: number, b: number) => l.type === 'percent' ? Math.round((a + b) / 2) : Math.round((a + b) / 2 / 100) * 100
const money = (n: number, lines: FeeLine[]) => `${inr(n)}${hasAsk(lines) ? ' + ask' : ''}`

export default function ConsultantRequests() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [tab, setTab] = useState<'toMe' | 'sent'>('sent')
  const picked = useRef(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [pricing, setPricing] = useState<{ id: string; vals: Record<string, string>; visit: string; note: string } | null>(null)
  const [askDay, setAskDay] = useState<{ id: string; day: string } | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await api<Data>('/api/app/consultants/requests')
      setData(r); setError(null)
      // First open: show "To Me" when a GP is waiting for this consultant's answer.
      if (!picked.current) {
        picked.current = true
        const waiting = r.toMe.some(q => q.status === 'sent' || q.fee?.status === 'gp_asked')
        setTab(waiting || (!r.sent.length && r.toMe.length) ? 'toMe' : 'sent')
      }
    } catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  async function act(id: string, action: string, extra: Record<string, unknown> = {}) {
    setBusy(id)
    try {
      const r = await send<{ message: string }>(`/api/consultants/requests/${id}`, { action, ...extra })
      tap(); setPricing(null); setAskDay(null)
      if (action !== 'rate') Alert.alert('Done', r.message)
      await load()
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(null) }
  }

  function openPricing(r: Req, side: 'gp' | 'consultant') {
    const f = r.fee!
    const vals: Record<string, string> = {}
    for (const l of f.lines) if (l.amount != null) vals[l.name] = String(side === 'consultant' ? mid(l, l.ask ?? l.amount, l.amount) : (l.ask ?? l.amount))
    const v = f.visitCharge == null ? '' : String(side === 'consultant' ? Math.round(((f.visitAsk ?? f.visitCharge) + f.visitCharge) / 2 / 100) * 100 : (f.visitAsk ?? f.visitCharge))
    setPricing({ id: r.id, vals, visit: v, note: '' })
  }

  const maxRounds = data?.maxRounds ?? 3

  function feeCard(r: Req, side: 'gp' | 'consultant') {
    const f = r.fee
    if (!f || !f.lines.length) return null
    const who = (by: string) => (by === side ? 'You' : r.other.name)
    return (
      <View style={st.fee}>
        <Text style={st.feeHead}>Fee</Text>
        <Text style={st.small}>{f.lines.map(l => `${l.qty} × ${l.name} (${feeLabel(l)}${l.type === 'percent' && l.patient_fee ? ` of ${inr(l.patient_fee)}` : ''})`).join(', ')}{f.visitCharge ? ` · visit ${inr(f.visitCharge)}` : ''}</Text>
        {f.listedTotal != null && <View style={st.feeRow}><Text style={st.small}>{side === 'consultant' ? 'Your Fee' : 'Their Fee'}</Text><Text style={st.feeAmt}>{money(f.listedTotal, f.lines)}</Text></View>}
        {f.history.map((h, i) => (
          <View key={i} style={st.feeRow}>
            <Text style={[st.small, { flex: 1 }]}>{h.by === 'gp' ? `${who('gp')} asked` : `${who('consultant')} offered a new price`}{h.note ? ` · “${h.note}”` : ''}</Text>
            <Text style={st.feeAmt}>{money(h.total, f.lines)}</Text>
          </View>
        ))}
        {f.status === 'agreed' && f.agreedTotal != null && <View style={st.feeRow}><Text style={[st.feeAmt, { color: '#166534' }]}>✓ Fee Agreed</Text><Text style={[st.feeAmt, { color: '#166534' }]}>{money(f.agreedTotal, f.lines)}</Text></View>}
      </View>
    )
  }

  function priceForm(r: Req, side: 'gp' | 'consultant') {
    if (!pricing || pricing.id !== r.id || !r.fee) return null
    const f = r.fee
    const priced = f.lines.filter(l => l.amount != null)
    const num = (v: string) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : 0 }
    const next = f.lines.map(l => ({ ...l, amount: l.amount == null ? null : num(pricing.vals[l.name] ?? '') }))
    const visitN = f.visitCharge == null ? null : num(pricing.visit)
    const total = linesTotal(next, l => l.amount, visitN)
    return (
      <View style={[st.fee, { gap: 8 }]}>
        {priced.map(l => (
          <View key={l.name} style={{ gap: 4 }}>
            <Text style={st.small}>{l.qty} × {l.name} · {side === 'consultant' ? `your fee ${feeLabel(l)}, they ask ${feeLabel(l, l.ask ?? l.amount)}` : `their price ${feeLabel(l)}`}</Text>
            <TextInput value={pricing.vals[l.name] ?? ''} keyboardType="number-pad" style={st.input}
              onChangeText={v => setPricing(p => p && { ...p, vals: { ...p.vals, [l.name]: v.replace(/[^\d]/g, '').slice(0, l.type === 'percent' ? 3 : 6) } })}
              placeholder={l.type === 'percent' ? '%' : '₹'} placeholderTextColor={C.faint} />
          </View>
        ))}
        {f.visitCharge != null && (
          <View style={{ gap: 4 }}>
            <Text style={st.small}>Visit charge (₹) · {side === 'consultant' ? `yours ${inr(f.visitCharge)}, they ask ${f.visitAsk ? inr(f.visitAsk) : 'to waive'}` : `their price ${inr(f.visitCharge)}`}</Text>
            <TextInput value={pricing.visit} keyboardType="number-pad" style={st.input} onChangeText={v => setPricing(p => p && { ...p, visit: v.replace(/[^\d]/g, '').slice(0, 5) })} />
          </View>
        )}
        <TextInput value={pricing.note} onChangeText={v => setPricing(p => p && { ...p, note: v })} maxLength={200} placeholder="Note (optional)" placeholderTextColor={C.faint} style={st.input} />
        <View style={st.feeRow}><Text style={st.feeAmt}>{side === 'consultant' ? 'Your New Price' : 'You’d Like'}</Text><Text style={st.feeAmt}>{money(total, next)}</Text></View>
        {side === 'consultant' && (
          <Button label="Meet in the Middle" kind="ghost" onPress={() => setPricing(p => p && {
            ...p,
            vals: Object.fromEntries(priced.map(l => [l.name, String(mid(l, l.ask ?? (l.amount as number), l.amount as number))])),
            visit: f.visitCharge == null ? '' : String(Math.round(((f.visitAsk ?? f.visitCharge) + f.visitCharge) / 2 / 100) * 100),
          })} />
        )}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label="Back" kind="ghost" style={{ flex: 1 }} onPress={() => setPricing(null)} />
          <Button label={side === 'consultant' ? 'Send New Price' : 'Send'} style={{ flex: 1 }} busy={busy === r.id}
            onPress={() => act(r.id, side === 'consultant' ? 'counter' : 'negotiate', { lines: priced.map(l => ({ name: l.name, amount: num(pricing.vals[l.name] ?? '') })), visit: visitN, note: pricing.note })} />
        </View>
      </View>
    )
  }

  function actions(r: Req, side: 'gp' | 'consultant') {
    if (pricing?.id === r.id) return priceForm(r, side)
    const f = r.fee
    const b = busy === r.id
    const ask = f ? linesTotal(f.lines, l => l.ask ?? l.amount, f.visitAsk ?? f.visitCharge) : 0
    const price = f ? linesTotal(f.lines, l => l.amount, f.visitCharge) : 0
    if (askDay?.id === r.id) {
      return (
        <View style={{ gap: 8 }}>
          <TextInput value={askDay.day} onChangeText={v => setAskDay({ id: r.id, day: v })} maxLength={80} placeholder="Sat 5 Dec, 11 AM to 3 PM" placeholderTextColor={C.faint} style={st.input} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label="Back" kind="ghost" style={{ flex: 1 }} onPress={() => setAskDay(null)} />
            <Button label="Send" style={{ flex: 1 }} busy={b} onPress={() => act(r.id, 'other_day', { day: askDay.day })} />
          </View>
        </View>
      )
    }
    if (side === 'consultant' && r.status === 'sent') {
      if (f?.status === 'consultant_offered') return <Text style={[st.small, { color: C.amberInk }]}>You offered {money(price, f.lines)}. Waiting for {r.other.name} to accept or negotiate.</Text>
      return (
        <View style={{ gap: 8 }}>
          <Button label={f?.status === 'gp_asked' ? `Accept ${money(ask, f.lines)}` : 'Accept'} busy={b} onPress={() => act(r.id, 'accept')} />
          {f?.status === 'gp_asked' && <Button label="Offer New Price" kind="ghost" onPress={() => openPricing(r, 'consultant')} />}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label="Another Day" kind="ghost" style={{ flex: 1 }} onPress={() => setAskDay({ id: r.id, day: '' })} />
            <Button label="Can’t This Time" kind="ghost" style={{ flex: 1 }} onPress={() => act(r.id, 'decline')} />
          </View>
        </View>
      )
    }
    if (side === 'gp' && r.status === 'sent' && f?.status === 'consultant_offered') {
      const more = f.round < maxRounds
      return (
        <View style={{ gap: 8 }}>
          {!more && <Text style={[st.small, { color: C.amberInk }]}>That’s {maxRounds} rounds. Accept the price, or call to settle it.</Text>}
          <Button label={`Accept ${money(price, f.lines)}`} busy={b} onPress={() => act(r.id, 'accept_price')} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {more && <Button label="Negotiate Again" kind="ghost" style={{ flex: 1 }} onPress={() => openPricing(r, 'gp')} />}
            <Button label="Cancel Request" kind="ghost" style={{ flex: 1 }} onPress={() => act(r.id, 'cancel')} />
          </View>
        </View>
      )
    }
    if (side === 'gp' && r.status === 'other_day' && r.suggestedDay) {
      return (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label={`Confirm ${r.suggestedDay}`} style={{ flex: 1 }} busy={b} onPress={() => act(r.id, 'accept_suggested')} />
          <Button label="Cancel" kind="ghost" style={{ flex: 1 }} onPress={() => act(r.id, 'cancel')} />
        </View>
      )
    }
    if (side === 'gp' && r.status === 'accepted') {
      return (
        <View style={{ gap: 6 }}>
          <Text style={st.small}>After the visit: how did it go? Private, only dentistIN sees it.</Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {[['good', 'Good'], ['okay', 'Okay'], ['problem', 'Problem']].map(([v, l]) => <Chip key={v} label={l} on={r.rating === v} onPress={() => act(r.id, 'rate', { rating: v })} />)}
          </View>
        </View>
      )
    }
    if (side === 'gp' && (r.status === 'sent' || r.status === 'other_day')) return <Button label="Cancel Request" kind="ghost" busy={b} onPress={() => act(r.id, 'cancel')} />
    return null
  }

  function pill(r: Req, side: 'gp' | 'consultant') {
    let p = STATUS[r.status] || STATUS.sent
    if (r.status === 'sent' && r.fee?.status === 'gp_asked') p = side === 'consultant' ? ['Fee to Answer', C.amberSoft, C.amberInk] : ['Negotiating Fee', '#EFF6FF', '#1D4ED8']
    if (r.status === 'sent' && r.fee?.status === 'consultant_offered') p = side === 'gp' ? ['New Price to Answer', C.amberSoft, C.amberInk] : ['Negotiating Fee', '#EFF6FF', '#1D4ED8']
    return <Text style={[st.pill, { backgroundColor: p[1], color: p[2] }]}>{p[0]}</Text>
  }

  const list = data ? (tab === 'toMe' ? data.toMe : data.sent) : []
  const side: 'gp' | 'consultant' = tab === 'toMe' ? 'consultant' : 'gp'

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar title="Consultant Requests" right={<BarIcon name="search" label="Find a Consultant" onPress={() => router.push('/consultants')} />} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 28 }} keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}>
          {error ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
            : !data ? [0, 1].map(i => <Skeleton key={i} style={{ height: 140, borderRadius: R.card }} />)
            : !data.enabled ? <Card><Text style={{ color: C.body, fontSize: 15 }}>Consultant requests open soon.</Text></Card>
            : (
              <>
                {(data.isConsultant || data.toMe.length > 0) && (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Chip label={`To Me (${data.toMe.length})`} on={tab === 'toMe'} onPress={() => { setTab('toMe'); setPricing(null) }} />
                    <Chip label={`Sent (${data.sent.length})`} on={tab === 'sent'} onPress={() => { setTab('sent'); setPricing(null) }} />
                  </View>
                )}
                {list.length === 0 && (
                  <Card style={{ gap: 10 }}>
                    <Text style={{ color: C.body, fontSize: 15 }}>{tab === 'sent' ? 'You haven’t requested a consultant yet.' : 'No requests to you yet.'}</Text>
                    {tab === 'sent' && <Button label="Find a Consultant" kind="ghost" onPress={() => router.push('/consultants')} />}
                  </Card>
                )}
                {list.map(r => (
                  <Card key={r.id} style={{ gap: 8 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                      <Pressable style={{ flex: 1 }} disabled={side !== 'gp' || !r.other.slug} onPress={() => r.other.slug && router.push({ pathname: '/consultant/[slug]', params: { slug: r.other.slug } })}>
                        <Text style={st.name}>{r.other.name}</Text>
                        {r.other.clinic ? <Text style={st.small}>{r.other.clinic}</Text> : null}
                      </Pressable>
                      {pill(r, side)}
                    </View>
                    <Text style={st.body}><Text style={{ fontWeight: '700' }}>When: </Text>{r.when}</Text>
                    <Text style={st.body}><Text style={{ fontWeight: '700' }}>For: </Text>{r.procedures}</Text>
                    {r.note ? <Text style={st.small}>{r.note}</Text> : null}
                    {r.status === 'other_day' && <Text style={[st.small, { color: C.amberInk }]}>{r.suggestedDay ? (side === 'gp' ? `${r.other.name} suggests ${r.suggestedDay}.` : `You suggested ${r.suggestedDay}.`) : 'Choosing another day.'}</Text>}
                    {feeCard(r, side)}
                    {r.number ? (
                      <Pressable onPress={() => Linking.openURL(`tel:${r.number!.replace(/\s/g, '')}`)}>
                        <Text style={st.body}>{r.callTime ? 'Settle it on a call: ' : 'Their number: '}<Text style={{ fontWeight: '800', color: C.tealDark }}>{r.number}</Text></Text>
                      </Pressable>
                    ) : null}
                    {actions(r, side)}
                  </Card>
                ))}
              </>
            )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  name: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  body: { fontSize: 14, color: C.body },
  small: { fontSize: 13, color: C.mute, lineHeight: 18 },
  pill: { fontSize: 11.5, fontWeight: '800', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 99, overflow: 'hidden' },
  fee: { backgroundColor: C.bg, borderRadius: 12, padding: 10, gap: 4 },
  feeHead: { fontSize: 12.5, fontWeight: '800', color: C.mute },
  feeRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  feeAmt: { fontSize: 14, fontWeight: '800', color: C.ink },
  input: { minHeight: 46, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink, backgroundColor: '#fff' },
})
