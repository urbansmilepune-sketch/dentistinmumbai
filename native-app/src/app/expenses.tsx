// Expenses: money collected vs spent this month, add an expense, delete one.
// Uses the website's own /api/dentist/expenses routes; collected money comes
// from paid bills (/api/app/money).
import { useCallback, useEffect, useState } from 'react'
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar, BarIcon } from '../components/TopBar'
import { showActions } from '../components/ActionSheet'
import { api, send } from '../lib/api'
import { addDays, shortDate } from '../lib/clinic'
import { C, R } from '../lib/theme'

interface Expense { id: string; category: string; description: string | null; amount: number; expense_date: string; payment_mode: string | null }
const CATS: Array<[string, string]> = [['rent_emi', 'Rent/EMI'], ['utilities', 'Utilities'], ['marketing', 'Marketing'], ['equipment', 'Equipment'], ['lab_work', 'Lab Work'], ['miscellaneous', 'Other']]
const CAT = Object.fromEntries(CATS)
const MODES: Array<[string, string]> = [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['bank', 'Bank']]
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`
function istToday(): string { return new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10) }

export default function Expenses() {
  const today = istToday()
  const [ym, setYm] = useState({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) })
  const [list, setList] = useState<Expense[] | null>(null)
  const [money, setMoney] = useState<{ collected: number; unpaid: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ category: 'miscellaneous', amount: '', description: '', date: today, mode: 'cash' })
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [e, m] = await Promise.all([
        api<{ expenses: Expense[] }>(`/api/dentist/expenses?month=${ym.m}&year=${ym.y}`),
        api<{ collected: number; unpaid: number }>(`/api/app/money?month=${ym.m}&year=${ym.y}`).catch(() => null),
      ])
      setList(e.expenses); setMoney(m); setError(null)
    } catch (err) { setError((err as Error).message) }
    finally { setRefreshing(false) }
  }, [ym])
  useEffect(() => { load() }, [load])

  const shift = (n: number) => { tap(); setList(null); setYm(({ y, m }) => { const t = y * 12 + (m - 1) + n; return { y: Math.floor(t / 12), m: (t % 12) + 1 } }) }
  const spent = list?.reduce((s, e) => s + Number(e.amount || 0), 0) ?? 0
  const isThisMonth = ym.y === Number(today.slice(0, 4)) && ym.m === Number(today.slice(5, 7))

  async function save() {
    const amount = Number(form.amount)
    if (!(amount > 0)) return Alert.alert('Add the amount')
    setBusy(true)
    try {
      await send('/api/dentist/expenses', { category: form.category, amount, description: form.description.trim(), expense_date: form.date, payment_mode: form.mode })
      tap(); setAdding(false); setForm(f => ({ ...f, amount: '', description: '' })); await load()
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }

  function more(e: Expense) {
    tap()
    showActions({
      title: `${CAT[e.category] || 'Expense'} · ${inr(Number(e.amount))}`,
      message: [e.description, shortDate(e.expense_date)].filter(Boolean).join(' · '),
      options: [{ text: 'Delete Expense', destructive: true, onPress: () => Alert.alert('Delete this expense?', '', [
        { text: 'Keep', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: async () => { try { await send(`/api/dentist/expenses/${e.id}`, undefined, 'DELETE'); load() } catch (x) { Alert.alert('Could not delete', (x as Error).message) } } },
      ]) }],
    })
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Expenses" right={<BarIcon name="add" label="Add Expense" onPress={() => setAdding(a => !a)} />} />
      <FlatList
        data={list ?? []}
        keyExtractor={e => e.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 2 }}>
            <View style={st.nav}>
              <Pressable onPress={() => shift(-1)} hitSlop={8} accessibilityLabel="Previous month"><Ionicons name="chevron-back" size={22} color={C.ink} /></Pressable>
              <Text style={st.month}>{MONTHS[ym.m - 1]} {ym.y}</Text>
              <Pressable onPress={() => shift(1)} hitSlop={8} accessibilityLabel="Next month"><Ionicons name="chevron-forward" size={22} color={C.ink} /></Pressable>
            </View>
            <View style={st.total}>
              <View style={{ flex: 1 }}><Text style={st.tLabel}>Collected</Text><Text style={st.tN}>{money ? inr(money.collected) : '–'}</Text></View>
              <View style={{ flex: 1 }}><Text style={st.tLabel}>Spent</Text><Text style={st.tN}>{list ? inr(spent) : '–'}</Text></View>
              <View style={{ flex: 1 }}><Text style={st.tLabel}>Left</Text><Text style={[st.tN, money && money.collected - spent < 0 && { color: '#FCA5A5' }]}>{money && list ? inr(money.collected - spent) : '–'}</Text></View>
            </View>
            {adding ? (
              <Card style={{ gap: 10 }}>
                <Text style={st.h}>Add Expense</Text>
                <View style={st.wrap}>{CATS.map(([k, l]) => <Chip key={k} label={l} on={form.category === k} onPress={() => setForm(f => ({ ...f, category: k }))} />)}</View>
                <TextInput value={form.amount} onChangeText={v => setForm(f => ({ ...f, amount: v.replace(/[^\d]/g, '') }))} placeholder="Amount ₹" placeholderTextColor={C.faint} keyboardType="number-pad" style={st.input} maxLength={9} />
                <TextInput value={form.description} onChangeText={v => setForm(f => ({ ...f, description: v }))} placeholder="What for (optional)" placeholderTextColor={C.faint} style={st.input} maxLength={200} />
                <View style={st.wrap}>
                  <Chip label="Today" on={form.date === today} onPress={() => setForm(f => ({ ...f, date: today }))} />
                  <Chip label="Yesterday" on={form.date === addDays(today, -1)} onPress={() => setForm(f => ({ ...f, date: addDays(today, -1) }))} />
                </View>
                <View style={st.wrap}>{MODES.map(([k, l]) => <Chip key={k} label={l} on={form.mode === k} onPress={() => setForm(f => ({ ...f, mode: k }))} />)}</View>
                <Button label="Save Expense" busy={busy} onPress={save} />
              </Card>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          error ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
            : !list ? <View style={{ gap: 8 }}>{[0, 1, 2].map(i => <Skeleton key={i} style={{ height: 60, borderRadius: R.card }} />)}</View>
            : <Card style={{ alignItems: 'center', paddingVertical: 22, gap: 10 }}>
                <Text style={{ color: C.body, fontSize: 15 }}>No expenses this month.</Text>
                {isThisMonth && !adding ? <Button label="Add Expense" kind="ghost" onPress={() => setAdding(true)} /> : null}
              </Card>
        }
        renderItem={({ item: e }) => (
          <Pressable onPress={() => more(e)} style={st.row}>
            <View style={{ flex: 1 }}>
              <Text style={st.name}>{CAT[e.category] || 'Expense'}</Text>
              <Text style={st.sub} numberOfLines={1}>{[e.description, shortDate(e.expense_date), MODES.find(m => m[0] === e.payment_mode)?.[1] || e.payment_mode].filter(Boolean).join(' · ')}</Text>
            </View>
            <Text style={st.amount}>{inr(Number(e.amount))}</Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6 },
  month: { fontSize: 17, fontWeight: '800', color: C.ink },
  total: { flexDirection: 'row', backgroundColor: C.navy, borderRadius: R.card, padding: 14 },
  tLabel: { color: '#B9DDF6', fontSize: 12.5, fontWeight: '700' },
  tN: { color: '#fff', fontSize: 18, fontWeight: '800', marginTop: 2 },
  h: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: R.card, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  name: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mute, marginTop: 1 },
  amount: { fontSize: 16, fontWeight: '800', color: C.ink },
})
