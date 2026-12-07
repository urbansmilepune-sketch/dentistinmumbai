// A plain date box for dentists (7 Dec 2026): type DD/MM/YYYY; the screen
// gets YYYY-MM-DD (or '' while empty, null while not a real date).
import { useState } from 'react'
import { Text, TextInput, View } from 'react-native'
import { t } from './Screen'
import { C } from '../lib/theme'

export function toIso(v: string): string | null {
  const s = v.trim()
  if (!s) return ''
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s)
  if (!m) return null
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  const d = new Date(`${iso}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null
}
export function fromIso(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '')
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  const [touched, setTouched] = useState(false)
  const bad = touched && toIso(value) === null
  return (
    <View style={{ gap: 4 }}>
      <Text style={t.small}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} onBlur={() => setTouched(true)} placeholder="DD/MM/YYYY" placeholderTextColor={C.faint}
        keyboardType="numbers-and-punctuation" maxLength={10} style={[t.input, bad && { borderColor: C.red }]} />
      {bad && <Text style={{ fontSize: 12, color: C.red }}>Please type the date as DD/MM/YYYY.</Text>}
    </View>
  )
}
