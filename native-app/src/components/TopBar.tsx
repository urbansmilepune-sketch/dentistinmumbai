// Back arrow + title bar for screens pushed on top of the tabs.
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { tap } from './ui'
import { C } from '../lib/theme'

export function TopBar({ title, right, onBack }: { title: string; right?: ReactNode; onBack?: () => void }) {
  const back = () => {
    tap()
    if (onBack) return onBack()
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }
  return (
    <View style={st.bar}>
      <Pressable onPress={back} hitSlop={10} style={st.icon} accessibilityLabel="Back">
        <Ionicons name="arrow-back" size={24} color={C.ink} />
      </Pressable>
      <Text style={st.title} numberOfLines={1}>{title}</Text>
      {right}
    </View>
  )
}

export function BarIcon({ name, onPress, label, color = C.ink }: { name: keyof typeof Ionicons.glyphMap; onPress: () => void; label: string; color?: string }) {
  return (
    <Pressable onPress={() => { tap(); onPress() }} hitSlop={8} style={st.icon} accessibilityLabel={label}>
      <Ionicons name={name} size={22} color={color} />
    </Pressable>
  )
}

const st = StyleSheet.create({
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 18, fontWeight: '800', color: C.ink, letterSpacing: -0.2 },
})
