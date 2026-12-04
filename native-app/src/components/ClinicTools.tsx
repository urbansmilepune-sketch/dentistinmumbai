// Clinic tools grid (Week, Plans, Recalls, Lab, Stock ...). Lived under the
// schedule on the Clinic tab; since the Clinic tab v2 (3 Dec 2026) it sits
// on Me so the schedule stays clean. A receptionist or associate sees only
// their role's tools.
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { tap } from './ui'
import { can, type Staff } from '../lib/role'
import { C, R } from '../lib/theme'

const A = 'associate_dentist' as const
const RC = 'reception' as const

type T = [keyof typeof Ionicons.glyphMap, string, string, Array<typeof A | typeof RC>]
const TOOLS: T[] = [
  ['calendar-outline', 'Week', '/calendar', [A, RC]],
  ['clipboard-outline', 'Pending Plans', '/plans', [A]],
  ['notifications-outline', 'Recalls', '/recalls', [RC]],
  ['flask-outline', 'Lab Work', '/lab', [A]],
  ['cube-outline', 'Stock', '/inventory', []],
  ['trending-down-outline', 'Expenses', '/expenses', []],
  ['star-outline', 'Reviews', '/reviews', []],
  ['time-outline', 'Hours', '/hours', []],
  ['pricetags-outline', 'Fees', '/treatments', [A]],
  ['images-outline', 'Photos', '/photos', [A]],
  ['stats-chart-outline', 'Analytics', '/analytics', []],
  ['document-text-outline', 'Rx Templates', '/templates', [A]],
  ['create-outline', 'Consent Forms', '/consent', [A, RC]],
  ['megaphone-outline', 'Message Patients', '/messages', []],
  ['people-circle-outline', 'Team', '/staff', []],
  ['business-outline', 'Branches', '/locations', []],
  ['newspaper-outline', 'Articles', '/articles', []],
  ['rocket-outline', 'Grow', '/grow', []],
]

export function ClinicTools({ staff }: { staff: Staff | null }) {
  const list = TOOLS.filter(t => can(staff, t[3]))
  if (!list.length) return null
  return (
    <View style={st.tools}>
      {list.map(([icon, label, path]) => (
        <Pressable key={path} onPress={() => { tap(); router.push(path as never) }} style={st.tool} android_ripple={{ color: 'rgba(0,0,0,0.06)' }} accessibilityLabel={label}>
          <Ionicons name={icon} size={22} color={C.tealDark} />
          <Text style={st.toolText} numberOfLines={2}>{label}</Text>
        </Pressable>
      ))}
    </View>
  )
}

const st = StyleSheet.create({
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tool: { width: '31.8%', minHeight: 74, borderRadius: R.card, backgroundColor: '#fff', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, alignItems: 'center', justifyContent: 'center', gap: 6, overflow: 'hidden' },
  toolText: { fontSize: 13, fontWeight: '700', color: C.ink, textAlign: 'center', paddingHorizontal: 4 },
})
