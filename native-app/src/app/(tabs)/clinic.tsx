// Clinic: today's numbers now. The full day list, swipe Done/Move and the
// patient sheet arrive in phase 3 (they need new clinic APIs).
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button, Card, Skeleton } from '../../components/ui'
import { useHome } from '../../lib/useHome'
import { rupees, slot } from '../../lib/format'
import { C, R } from '../../lib/theme'

export default function Clinic() {
  const { data, refreshing, reload, error } = useHome()
  const dash = data?.clinic.domain ? `https://${data.clinic.domain}/for-dentists/dashboard` : null

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <View style={st.bar}><Text style={st.title}>Clinic</Text></View>
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12 }}
        refreshControl={<RefreshControl refreshing={refreshing && !!data} onRefresh={reload} colors={[C.tealDark]} />}>
        {!data ? (error ? <Card><Text style={{ color: C.body }}>{error}</Text></Card> : (
          <>
            <Skeleton style={{ height: 120, borderRadius: R.card }} />
            <Skeleton style={{ height: 90, borderRadius: R.card }} />
          </>
        )) : (
          <>
            <View style={st.next}>
              <Text style={st.nextLabel}>Next patient</Text>
              {data.today.next ? (
                <>
                  <Text style={st.nextName}>{data.today.next.patientName}</Text>
                  <Text style={st.nextSub}>{[slot(data.today.next.time), data.today.next.treatment].filter(Boolean).join(' · ')}</Text>
                </>
              ) : <Text style={st.nextName}>No one waiting</Text>}
            </View>
            <View style={st.grid}>
              <Stat n={String(data.today.total)} label="Appointments today" />
              <Stat n={String(data.today.done)} label="Seen so far" />
              <Stat n={String(data.clinic.requests)} label="Booking requests" warn={data.clinic.requests > 0} />
              <Stat n={rupees(data.today.unpaidAmount)} label={`${data.clinic.unpaid} unpaid bills`} />
            </View>
            {dash && <Button label="Open full clinic dashboard" onPress={() => Linking.openURL(dash)} />}
            <Card style={{ backgroundColor: C.tealSoft, borderColor: C.tealSoft }}>
              <Text style={{ color: '#134E4A', fontSize: 14, lineHeight: 20 }}>
                Coming next in the app: today&apos;s list, swipe to mark Done, accept booking requests and the patient sheet.
              </Text>
            </Card>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

function Stat({ n, label, warn }: { n: string; label: string; warn?: boolean }) {
  return (
    <View style={[st.stat, warn && { backgroundColor: C.amberSoft, borderColor: C.amberSoft }]}>
      <Text style={[st.statN, warn && { color: C.amberInk }]}>{n}</Text>
      <Text style={st.statL}>{label}</Text>
    </View>
  )
}

const st = StyleSheet.create({
  bar: { height: 56, justifyContent: 'center', paddingHorizontal: 16, backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  title: { fontSize: 22, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  next: { backgroundColor: C.navy, borderRadius: R.card, padding: 16 },
  nextLabel: { color: '#99F6E4', fontSize: 13, fontWeight: '600' },
  nextName: { color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 4 },
  nextSub: { color: '#CBD5E1', fontSize: 14, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { flexBasis: '48%', flexGrow: 1, backgroundColor: '#fff', borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, padding: 14 },
  statN: { fontSize: 24, fontWeight: '800', color: C.ink },
  statL: { fontSize: 13, color: C.mute, marginTop: 2 },
})
