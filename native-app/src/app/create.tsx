// The + sheet: one place for everything new.
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { ASK_DENTISTIN_ON } from '../lib/config'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { tap } from '../components/ui'
import { C } from '../lib/theme'

type IconName = keyof typeof Ionicons.glyphMap
const OPTIONS: Array<{ icon: IconName; bg: string; fg: string; title: string; sub: string; go: () => void }> = [
  { icon: 'camera-outline', bg: '#D9EDFB', fg: C.tealDark, title: 'Post a Case', sub: 'Photos from camera or gallery', go: () => router.push('/post') },
  // Dentist jobs (4 Dec 2026; 2nd since 10 Dec): the form says so if you have no clinic yet.
  { icon: 'briefcase-outline', bg: '#DCFCE7', fg: '#15803D', title: 'Post a Job', sub: 'Hire an associate, consultant or locum', go: () => router.push('/job-new') },
  { icon: 'chatbubbles-outline', bg: '#FEF3C7', fg: '#B45309', title: 'Ask Colleagues', sub: 'Get opinions on a tricky case', go: () => router.push({ pathname: '/post', params: { ask: '1' } }) },
  { icon: 'sparkles-outline', bg: '#E0E7FF', fg: '#4338CA', title: 'Ask dentistIN', sub: 'Answers from research, with sources', go: () => router.push('/ask') },
  { icon: 'create-outline', bg: '#FCE7F3', fg: '#BE185D', title: 'Share an Update', sub: 'A question or news for colleagues', go: () => router.push('/update') },
]

export default function Create() {
  const insets = useSafeAreaInsets()
  return (
    <View style={[st.wrap, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
      <View style={st.head}>
        <Text style={st.title}>Create</Text>
        <Pressable hitSlop={10} onPress={() => { tap(); router.back(); router.push('/drafts') }}><Text style={st.drafts}>Drafts</Text></Pressable>
      </View>
      {OPTIONS.filter(x => ASK_DENTISTIN_ON || x.title !== 'Ask dentistIN').map(o => (
        <Pressable key={o.title} style={({ pressed }) => [st.opt, pressed && { opacity: 0.8 }]}
          onPress={() => { tap(); router.back(); o.go() }}>
          <View style={[st.icon, { backgroundColor: o.bg }]}><Ionicons name={o.icon} size={24} color={o.fg} /></View>
          <View style={{ flex: 1 }}>
            <Text style={st.optTitle}>{o.title}</Text>
            <Text style={st.optSub}>{o.sub}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={C.faint} />
        </Pressable>
      ))}
    </View>
  )
}

const st = StyleSheet.create({
  wrap: { backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 20, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  title: { fontSize: 22, fontWeight: '800', color: C.ink },
  drafts: { fontSize: 15, fontWeight: '700', color: C.tealDark },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 16, backgroundColor: '#F8FAFC', minHeight: 68 },
  icon: { width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  optTitle: { fontSize: 16, fontWeight: '700', color: C.ink },
  optSub: { fontSize: 13, color: C.mute, marginTop: 1 },
  note: { fontSize: 12.5, color: C.mute, textAlign: 'center', marginTop: 4 },
})
