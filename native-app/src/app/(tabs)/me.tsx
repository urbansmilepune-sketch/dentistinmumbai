// Me: profile, links and account. Delete account stays one tap away (store rule).
import { useState } from 'react'
import { Alert, Linking, Pressable, ScrollView, Share, StyleSheet, Switch, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { SafeAreaView } from 'react-native-safe-area-context'
import Constants from 'expo-constants'
import { Avatar, Button, Card, Row, Skeleton, tap } from '../../components/ui'
import { useHome, clearHomeMemory, homeChanged } from '../../lib/useHome'
import { signOut } from '../../lib/auth'
import { webUrl } from '../../lib/config'
import { C } from '../../lib/theme'
import { ROLE_LABEL } from '../../lib/role'
import { GoogleSignin } from '@react-native-google-signin/google-signin'
import { pushReady, registerPush, unregisterPush } from '../../lib/push'
import { ClinicTools } from '../../components/ClinicTools'
import { FinishProfileCard } from '../../components/FinishProfileCard'
import { showActions } from '../../components/ActionSheet'
import { api } from '../../lib/api'

export default function Me() {
  const { data } = useHome()
  const me = data?.me
  // A receptionist or associate: their own name and role, no network rows.
  const staff = data?.staff ?? null
  // Help stays in the app (7 Dec 2026): call or email the dentistIN team,
  // same contacts as the website's Contact page.
  const help = () => showActions({
    title: 'Help',
    message: 'The dentistIN team, Dentaura Prime LLP, Pune. Usually replies the same day.',
    options: [
      { text: 'Call +91 92720 97210', onPress: () => { Linking.openURL('tel:+919272097210').catch(() => {}) }, top: true },
      { text: 'Email developer@dentistinindia.in', onPress: () => { Linking.openURL('mailto:developer@dentistinindia.in?subject=dentistIN%20app%20help').catch(() => {}) } },
    ],
  })

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={st.cover}>
          {/* Me is no longer in the bottom bar for clinic owners (4 Dec 2026), so it gets a back arrow. */}
          {me && !staff && !me.student ? (
            <Pressable onPress={() => { if (router.canGoBack()) router.back(); else router.navigate('/') }} hitSlop={10} style={st.back} accessibilityLabel="Back">
              <Ionicons name="arrow-back" size={24} color="#fff" />
            </Pressable>
          ) : null}
        </View>
        <View style={st.head}>
          <View style={st.topRow}>
            <View style={st.avatarRing}>
              {me ? <Avatar name={staff ? (staff.name || ROLE_LABEL[staff.role]) : me.name} photo={staff ? null : me.photo} size={84} /> : <Skeleton style={{ width: 84, height: 84, borderRadius: 42 }} />}
            </View>
            {me && !me.student && !staff ? <OpenToWork initial={me.openToWork} /> : null}
          </View>
          {me && staff ? (
            <>
              <Text style={st.name}>{staff.name || ROLE_LABEL[staff.role]}</Text>
              <Text style={st.line}>{`${ROLE_LABEL[staff.role]} · ${me.name}'s clinic`}</Text>
            </>
          ) : me ? (
            <>
              <Text style={st.name}>{me.name}</Text>
              <Text style={st.line}>{[me.headline, me.cityName].filter(Boolean).join(' · ')}</Text>
              {me.student ? <Text style={st.student}>Student</Text> : me.verified ? <Text style={st.verified}>Registration Checked ✓</Text> : null}
              <View style={st.stats}>
                <Stat n={me.followers} l="Followers" />
                <Stat n={me.cases} l="Cases" />
                <Stat n={me.following} l="Following" />
              </View>
            </>
          ) : <Skeleton style={{ height: 18, width: 180, marginTop: 12 }} />}
        </View>
        <View style={{ padding: 12, gap: 12 }}>
          {/* Clinic tools moved here from the Clinic tab (v2, 3 Dec 2026). */}
          {/* dentistIN Contests (5 Dec 2026): students and no-clinic dentists have no
              Contests button in the bar, so the card sits at the top of Me. */}
          {data?.contestsOn && !staff && (me?.student || me?.noClinic) ? (
            <Pressable onPress={() => { tap(); router.push('/contests') }} style={st.contestCard} accessibilityRole="button" accessibilityLabel="Contests">
              <Ionicons name="trophy-outline" size={24} color="#9A6700" />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: '800', color: C.ink }}>Contests</Text>
                <Text style={{ fontSize: 13.5, color: C.body }}>Case and Photo of the Month. Student winners too.</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={C.faint} />
            </Pressable>
          ) : null}
          {(me?.student || (me?.noClinic && !staff)) && me.profile ? (
            <FinishProfileCard pct={me.profile.pct} kindLabel={me.profile.kindLabel} items={me.profile.items}
              note={me.student ? 'No clinic, registration number or fee asked.' : 'Clinic, address and map are not counted.'} />
          ) : null}
          {me?.student ? (
            <Card style={{ gap: 10 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: C.ink }}>{me.graduated ? 'Graduated? Switch to Practising' : 'Student Profile'}</Text>
              <Text style={{ fontSize: 14, color: C.body, lineHeight: 20 }}>{me.graduated
                ? 'Add your registration number and clinic. Your followers, cases and comments stay with you.'
                : 'Your profile is on dentistIN India only, not on patient sites. When you graduate, switch to practising here.'}</Text>
              <Button label="Switch to Practising" onPress={() => router.push('/switch-practising')} />
            </Card>
          ) : null}
          {me?.noClinic && !staff ? (
            <Card style={{ gap: 10 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: C.ink }}>No Clinic Yet</Text>
              <Text style={{ fontSize: 14, color: C.body, lineHeight: 20 }}>{me.consultantCity
                ? `Patients on ${me.consultantCity.domain} see you as a Consultant Dentist with no own clinic and can send you an enquiry. Add your clinic and patients can book you.`
                : 'Your profile is on dentistIN India. When you start practising, add your clinic and patients can book you.'}</Text>
              <Button label="Add Your Clinic" onPress={() => router.push('/switch-practising')} />
            </Card>
          ) : null}
          {me && !me.student && !me.noClinic ? <Text style={st.section}>Clinic Tools</Text> : null}
          {me && !me.student && !me.noClinic ? <ClinicTools staff={staff} /> : null}
          {staff ? (
            <Card style={{ paddingVertical: 2 }}>
              {data?.clinic.domain ? <Row label="Clinic Website" value={data.clinic.domain} onPress={() => Linking.openURL(`https://${data.clinic.domain}`)} /> : null}
              {/* Team phones get the clinic's booking alerts too (6 Dec 2026). */}
              <Row label="Phone Notifications" value={pushReady ? undefined : 'Next update'} onPress={async () => {
                const r = await registerPush(true)
                Alert.alert(
                  r === 'on' ? 'Notifications Are On' : r === 'denied' ? 'Notifications Are Off' : 'Not Available Yet',
                  r === 'on' ? 'You get an alert when a patient books or changes an appointment at this clinic.'
                    : r === 'denied' ? 'Turn on notifications for dentistIN in your phone settings.'
                      : 'Notifications could not be turned on. Please try again later.',
                )
              }} />
              <Row label="Help" onPress={help} />
              <Row label="Sign Out" onPress={async () => { await unregisterPush(); clearHomeMemory(); GoogleSignin.signOut().catch(() => {}); await signOut() }} danger last />
            </Card>
          ) : (<>
          {/* Kept short (4 Dec 2026): Alerts is the bell, Drafts is on the + sheet,
              consultants and events are on Home's More sheet. */}
          <Card style={{ paddingVertical: 2 }}>
            <Row label="My Public Profile" onPress={() => me && router.push({ pathname: '/dentist/[slug]', params: { slug: me.slug } })} />
            <Row label="What Others See" value="Privacy" onPress={() => router.push('/what-others-see')} />
            {staff ? null : <Row label="Edit My Profile" value="About, publications" onPress={() => router.push('/edit-about')} />}
            {me?.student || me?.noClinic ? null : <Row label="Edit Clinic Profile" onPress={() => router.push('/profile')} />}
            {me?.student || me?.noClinic || !data?.clinic.domain ? null : <Row label="My Clinic Website" value={data.clinic.domain} onPress={() => Linking.openURL(`https://${data.clinic.domain}`)} />}
            {me?.student ? null : <Row label="Consultant Profile" value="Fees, areas" onPress={() => router.push('/consultant-profile')} />}
            {me?.student ? null : <Row label="Consultant Requests" onPress={() => router.push('/consultant-requests')} />}
            <Row label="Together" value="Communities, mentors" onPress={() => router.push('/together')} />
            <Row label="Your Week" value="Views, follows" onPress={() => router.push('/week')} />
            <Row label="Products Dentists Recommend" onPress={() => router.push('/products')} />
            <Row label="Saved Cases" onPress={() => router.push('/saved')} />
            <Row label="Opinions Asked of You" onPress={() => router.push('/opinions' as never)} />
            <Row label="Invite a Colleague" onPress={() => Share.share({ message: `I share cases and get opinions from dentists across India on dentistIN. Join me: ${webUrl('/claim')}` }).catch(() => {})} last />
          </Card>
          <Card style={{ paddingVertical: 2 }}>
            <Row label="Alert Settings" onPress={() => router.push('/alert-settings')} />
            <Row label="Phone Notifications" value={pushReady ? undefined : 'Next update'} onPress={async () => {
              const r = await registerPush(true)
              Alert.alert(
                r === 'on' ? 'Notifications Are On' : r === 'denied' ? 'Notifications Are Off' : 'Not Available Yet',
                r === 'on' ? 'You get an alert when a patient books, and when dentists reply to your cases.'
                  : r === 'denied' ? 'Turn on notifications for dentistIN in your phone settings.'
                    : 'This test build cannot get notifications. They come with the next build.',
              )
            }} last />
          </Card>
          <Card style={{ paddingVertical: 2 }}>
            <Row label="Account and Privacy" onPress={() => router.push('/account')} />
            <Row label="Help" onPress={help} />
            <Row label="Delete My Account" onPress={() => router.push('/delete-account')} danger />
            <Row label="Sign Out" onPress={async () => { await unregisterPush(); clearHomeMemory(); GoogleSignin.signOut().catch(() => {}); await signOut() }} danger last />
          </Card>
          </>)}
          <Text style={st.ver}>dentistIN {Constants.expoConfig?.version ?? ''}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

