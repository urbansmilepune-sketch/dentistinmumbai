// A list of choices that slides up from the bottom (same on Android and
// iPhone). Android's own dialogs show at most 3 buttons, so longer menus
// (appointment actions, photo type) use this instead.
//   showActions({ title, options: [{ text, onPress, destructive? }] })
// <ActionSheetHost /> is mounted once in the root layout.
import { useEffect, useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { tap } from './ui'
import { C } from '../lib/theme'

/** top: shown as a big button above the list (the 1-2 things done most).
 *  pair: shown side by side under those (e.g. Call and WhatsApp). */
export interface ActionOption { text: string; onPress: () => void; destructive?: boolean; top?: boolean; pair?: boolean }
interface Sheet { title?: string; message?: string; options: ActionOption[] }

let setter: ((s: Sheet | null) => void) | null = null

export function showActions(s: Sheet) {
  setter?.(s)
}

export function ActionSheetHost() {
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const insets = useSafeAreaInsets()
  useEffect(() => { setter = setSheet; return () => { setter = null } }, [])
  const close = () => setSheet(null)
  const run = (o: ActionOption) => { tap(); close(); setTimeout(o.onPress, 250) }
  const top = sheet?.options.filter(o => o.top).slice(0, 2) ?? []
  const pair = sheet?.options.filter(o => o.pair && !o.top) ?? []
  const rest = sheet?.options.filter(o => !top.includes(o) && !pair.includes(o)) ?? []
  return (
    <Modal visible={!!sheet} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <Pressable style={st.backdrop} onPress={close} accessibilityLabel="Close" />
      <View style={[st.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 4 }]}>
        <View style={st.grabber} />
        {sheet?.title ? <Text style={st.title} numberOfLines={2}>{sheet.title}</Text> : null}
        {sheet?.message ? <Text style={st.message} numberOfLines={4}>{sheet.message}</Text> : null}
        {top.length ? (
          <View style={st.topRow}>
            {top.map((o, i) => (
              <Pressable key={o.text} onPress={() => run(o)} style={({ pressed }) => [st.topBtn, i === 0 ? st.topMain : st.topOther, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                <Text style={[st.topText, i === 0 && { color: '#fff' }]} numberOfLines={1}>{o.text}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {pair.length ? (
          <View style={[st.topRow, { marginTop: top.length ? 8 : 10 }]}>
            {pair.map(o => (
              <Pressable key={o.text} onPress={() => run(o)} style={({ pressed }) => [st.topBtn, st.pairBtn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                <Text style={st.pairText} numberOfLines={1}>{o.text}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <ScrollView style={{ maxHeight: 460 }} bounces={false}>
          {rest.map((o, i) => (
            <Pressable
              key={`${o.text}-${i}`}
              onPress={() => { tap(); close(); setTimeout(o.onPress, 250) }}
              style={({ pressed }) => [st.opt, pressed && { backgroundColor: C.bg }]}
              android_ripple={{ color: 'rgba(0,0,0,0.06)' }}
            >
              <Text style={[st.optText, o.destructive && { color: C.red }]}>{o.text}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <Pressable onPress={close} style={st.cancel}><Text style={st.cancelText}>Close</Text></Pressable>
      </View>
    </Modal>
  )
}

const st = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 12, paddingTop: 8 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: C.line, marginBottom: 8 },
  title: { fontSize: 16, fontWeight: '800', color: C.ink, paddingHorizontal: 8, paddingTop: 4 },
  message: { fontSize: 13.5, color: C.mute, paddingHorizontal: 8, marginTop: 2, lineHeight: 19 },
  opt: { minHeight: 52, justifyContent: 'center', paddingHorizontal: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  optText: { fontSize: 16.5, fontWeight: '600', color: C.ink },
  topRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  topBtn: { flex: 1, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  topMain: { backgroundColor: C.tealDark },
  topOther: { backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#99F6E4' },
  topText: { fontSize: 16, fontWeight: '800', color: C.tealDark },
  pairBtn: { minHeight: 44, backgroundColor: C.bg },
  pairText: { fontSize: 15, fontWeight: '700', color: C.body },
  cancel: { minHeight: 50, marginTop: 8, borderRadius: 12, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontSize: 16, fontWeight: '700', color: C.body },
})
