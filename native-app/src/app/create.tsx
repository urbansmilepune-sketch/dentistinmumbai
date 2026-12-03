// The + sheet: one place for everything new.
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { tap } from '../components/ui'
import { webUrl } from '../lib/config'
import { C } from '../lib/theme'

type IconName = keyof typeof Ionicons.glyphMap
const OPTIONS: Array<{ icon: IconName; bg: string; fg: string; title: string; sub: string; path: string }> = [
  { icon: 'camera-outline', bg: '#CCFBF1', fg: C.tealDark, title: 'Post a case', sub: 'Photos from camera or gallery', path: '/cases/new' },
  { icon: 'chatbubbles-outline', bg: '#FEF3C7', fg: '#B45309', title: 'Ask colleagues', sub: 'Get opinions on a tricky case', path: '/cases/new' },
  { icon: 'sparkles-outline', bg: '#E0E7FF', fg: '#4338CA', title: 'Ask DentistIn', sub: 'Answers with sources, in seconds', path: '/ask' },
  { icon: 'create-outline', bg: '#FCE7F3', fg: '#BE185D', title: 'Share an update', sub: 'A thought, a course, a milestone', path: '/' },
]

export default function Create() {
  const insets = useSafeAreaInsets()
  return (
    <View style={[st.wrap, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
      <View style={st.head}>
        <Text style={st.title}>Create</Text>
        <Pressable hitSlop={10} onPress={() => { tap(); Linking.openURL(webUrl('/cases/drafts')) }}><Text style={st.drafts}>Drafts</Text></Pressable>
      </View>
      {OPTIONS.map(o => (
        <Pressable key={o.title} style={({ pressed }) => [st.opt, pressed && { opacity: 0.8 }]}
          onPress={() => { tap(); router.back(); Linking.openURL(webUrl(o.path)) }}>
          <View style={[st.icon, { backgroundColor: o.bg }]}><Ionicons name={o.icon} size={24} color={o.fg} /></View>
          <View style={{ flex: 1 }}>
            <Text style={st.optTitle}>{o.title}</Text>
            <Text style={st.optSub}>{o.sub}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={C.faint} />
        </Pressable>
      ))}
      <Text style={st.note}>These open on dentistinindia.in for now. They move into the app in the next update.</Text>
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
