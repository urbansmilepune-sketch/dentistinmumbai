// Finish Your Profile on Me for No Clinic Yet dentists and students (9 Dec
// 2026, approved mockup GJ73Uyk8M89v2nmkBnwBtC). Score + checklist come from
// the website (src/lib/profileScore.ts), so it matches admin and the website.
import { useState } from 'react'
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Button, Card, tap } from './ui'
import { pickPhoto, uploadClinicPhoto } from '../lib/photo'
import { homeChanged } from '../lib/useHome'
import { C } from '../lib/theme'

interface Item { key: string; label: string; done: boolean }

const FIX: Record<string, { route: string; cta: string }> = {
  about: { route: '/edit-about', cta: 'Write About You' },
  college: { route: '/batch', cta: 'Add Your College' },
  post: { route: '/create', cta: 'Post Your First Case' },
}

export function FinishProfileCard({ pct, kindLabel, items, note }: { pct: number; kindLabel: string; items: Item[]; note: string }) {
  const [busy, setBusy] = useState(false)
  const [photoDone, setPhotoDone] = useState(false)
  const shown = items.map(i => (i.key === 'photo' && photoDone ? { ...i, done: true } : i))
  const score = shown.filter(i => i.done).length * 20
  if (pct >= 100 || score >= 100) return null

  async function addPhoto() {
    const uri = await pickPhoto('library', true)
    if (!uri) return
    setBusy(true)
    try {
      await uploadClinicPhoto(uri, 'profile')
      setPhotoDone(true)
      homeChanged()
    } catch (e) {
      Alert.alert('Photo Not Saved', (e as Error).message || 'Please try again.')
    } finally {
      setBusy(false)
    }
  }
  const open = (key: string) => {
    tap()
    if (key === 'photo') return addPhoto()
    const fix = FIX[key]
    router.push((fix?.route || '/edit-about') as never)
  }
  const next = shown.find(i => !i.done && (i.key === 'photo' || FIX[i.key]))

  return (
    <Card style={{ gap: 10 }}>
      <View style={st.head}>
        <Text style={st.title}>Finish Your Profile</Text>
        <Text style={st.pct}>{score}%</Text>
      </View>
      <View style={st.bar}><View style={[st.fill, { width: `${score}%` }]} /></View>
      <Text style={st.note}>{kindLabel} checklist. {note}</Text>
      {shown.map(i => (
        <Pressable key={i.key} disabled={i.done || busy} onPress={() => open(i.key)} style={st.row} accessibilityRole={i.done ? undefined : 'button'}
          accessibilityLabel={i.done ? `${i.label}, done` : `${i.label}, adds 20 percent`}>
          <View style={[st.tick, i.done ? st.tickOn : st.tickOff]}>{i.done ? <Text style={st.tickText}>✓</Text> : null}</View>
          <Text style={[st.label, !i.done && { fontWeight: '700' }]}>{i.done ? i.label : i.key === 'photo' ? 'Add a Photo' : FIX[i.key]?.cta || i.label}</Text>
          {i.done ? <Text style={st.small}>20%</Text> : <Text style={st.plus}>+20%</Text>}
        </Pressable>
      ))}
      {next ? <Button label={next.key === 'photo' ? 'Add a Photo' : FIX[next.key].cta} busy={busy} onPress={() => open(next.key)} /> : null}
    </Card>
  )
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  title: { fontSize: 16, fontWeight: '800', color: C.ink },
  pct: { fontSize: 22, fontWeight: '800', color: '#1877F2' },
  bar: { height: 8, borderRadius: 4, backgroundColor: '#E2E8F0', overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: '#1877F2' },
  note: { fontSize: 13, color: C.body },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  tick: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: '#1877F2' },
  tickOff: { borderWidth: 2, borderColor: '#CBD5E1' },
  tickText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  label: { flex: 1, fontSize: 14, color: C.ink },
  small: { fontSize: 12, color: C.body },
  plus: { fontSize: 12, fontWeight: '700', color: '#0F172A', backgroundColor: '#EF8232', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
})
