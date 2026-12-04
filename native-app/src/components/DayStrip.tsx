// A row of day buttons (Today, Tomorrow, Fri 6 ...) that scrolls sideways.
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native'
import { tap } from './ui'
import { dayLabel } from '../lib/clinic'
import { C } from '../lib/theme'

export function DayStrip({ days, today, value, onChange }: { days: string[]; today: string; value: string; onChange: (d: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
      {days.map(d => {
        const [top, num] = dayLabel(d, today)
        const on = d === value
        return (
          <Pressable key={d} onPress={() => { tap(); onChange(d) }} style={[st.day, on && st.dayOn]} accessibilityState={{ selected: on }}>
            <Text style={[st.dayTop, on && { color: '#B9DDF6' }]}>{top}</Text>
            <Text style={[st.dayNum, on && { color: '#fff' }]}>{num}</Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

const st = StyleSheet.create({
  day: { minWidth: 54, paddingHorizontal: 6, height: 62, borderRadius: 14, backgroundColor: '#fff', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: C.navy, borderColor: C.navy },
  dayTop: { fontSize: 11.5, fontWeight: '700', color: C.mute },
  dayNum: { fontSize: 19, fontWeight: '800', color: C.ink, marginTop: 2 },
})
