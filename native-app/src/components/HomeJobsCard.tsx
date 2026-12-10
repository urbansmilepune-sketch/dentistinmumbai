// Jobs card on Home (Ashish, 10 Dec 2026, jobs-highlight/mockup.html screens
// 1 and 2): the 2 newest open jobs near the dentist, with Find a Job and Post
// a Job. No Clinic Yet dentists also get an Open to Work row. The × hides the
// card for 7 days, or until a new job is posted.
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Avatar, tap } from './ui'
import { C, R } from '../lib/theme'
import type { HomeData } from '../lib/types'

const KEY = 'home-jobs-hidden'
const WEEK = 7 * 24 * 3600 * 1000

export function HomeJobsCard({ data }: { data: HomeData }) {
  const jobs = data.jobs
  const [hidden, setHidden] = useState<boolean | null>(null)
  // Hidden until 7 days pass or a job newer than the hide shows up.
  useEffect(() => {
    AsyncStorage.getItem(KEY).then(v => {
      const at = Number(v || 0)
      const newest = jobs?.top[0] ? new Date(jobs.top[0].postedAt).getTime() : 0
      setHidden(!!at && Date.now() - at < WEEK && newest < at)
    }).catch(() => setHidden(false))
  }, [jobs])
  if (!data.jobsOn || !jobs || hidden !== false) return null
  const hide = () => { tap(); setHidden(true); AsyncStorage.setItem(KEY, String(Date.now())).catch(() => {}) }
  const noClinic = !!data.me.noClinic
  const student = !!data.me.student
  const owner = !noClinic && !student
  const otwOff = noClinic && !data.me.openToWork?.open

  const find = (
    <Pressable key="find" style={[st.btn, { backgroundColor: C.tealDark }]} onPress={() => { tap(); router.push('/jobs') }} accessibilityRole="button">
      <Text style={st.btnText}>{jobs.top.length ? 'Find a Job' : 'See Jobs'}</Text>
    </Pressable>
  )
  const post = (
    <Pressable key="post" style={[st.btn, { backgroundColor: C.orange }]} onPress={() => { tap(); router.push('/job-new') }} accessibilityRole="button">
      <Text style={st.btnText}>Post a Job</Text>
    </Pressable>
  )

  return (
    <View style={st.card}>
      <View style={st.head}>
        <View style={st.icon}><Ionicons name="briefcase" size={17} color="#fff" /></View>
        <Text style={st.title}>{owner ? 'Dentist Jobs' : 'Jobs for You'}</Text>
        {jobs.newCount ? <Text style={st.new}>{jobs.newCount} New</Text> : null}
        <View style={{ flex: 1 }} />
        <Pressable hitSlop={10} onPress={hide} accessibilityLabel="Hide jobs for a week">
          <Ionicons name="close" size={18} color={C.faint} />
        </Pressable>
      </View>
      {jobs.top.length ? jobs.top.map((j, i) => (
        <Pressable key={j.id} style={[st.job, i > 0 && st.line]} onPress={() => { tap(); router.push({ pathname: '/job/[id]', params: { id: j.id } }) }}
          accessibilityRole="button" accessibilityLabel={`${j.title}, ${j.clinicName}`}>
          <Avatar name={j.clinicName} photo={j.poster.photo} size={38} />
          <View style={{ flex: 1 }}>
            <Text style={st.jn} numberOfLines={1}>{j.title}</Text>
            <Text style={st.jm} numberOfLines={1}>{j.clinicName} · {j.place}</Text>
            <Text style={st.pay} numberOfLines={1}>{j.payLine}</Text>
          </View>
        </Pressable>
      )) : (
        <Text style={st.empty}>{owner ? 'No open jobs near you yet. Hiring? Post one free and Open to Work dentists nearby get an alert.' : 'No open jobs near you yet. We’ll tell you when a clinic near you is hiring.'}</Text>
      )}
      {!jobs.nearby && jobs.top.length ? <Text style={st.hint}>None in your city yet, so these are from other cities.</Text> : null}
      {otwOff ? (
        <Pressable style={st.otw} onPress={() => { tap(); router.push('/otw-settings') }} accessibilityRole="button">
          <View style={{ flex: 1 }}>
            <Text style={st.otwTitle}>Turn On Open to Work</Text>
            <Text style={st.jm}>Clinics can find you. Patients never see it.</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.orange} />
        </Pressable>
      ) : null}
      {/* Clinic owners see Post a Job first; students only search. */}
      <View style={st.btns}>{student ? find : owner ? [post, find] : [find, post]}</View>
    </View>
  )
}

const st = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: R.card, borderWidth: 1.5, borderColor: C.tealDark, padding: 14, marginHorizontal: 12, marginBottom: 12, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { width: 30, height: 30, borderRadius: 9, backgroundColor: C.tealDark, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '800', color: C.ink },
  new: { fontSize: 11, fontWeight: '800', color: '#fff', backgroundColor: C.orange, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  job: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 6 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  jn: { fontSize: 14.5, fontWeight: '700', color: C.ink },
  jm: { fontSize: 12.5, color: C.mute },
  pay: { fontSize: 12.5, fontWeight: '700', color: C.ink },
  empty: { fontSize: 14, color: C.body, lineHeight: 20 },
  hint: { fontSize: 12, color: C.faint },
  otw: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFF4EB', borderRadius: 12, borderWidth: 1, borderColor: '#FBD3B0', padding: 10 },
  otwTitle: { fontSize: 14, fontWeight: '800', color: C.ink },
  btns: { flexDirection: 'row', gap: 8, marginTop: 2 },
  btn: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
})
