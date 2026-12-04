// What Others See (4 Dec 2026): each dentist chooses what other dentists see
// on their DentistIn profile (this app and dentistinindia.in). Patient city
// sites are not affected. GET/POST /api/me/privacy, src/lib/networkPrivacy.ts.
import { useCallback, useState } from 'react'
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { C, R } from '../lib/theme'

type Rule = 'all' | 'follow' | 'none'
type Blocked = { id: string; name: string; slug: string | null; city: string | null }
type Privacy = { [k: string]: boolean | Rule; message: Rule }

const GROUPS: Array<{ title: string; clinicOnly?: boolean; rows: Array<[string, string, string?]> }> = [
  { title: 'Profile', rows: [
    ['photo', 'Profile Photo', 'Shown on your profile page'],
    ['clinic', 'Clinic Name and Area'],
    ['experience', 'Experience and Qualifications'],
  ] },
  { title: 'Contact and Clinic', clinicOnly: true, rows: [
    ['phone', 'Phone and WhatsApp', 'Off by default. Colleagues can still message you in the app'],
    ['fees', 'Consultation Fees', 'Off by default'],
    ['timings', 'Clinic Timings'],
  ] },
  { title: 'Activity', rows: [
    ['cases', 'My Cases', 'The list on your profile. Cases still show in the feed'],
    ['posts', 'My Posts and Replies', 'The list on your profile. Posts still show in the feed'],
    ['counts', 'Follower Counts', 'Cases, followers, following and helpful numbers'],
  ] },
]
const RULES: Array<[Rule, string]> = [['all', 'Every Dentist'], ['follow', 'People I Follow'], ['none', 'No One']]

export default function WhatOthersSee() {
  const [p, setP] = useState<Privacy | null>(null)
  const [slug, setSlug] = useState<string | null>(null)
  const [student, setStudent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [blocked, setBlocked] = useState<Blocked[] | null>(null)
  const [unblocking, setUnblocking] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await api<{ privacy: Privacy; slug: string; student: boolean }>('/api/me/privacy')
      setP(r.privacy); setSlug(r.slug); setStudent(r.student); setError(null)
    } catch (e) { setError((e as Error).message) }
    api<{ blocked: Blocked[] }>('/api/dentist-blocks').then(r => setBlocked(r.blocked)).catch(() => setBlocked([]))
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  async function save(change: { key: string; on: boolean } | { message: Rule }, undo: Privacy) {
    try { await send('/api/me/privacy', change) }
    catch (e) { setP(undo); Alert.alert('Could not save', (e as Error).message) }
  }
  function flip(key: string, on: boolean) {
    if (!p) return
    tap(); setP({ ...p, [key]: on }); save({ key, on }, p)
  }
  function rule(message: Rule) {
    if (!p || p.message === message) return
    tap(); setP({ ...p, message }); save({ message }, p)
  }

  async function unblock(b: Blocked) {
    setUnblocking(b.id)
    try { await send('/api/dentist-blocks', { dentistId: b.id }, 'DELETE'); tap(); setBlocked(l => (l || []).filter(x => x.id !== b.id)) }
    catch (e) { Alert.alert('Could not unblock', (e as Error).message) }
    finally { setUnblocking(null) }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="What Others See" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 28 }}>
        {error && !p ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
          : !p ? [0, 1, 2].map(i => <Skeleton key={i} style={{ height: 130, borderRadius: R.card }} />)
          : (<>
            <Text style={st.intro}>Choose what other dentists see on your profile in the app and on dentistinindia.in.</Text>
            <Card style={{ gap: 4 }}>
              <Text style={st.h}>Always Shown</Text>
              <View style={st.row}>
                <View style={{ flex: 1 }}>
                  <Text style={st.label}>Name and Registration Checked</Text>
                  <Text style={st.hint}>Colleagues need these to trust a reply on a case</Text>
                </View>
                <Text style={st.always}>Always</Text>
              </View>
            </Card>
            {GROUPS.filter(g => !(g.clinicOnly && student)).map(g => (
              <Card key={g.title} style={{ gap: 4 }}>
                <Text style={st.h}>{g.title}</Text>
                {g.rows.map(([k, label, hint]) => (
                  <View key={k} style={st.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={st.label}>{label}</Text>
                      {hint ? <Text style={st.hint}>{hint}</Text> : null}
                    </View>
                    <Switch value={!!p[k]} onValueChange={v => flip(k, v)} trackColor={{ true: C.teal, false: '#CBD5E1' }} thumbColor="#fff" accessibilityLabel={label} />
                  </View>
                ))}
              </Card>
            ))}
            <Card style={{ gap: 8 }}>
              <Text style={st.h}>Who Can Message Me</Text>
              <View style={st.seg}>
                {RULES.map(([v, l]) => (
                  <Pressable key={v} onPress={() => rule(v)} style={[st.segBtn, p.message === v && st.segOn]} accessibilityRole="radio" accessibilityState={{ selected: p.message === v }}>
                    <Text style={[st.segText, p.message === v && st.segTextOn]} numberOfLines={1}>{l}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={st.hint}>For new chats. Chats you already have keep working, and you can block anyone.</Text>
            </Card>
            <Card style={{ gap: 4 }}>
              <Text style={st.h}>Blocked Dentists</Text>
              <Text style={st.hint}>You don’t see their cases, posts or replies, and you can’t message each other. They aren’t told. To block someone, open their profile and tap ⋮.</Text>
              {blocked === null ? <Skeleton style={{ height: 44, borderRadius: 10, marginTop: 6 }} />
                : blocked.length === 0 ? <Text style={[st.label, { fontWeight: '500', color: C.mute, fontSize: 14, paddingVertical: 8 }]}>You haven’t blocked anyone.</Text>
                : blocked.map(b => (
                  <View key={b.id} style={st.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={st.label}>{b.name}</Text>
                      {b.city ? <Text style={st.hint}>{b.city}</Text> : null}
                    </View>
                    <Button label="Unblock" kind="ghost" disabled={unblocking === b.id} onPress={() => unblock(b)} />
                  </View>
                ))}
            </Card>
            <View style={st.note}>
              <Ionicons name="information-circle-outline" size={18} color={C.tealDark} />
              <Text style={st.noteText}>Your clinic page for patients is not affected. Patients still see your phone, fees and timings so they can book.</Text>
            </View>
            {slug ? <Button label="See My Profile as Others Do" kind="ghost" onPress={() => router.push({ pathname: '/dentist/[slug]', params: { slug } })} /> : null}
          </>)}
      </ScrollView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  intro: { fontSize: 14, color: C.body, lineHeight: 20, paddingHorizontal: 4 },
  h: { fontSize: 13, fontWeight: '800', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  label: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  hint: { fontSize: 12.5, color: C.mute, lineHeight: 17, marginTop: 1 },
  always: { fontSize: 12.5, fontWeight: '700', color: C.mute },
  seg: { flexDirection: 'row', backgroundColor: C.bg, borderRadius: 10, padding: 3, gap: 3 },
  segBtn: { flex: 1, paddingVertical: 9, borderRadius: 8, alignItems: 'center' },
  segOn: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segText: { fontSize: 13, fontWeight: '700', color: C.mute },
  segTextOn: { color: C.tealDark },
  note: { flexDirection: 'row', gap: 8, backgroundColor: '#EAF6FF', borderRadius: 10, padding: 12 },
  noteText: { flex: 1, fontSize: 13, color: C.tealDark, lineHeight: 18 },
})
