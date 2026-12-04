// One job card (Jobs list, My Jobs). Dentist jobs board, 4 Dec 2026.
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Avatar, tap } from './ui'
import { C, R } from '../lib/theme'
import type { Job } from '../lib/jobs'

export function JobRow({ job, onPress, extra }: { job: Job; onPress?: () => void; extra?: string }) {
  return (
    <Pressable onPress={() => { tap(); if (onPress) onPress(); else router.push({ pathname: '/job/[id]', params: { id: job.id } }) }}
      style={({ pressed }) => [st.card, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`${job.title}, ${job.clinicName}`}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <Avatar name={job.clinicName} photo={job.poster.photo} size={42} />
        <View style={{ flex: 1 }}>
          <Text style={st.title}>{job.title}</Text>
          <Text style={st.sub} numberOfLines={2}>{job.clinicName}{job.poster.verified ? ' ✓' : ''} · {job.place}</Text>
        </View>
        {job.isNew && job.open ? <Text style={st.new}>New</Text> : null}
      </View>
      <Text style={st.pay}>{job.payLine}</Text>
      <Text style={st.meta}>🕘 {job.jobTypeLabel} · {job.timeLine}</Text>
      {job.experienceLabel ? <Text style={st.meta}>🎓 {job.experienceLabel}{job.specialty !== 'general' ? ` · ${job.specialtyLabel}` : ''}</Text> : null}
      <Text style={st.faint}>{extra || `${job.postedAgo}${job.applicants ? ` · ${job.applicants} applied` : ''}`}</Text>
    </Pressable>
  )
}

const st = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: R.card, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, padding: 14, gap: 4 },
  title: { fontSize: 16, fontWeight: '800', color: C.ink },
  sub: { fontSize: 13, color: C.mute },
  new: { fontSize: 11, fontWeight: '700', color: C.tealDark, backgroundColor: C.tealSoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  pay: { fontSize: 14, fontWeight: '800', color: '#166534', marginTop: 4 },
  meta: { fontSize: 13, color: C.body },
  faint: { fontSize: 12, color: C.faint, marginTop: 2 },
})
