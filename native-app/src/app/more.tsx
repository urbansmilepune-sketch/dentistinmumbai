// More (App Home v2, 3 Dec 2026): the 4th box on the Home clinic card opens
// four shortcuts, kept short on purpose (Ashish, 3 Dec 2026).
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { ASK_DENTISTIN_ON } from '../lib/config'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { tap } from '../components/ui'
import { C } from '../lib/theme'

type IconName = keyof typeof Ionicons.glyphMap
const ITEMS: Array<{ icon: IconName; bg: string; fg: string; label: string; go: () => void }> = [
  { icon: 'calendar-outline', bg: '#D9EDFB', fg: C.tealDark, label: 'Clinic Dashboard', go: () => router.navigate({ pathname: '/clinic', params: { view: 'today' } }) },
  { icon: 'sparkles-outline', bg: '#E0E7FF', fg: '#4338CA', label: 'Ask dentistIN', go: () => router.push('/ask') },
  { icon: 'school-outline', bg: '#FEF3C7', fg: '#B45309', label: 'Events & Courses', go: () => router.push('/events') },
  { icon: 'medkit-outline', bg: '#CFFAFE', fg: '#0E7490', label: 'Consultants', go: () => router.push('/consultants') },
]

export default function More() {
  const insets = useSafeAreaInsets()
  return (
    <View style={[st.wrap, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
      <Text style={st.title}>More</Text>
      <View style={st.grid}>
        {ITEMS.filter(x => ASK_DENTISTIN_ON || x.label !== 'Ask dentistIN').map(i => (
          <Pressable key={i.label} style={({ pressed }) => [st.cell, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={i.label}
            onPress={() => { tap(); router.back(); i.go() }}>
            <View style={[st.icon, { backgroundColor: i.bg }]}><Ionicons name={i.icon} size={26} color={i.fg} /></View>
            <Text style={st.label}>{i.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  )
}

const st = StyleSheet.create({
  wrap: { backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 20 },
  title: { fontSize: 20, fontWeight: '800', color: C.ink, marginBottom: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 },
  cell: { width: '25%', alignItems: 'center', gap: 8 },
  icon: { width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 13, fontWeight: '600', color: C.body, textAlign: 'center' },
})
