// The patient sheet: allergies, medicines and conditions first (so they are
// seen before treatment), then dues, upcoming appointments, recent visits and
// bills, with Start visit and Treatment plans. Phase 2 (Dec 2026) adds the
// full history, X-rays and photos, consent, Edit Details and New Bill.
import { useCallback, useState } from 'react'
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, Button, Card, Skeleton, tap } from '../../components/ui'
import { TopBar } from '../../components/TopBar'
import { api } from '../../lib/api'
import { STATUS, longDate, shortDate, whatsappUrl } from '../../lib/clinic'
import { slot } from '../../lib/format'
import { C, R } from '../../lib/theme'
import { useHome } from '../../lib/useHome'
import { can } from '../../lib/role'

type Field = { state: 'blank' | 'none' | 'value'; text: string | null }
interface Sheet {
  id: string; name: string; phone: string | null; email: string | null; age: number | null; gender: string | null
  bloodGroup: string | null; uhid: string | null; since: string
  allergies: Field; medicines: Field; conditions: Field; dues: number
  upcoming: Array<{ id: string; date: string; time: string | null; status: string; treatment: string | null }>
  visits: Array<{ id: string; date: string; complaint: string | null; done: string | null }>
  invoices: Array<{ id: string; no: string; date: string; total: number; status: string }>
}