function Stat({ n, l }: { n: number; l: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ fontSize: 18, fontWeight: '800', color: C.ink }}>{n}</Text>
      <Text style={{ fontSize: 12.5, color: C.mute }}>{l}</Text>
    </View>
  )
}

// Open to Work (3 Dec 2026): one tap on or off. Roles and place are edited
// on the website profile; the app keeps whatever is saved there. Since
// 4 Dec 2026 a small switch beside the photo instead of a full card.
function OpenToWork({ initial }: { initial?: { open: boolean; roles: string[]; place: string } }) {
  const [open, setOpen] = useState(!!initial?.open)
  const [busy, setBusy] = useState(false)
  async function toggle(next: boolean) {
    setBusy(true)
    setOpen(next)
    try {
      await api('/api/me/open-to-work', { method: 'POST', body: JSON.stringify({ open: next, roles: initial?.roles || [], place: initial?.place || '' }) })
      homeChanged()
    } catch (e) {
      setOpen(!next)
      Alert.alert('Could not save', (e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <View style={st.otw}>
      <Text style={[st.otwText, open && { color: C.tealDark }]}>Open to Work</Text>
      <Switch value={open} disabled={busy} onValueChange={toggle} trackColor={{ true: C.teal, false: C.line }} thumbColor="#fff"
        accessibilityLabel="Open to Work" accessibilityHint="Shows clinics you are looking for an associate, consultant or locum job" />
    </View>
  )
}

const st = StyleSheet.create({
  contestCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFF8E6', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#F1C76B' },
  cover: { height: 96, backgroundColor: C.navy },
  back: { position: 'absolute', top: 10, left: 12, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  head: { backgroundColor: '#fff', paddingHorizontal: 16, paddingBottom: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  otw: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 4 },
  otwText: { fontSize: 13.5, fontWeight: '700', color: C.mute },
  avatarRing: { marginTop: -46, alignSelf: 'flex-start', borderRadius: 46, borderWidth: 4, borderColor: '#fff', backgroundColor: '#fff' },
  name: { fontSize: 21, fontWeight: '800', color: C.ink, marginTop: 8, letterSpacing: -0.3 },
  line: { fontSize: 14, color: C.mute, marginTop: 2 },
  verified: { fontSize: 13, color: C.tealDark, fontWeight: '700', marginTop: 4 },
  student: { alignSelf: 'center', marginTop: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, backgroundColor: '#DBEAFE', color: '#1D4ED8', fontSize: 12, fontWeight: '700', overflow: 'hidden' },
  stats: { flexDirection: 'row', marginTop: 14 },
  section: { fontSize: 13, fontWeight: '800', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.4, paddingHorizontal: 4 },
  ver: { textAlign: 'center', color: C.faint, fontSize: 12 },
})
