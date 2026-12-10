// Bottom tabs: Home, Dentists, +, Clinic, Grow (or Contests). The + opens the Create sheet.
// Me left the bar (Ashish, 4 Dec 2026): your photo at the top left of Home,
// Dentists and Clinic opens it. Grow opens the Grow screen. Students (no
// clinic, no Grow) keep Me in the bar, and so does the clinic team.
// Cases (App Home v2, 3 Dec 2026) moved to a topic tab on Home; its screen
// stays and opens from there.
// dentistIN Contests (Ashish, 5 Dec 2026): when the website sends
// contestsOn, Contests takes Grow's place. Grow's tools stay in Clinic
// (Grow Your Practice) and on Me. Students get a Contests card on Me.
// Jobs (Ashish, 10 Dec 2026): when the website sends jobsOn, a Jobs button
// sits beside Contests (or Grow), and last for students / No Clinic Yet. The
// orange count is jobs posted in the last 2 days.
import { router } from 'expo-router'
import { Tabs, type BottomTabBarProps } from 'expo-router/tabs'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { tap } from '../../components/ui'
import { C } from '../../lib/theme'
import { useHome } from '../../lib/useHome'

type IconName = keyof typeof Ionicons.glyphMap
const ICONS: Record<string, [IconName, IconName, string]> = {
  index: ['home', 'home-outline', 'Home'],
  dentists: ['people', 'people-outline', 'Dentists'],
  clinic: ['calendar', 'calendar-outline', 'Clinic'],
  me: ['person-circle', 'person-circle-outline', 'Me'],
}

function TabBar({ state, navigation, staff, student, contests, jobs, jobsNew }: BottomTabBarProps & { staff: boolean; student: boolean; contests: boolean; jobs: boolean; jobsNew: number }) {
  const insets = useSafeAreaInsets()
  // A clinic team member (receptionist / associate) has no Home feed, cases
  // or posting: just Clinic and Me.
  // A dental student (3 Dec 2026) has no clinic: Home, Dentists, + and Me.
  const routes = state.routes.filter(r => r.name in ICONS && !(staff && (r.name === 'index' || r.name === 'dentists')) && !(student && r.name === 'clinic') && !(!staff && !student && r.name === 'me'))
  const tab = (r: (typeof routes)[number]) => {
    const i = state.routes.indexOf(r)
    const focused = state.index === i
    const [on, off, label] = ICONS[r.name]
    return (
      <Pressable key={r.key} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={label}
        onPress={() => {
          tap()
          const e = navigation.emit({ type: 'tabPress', target: r.key, canPreventDefault: true })
          if (!focused && !e.defaultPrevented) navigation.navigate(r.name)
        }}
        style={st.tab}>
        <Ionicons name={focused ? on : off} size={24} color={focused ? C.tealDark : C.mute} />
        <Text style={[st.label, focused && { color: C.tealDark }]}>{label}</Text>
      </Pressable>
    )
  }
  if (staff) {
    return <View style={[st.bar, { paddingBottom: Math.max(insets.bottom, 6) }]}>{routes.map(tab)}</View>
  }
  return (
    <View style={[st.bar, { paddingBottom: Math.max(insets.bottom, 6) }]}>
      {tab(routes[0])}
      {tab(routes[1])}
      <Pressable accessibilityRole="button" accessibilityLabel="Create" onPress={() => { tap(); router.push('/create') }} style={st.tab}>
        <View style={st.plus}><Ionicons name="add" size={30} color="#fff" /></View>
      </Pressable>
      {tab(routes[2])}
      {student ? null : contests ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Contests" onPress={() => { tap(); router.push('/contests') }} style={st.tab}>
          <Ionicons name="trophy-outline" size={24} color={C.mute} />
          <Text style={st.label}>Contests</Text>
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Grow" onPress={() => { tap(); router.push('/grow') }} style={st.tab}>
          <Ionicons name="rocket-outline" size={24} color={C.mute} />
          <Text style={st.label}>Grow</Text>
        </Pressable>
      )}
      {jobs ? (
        <Pressable accessibilityRole="button" accessibilityLabel={jobsNew ? `Jobs, ${jobsNew} new` : 'Jobs'} onPress={() => { tap(); router.push('/jobs') }} style={st.tab}>
          <View>
            <Ionicons name="briefcase-outline" size={24} color={C.mute} />
            {jobsNew ? <View style={st.dot}><Text style={st.dotText}>{jobsNew > 9 ? '9+' : jobsNew}</Text></View> : null}
          </View>
          <Text style={st.label}>Jobs</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

export default function TabsLayout() {
  const home = useHome().data
  const staff = !!home?.staff
  // Students and no-clinic dentists have no clinic: no Clinic tab.
  const student = !staff && !!(home?.me?.student || home?.me?.noClinic)
  const contests = !staff && !!home?.contestsOn
  const jobs = !staff && !!home?.jobsOn
  const jobsNew = home?.jobs?.newCount ?? 0
  return (
    <Tabs tabBar={props => <TabBar {...props} staff={staff} student={student} contests={contests} jobs={jobs} jobsNew={jobsNew} />} backBehavior="history" screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="dentists" />
      <Tabs.Screen name="cases" />
      <Tabs.Screen name="clinic" />
      <Tabs.Screen name="me" />
    </Tabs>
  )
}

const st = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingTop: 6 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 52, gap: 2 },
  label: { fontSize: 11.5, fontWeight: '600', color: C.mute },
  dot: { position: 'absolute', top: -4, right: -10, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center' },
  dotText: { color: '#fff', fontSize: 10.5, fontWeight: '800' },
  plus: { width: 50, height: 50, borderRadius: 17, backgroundColor: C.tealDark, alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: C.tealDark, shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
})