type Tool = [keyof typeof Ionicons.glyphMap, string, () => void, boolean]
// Rows of 3 with flex: 1 (a percentage width wrapped to 2 columns on some Android phones).
function rows3<T>(list: T[]): T[][] { const out: T[][] = []; for (let i = 0; i < list.length; i += 3) out.push(list.slice(i, i + 3)); return out }

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`

export default function PatientSheet() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const staff = useHome().data?.staff ?? null
  const [p, setP] = useState<Sheet | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try {
      setP(await api<Sheet>(`/api/app/patients/${id}`))
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setRefreshing(false)
    }
  }, [id])
  useFocusEffect(useCallback(() => { load() }, [load]))

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title={p?.name || 'Patient'} />
      <ScrollView
        contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
      >
        {error && !p ? (
          <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
        ) : !p ? (
          <View style={{ gap: 12 }}>{[90, 150, 110, 110].map((h, i) => <Skeleton key={i} style={{ height: h, borderRadius: R.card }} />)}</View>
        ) : (
          <>
            <Card style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Avatar name={p.name} photo={null} size={52} />
                <View style={{ flex: 1 }}>
                  <Text style={st.name}>{p.name}</Text>
                  <Text style={st.sub}>{[p.age != null ? `${p.age} yrs` : null, p.gender ? p.gender.charAt(0).toUpperCase() + p.gender.slice(1) : null, p.bloodGroup ? `Blood ${p.bloodGroup}` : null].filter(Boolean).join(' · ') || 'No details yet'}</Text>
                  <Text style={st.sub}>{[p.phone, p.uhid ? `ID ${p.uhid}` : null].filter(Boolean).join(' · ')}</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {p.phone ? <Button label="Call" kind="light" style={{ flex: 1 }} icon={<Ionicons name="call" size={17} color={C.ink} />} onPress={() => Linking.openURL(`tel:${p.phone}`)} /> : null}
                {p.phone ? <Button label="WhatsApp" kind="light" style={{ flex: 1 }} icon={<Ionicons name="logo-whatsapp" size={18} color={C.whatsapp} />} onPress={() => Linking.openURL(whatsappUrl(p.phone!))} /> : null}
                <Button label="Book" style={{ flex: 1 }} icon={<Ionicons name="add" size={18} color="#fff" />}
                  onPress={() => router.push({ pathname: '/walkin', params: { name: p.name, phone: p.phone || '' } })} />
              </View>
            </Card>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button label="Start Visit" style={{ flex: 1 }} icon={<Ionicons name="medkit-outline" size={18} color="#fff" />} onPress={() => router.push(`/visit/${p.id}`)} />
              {can(staff, ['associate_dentist']) ? <Button label="Plans" kind="light" style={{ flex: 1 }} icon={<Ionicons name="clipboard-outline" size={18} color={C.ink} />} onPress={() => router.push(`/plan/${p.id}`)} /> : null}
            </View>

            <View style={{ gap: 8 }}>
              {rows3(([
                ['time-outline', 'History', () => router.push({ pathname: '/patient-history', params: { id: p.id } }), true],
                ['images-outline', 'X-Rays & Photos', () => router.push({ pathname: '/patient-images', params: { id: p.id, name: p.name } }), !staff],
                ['create-outline', 'Consent Form', () => router.push({ pathname: '/consent', params: { patientId: p.id, name: p.name, phone: p.phone || '' } }), can(staff, ['associate_dentist', 'reception'])],
                ['receipt-outline', 'New Bill', () => router.push({ pathname: '/bill', params: { patientId: p.id, name: p.name } }), can(staff, ['reception'])],
                ['person-outline', 'Edit Details', () => router.push({ pathname: '/patient-edit', params: { id: p.id } }), true],
              ] as Tool[]).filter(t => t[3])).map((row, r) => (
                <View key={r} style={{ flexDirection: 'row', gap: 8 }}>
                  {row.map(([icon, label, go]) => (
                    <Pressable key={label} onPress={() => { tap(); go() }} style={st.tool} accessibilityLabel={label} android_ripple={{ color: 'rgba(0,0,0,0.06)' }}>
                      <Ionicons name={icon} size={20} color={C.tealDark} />
                      <Text style={st.toolText} numberOfLines={2}>{label}</Text>
                    </Pressable>
                  ))}
                  {row.length < 3 ? Array.from({ length: 3 - row.length }, (_, i) => <View key={`pad${i}`} style={{ flex: 1 }} />) : null}
                </View>
              ))}
            </View>

            <Card style={{ gap: 10 }}>
              <Text style={st.h}>Before You Treat</Text>
              <Safety label="Allergies" f={p.allergies} danger />
              <Safety label="Medicines" f={p.medicines} />
              <Safety label="Medical History" f={p.conditions} />
            </Card>

            {p.dues > 0 ? (
              <Pressable onPress={() => { tap(); router.push('/bills') }} style={st.dues}>
                <Ionicons name="wallet-outline" size={22} color={C.amberInk} />
                <Text style={st.duesText}>{inr(p.dues)} unpaid</Text>
                <Text style={st.duesLink}>Bills ›</Text>
              </Pressable>
            ) : null}

            <Section title="Coming Up" empty="No upcoming appointments.">
              {p.upcoming.map(a => {
                const s = STATUS[a.status] ?? STATUS.confirmed
                return (
                  <View key={a.id} style={st.line}>
                    <View style={{ flex: 1 }}>
                      <Text style={st.lineMain}>{longDate(a.date)}{a.time ? `, ${slot(a.time)}` : ''}</Text>
                      <Text style={st.sub}>{a.treatment || 'Consultation'}</Text>
                    </View>
                    <Text style={[st.pill, { backgroundColor: s.bg, color: s.fg }]}>{s.label}</Text>
                  </View>
                )
              })}
            </Section>

            <Section title="Visits" empty="No visits recorded yet.">
              {p.visits.map(v => (
                <View key={v.id} style={st.line}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.lineMain}>{shortDate(v.date)}</Text>
                    {v.complaint ? <Text style={st.sub}>Complaint: {v.complaint}</Text> : null}
                    {v.done ? <Text style={st.body}>{v.done}</Text> : null}
                  </View>
                </View>
              ))}
            </Section>

            <Section title="Bills" empty="No bills yet.">
              {p.invoices.map(i => (
                <Pressable key={i.id} style={st.line} onPress={() => { tap(); router.push({ pathname: '/bill', params: { id: i.id } }) }}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.lineMain}>{inr(i.total)}</Text>
                    <Text style={st.sub}>{[i.no, shortDate(i.date)].filter(Boolean).join(' · ')}</Text>
                  </View>
                  <Text style={[st.pill, i.status === 'paid' ? { backgroundColor: '#DCFCE7', color: '#166534' } : { backgroundColor: C.amberSoft, color: C.amberInk }]}>
                    {i.status === 'paid' ? 'Paid' : i.status === 'overdue' ? 'Overdue' : 'Unpaid'}
                  </Text>
                </Pressable>
              ))}
            </Section>

            <Text style={st.since}>Patient since {shortDate(p.since)}</Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

function Safety({ label, f, danger }: { label: string; f: Field; danger?: boolean }) {
  const tone = f.state === 'blank'
    ? { bg: C.amberSoft, fg: C.amberInk, text: 'Not asked yet', icon: 'help-circle' as const }
    : f.state === 'none'
      ? { bg: '#F0FDF4', fg: '#166534', text: 'None', icon: 'checkmark-circle' as const }
      : danger
        ? { bg: C.redSoft, fg: '#991B1B', text: f.text || '', icon: 'warning' as const }
        : { bg: '#F8FAFC', fg: C.ink, text: f.text || '', icon: 'information-circle' as const }
  return (
    <View style={[st.safety, { backgroundColor: tone.bg }]}>
      <Ionicons name={tone.icon} size={20} color={tone.fg} />
      <View style={{ flex: 1 }}>
        <Text style={[st.safetyLabel, { color: tone.fg }]}>{label}</Text>
        <Text style={[st.safetyText, { color: tone.fg }]}>{tone.text}</Text>
      </View>
    </View>
  )
}

function Section({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <Card style={{ gap: 4 }}>
      <Text style={st.h}>{title}</Text>
      {children.length ? children : <Text style={[st.sub, { paddingVertical: 6 }]}>{empty}</Text>}
    </Card>
  )
}

const st = StyleSheet.create({
  name: { fontSize: 20, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  sub: { fontSize: 13.5, color: C.mute, marginTop: 1 },
  body: { fontSize: 14, color: C.body, marginTop: 3, lineHeight: 19 },
  h: { fontSize: 15, fontWeight: '800', color: C.ink, marginBottom: 2 },
  safety: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderRadius: 12, padding: 12 },
  safetyLabel: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.3 },
  safetyText: { fontSize: 15, fontWeight: '600', marginTop: 2, lineHeight: 20 },
  dues: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.amberSoft, borderRadius: R.card, padding: 14 },
  duesText: { flex: 1, fontSize: 16, fontWeight: '800', color: C.amberInk },
  duesLink: { fontSize: 14, fontWeight: '700', color: C.amberInk },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  lineMain: { fontSize: 15, fontWeight: '700', color: C.ink },
  pill: { fontSize: 11.5, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  tool: { flex: 1, minHeight: 66, borderRadius: R.card, backgroundColor: '#fff', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4, overflow: 'hidden' },
  toolText: { fontSize: 12.5, fontWeight: '700', color: C.ink, textAlign: 'center' },
  since: { fontSize: 12.5, color: C.faint, textAlign: 'center' },
})
