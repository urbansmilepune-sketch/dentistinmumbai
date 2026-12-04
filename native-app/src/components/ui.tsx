import { useEffect, useRef, type ReactNode } from 'react'
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import { Image } from 'expo-image'
import * as Haptics from 'expo-haptics'
import { C, R, TAP } from '../lib/theme'

export function tap() { Haptics.selectionAsync().catch(() => {}) }

const AVATAR_COLORS = ['#095C99', '#7C3AED', '#0891B2', '#DB2777', '#B45309', '#1D4ED8']
export function Avatar({ name, photo, size = 40 }: { name: string; photo: string | null; size?: number }) {
  const initials = name.replace(/^Dr\.?\s*/i, '').replace(/\(.*?\)/g, '').split(/\s+/).filter(w => /^[A-Za-z\u00C0-\u024F\u0900-\u097F]/.test(w)).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || 'D'
  const bg = AVATAR_COLORS[(name.charCodeAt(0) + name.length) % AVATAR_COLORS.length]
  const box = { width: size, height: size, borderRadius: size / 2 }
  if (photo) return <Image source={photo} style={[box, { backgroundColor: C.line }]} contentFit="cover" transition={150} />
  return (
    <View style={[box, { backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.36 }}>{initials}</Text>
    </View>
  )
}

/** Grey placeholder that gently pulses while content loads. */
export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0.5)).current
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 650, useNativeDriver: true }),
      Animated.timing(v, { toValue: 0.5, duration: 650, useNativeDriver: true }),
    ]))
    loop.start()
    return () => loop.stop()
  }, [v])
  return <Animated.View style={[{ backgroundColor: C.line, borderRadius: 8, opacity: v }, style]} />
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>
}

type BtnKind = 'primary' | 'teal' | 'ghost' | 'light' | 'onDark'
export function Button({ label, onPress, kind = 'primary', busy, disabled, style, icon }: {
  label: string; onPress: () => void; kind?: BtnKind; busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; icon?: ReactNode
}) {
  const k = BTN[kind]
  return (
    <Pressable
      onPress={() => { if (!busy && !disabled) { tap(); onPress() } }}
      disabled={disabled || busy}
      android_ripple={{ color: 'rgba(0,0,0,0.08)' }}
      style={({ pressed }) => [s.btn, { backgroundColor: k.bg, borderColor: k.border ?? k.bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }, style]}
    >
      {busy ? <ActivityIndicator color={k.fg} /> : <>{icon}<Text style={[s.btnText, { color: k.fg }]}>{label}</Text></>}
    </Pressable>
  )
}
const BTN: Record<BtnKind, { bg: string; fg: string; border?: string }> = {
  primary: { bg: C.tealDark, fg: '#fff' },
  teal: { bg: C.teal, fg: '#042F2E' },
  ghost: { bg: '#fff', fg: C.ink, border: '#CBD5E1' },
  light: { bg: C.bg, fg: C.ink },
  onDark: { bg: 'rgba(255,255,255,0.12)', fg: '#fff' },
}

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={() => { tap(); onPress?.() }} style={[s.chip, on && { backgroundColor: C.navy, borderColor: C.navy }]} hitSlop={6}>
      <Text style={[s.chipText, on && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  )
}

export function Row({ label, value, onPress, danger, last }: { label: string; value?: string; onPress: () => void; danger?: boolean; last?: boolean }) {
  return (
    <Pressable onPress={() => { tap(); onPress() }} android_ripple={{ color: 'rgba(0,0,0,0.06)' }}
      style={[s.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }]}>
      <Text style={[s.rowLabel, danger && { color: C.red }]}>{label}</Text>
      {value ? <Text style={s.rowValue} numberOfLines={1}>{value}</Text> : null}
      <Text style={s.rowChevron}>›</Text>
    </Pressable>
  )
}

export const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: R.card, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, padding: 14 },
  btn: { minHeight: TAP, borderRadius: R.button, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, borderWidth: 1, overflow: 'hidden' },
  btnText: { fontSize: 15, fontWeight: '700' },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: R.chip, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: 13, fontWeight: '600', color: C.body },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  rowLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: C.ink },
  rowValue: { fontSize: 13, color: C.mute, maxWidth: 170 },
  rowChevron: { fontSize: 22, color: C.faint, marginLeft: 2 },
  h1: { fontSize: 24, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  mute: { color: C.mute },
})
