// Clinic tools grid (Week, Plans, Recalls, Lab, Stock ...). Lived under the
// schedule on the Clinic tab; since the Clinic tab v2 (3 Dec 2026) it sits
// on Me so the schedule stays clean. A receptionist or associate sees only
// their role's tools.
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { tap } from './ui'
import { can, type Staff } from '../lib/role'
import { C, R } from '../lib/theme'

const A = 'associate_dentist' as const
const RC = 'reception' as const

type T = [keyof typeof Ionicons.glyphMap, string, string, Array<typeof A | typeof RC>]
// Most used first: the first 8 show, the rest open with All Tools (7 Dec 2026).
const TOOLS: T[] = [
  ['calendar-outline', 'Calendar', '/calendar', [A, RC]],
  ['clipboard-outline', 'Pending Plans', '/plans', [A]],
  ['notifications-outline', 'Recalls', '/recalls', [RC]],
  ['flask-outline', 'Lab Work', '/lab', [A]],
  ['star-outline', 'Reviews', '/reviews', [A, RC]],
  ['megaphone-outline', 'Bulk Message', '/messages', []],
  ['bar-chart-outline', 'Reports', '/reports', []],
  ['cube-outline', 'Stock', '/inventory', []],
  ['trending-down-outline', 'Expenses', '/expenses', []],
  ['time-outline', 'Hours', '/hours', []],
  ['pricetags-outline', 'Fees', '/treatments', [A]],
  ['images-outline', 'Photos', '/photos', [A]],
  ['stats-chart-outline', 'Profile Analytics', '/analytics', []],
  ['document-text-outline', 'Rx Templates', '/templates', [A]],
  ['create-outline', 'Consent Forms', '/consent', [A, RC]],
  ['language-outline', 'Patient Leaflets', '/leaflets', [A, RC]],
  ['people-circle-outline', 'Team', '/staff', []],
  ['business-outline', 'Branches', '/locations', []],
  ['newspaper-outline', 'Articles', '/articles', []],
  ['rocket-outline', 'Grow', '/grow', []],
]

export function ClinicTools({ staff }: { staff: Staff | null }) {
  const [all, setAll] = useState(false)
  const full = TOOLS.filter(t => can(staff, t[3]))
  if (!full.length) return null
  // Me was a long scroll of 20 tiles (7 Dec 2026): 8 plus All Tools until opened.
  const short = !all && full.length > 9
  const list: T[] = short ? [...full.slice(0, 8), ['apps-outline', 'All Tools', '#all', []]] : full
  // Rows of 3 with flex: 1. A percentage width wrapped to 2 columns on
  // some Android phones (4 Dec 2026), leaving the right third empty.
  const rows: T[][] = []
  for (let i = 0; i < list.length; i += 3) rows.push(list.slice(i, i + 3))
  return (
    <View style={st.tools}>
      {rows.map((row, r) => (
        <View key={r} style={st.row}>
          {row.map(([icon, label, path]) => (
            <Pressable key={path} onPress={() => { tap(); if (path === '#all') setAll(true); else router.push(path as never) }} style={st.tool} android_ripple={{ color: 'rgba(0,0,0,0.06)' }} accessibilityLabel={label}>
              <Ionicons name={icon} size={22} color={C.tealDark} />
              <Text style={st.toolText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.3}>{label}</Text>
            </Pressable>
          ))}
          {row.length < 3 ? Array.from({ length: 3 - row.length }, (_, i) => <View key={`pad${i}`} style={st.pad} />) : null}
        </View>
      ))}
    </View>
  )
}

const st = StyleSheet.create({
  tools: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  pad: { flex: 1 },
  tool: { flex: 1, minHeight: 74, borderRadius: R.card, backgroundColor: '#fff', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, alignItems: 'center', justifyContent: 'center', gap: 6, overflow: 'hidden' },
  toolText: { fontSize: 13, fontWeight: '700', color: C.ink, textAlign: 'center', paddingHorizontal: 4 },
})
