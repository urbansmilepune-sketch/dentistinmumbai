import { useEffect, useRef } from 'react'
import { Stack, usePathname } from 'expo-router'
import * as Notifications from 'expo-notifications'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { loadSession, useAuth } from '../lib/auth'
import { C } from '../lib/theme'
import { registerPush, urlOf } from '../lib/push'
import { reportScreen, startActivity, stopActivity } from '../lib/activity'
import { openLink } from '../lib/links'
import { clearHomeMemory } from '../lib/useHome'
import { ActionSheetHost } from '../components/ActionSheet'

SplashScreen.preventAutoHideAsync().catch(() => {})

export default function RootLayout() {
  const { loaded, signedIn } = useAuth()
  useEffect(() => { loadSession() }, [])
  useEffect(() => { if (loaded) SplashScreen.hideAsync().catch(() => {}) }, [loaded])

  // Phone alerts: register once signed in; a tapped alert opens its screen.
  useEffect(() => { if (signedIn) registerPush(true) }, [signedIn])
  // Time in the app for the week-12 count (6 Dec 2026): dentists only count
  // on the website side; team members' reports are ignored there.
  useEffect(() => {
    if (!loaded) return
    if (signedIn) startActivity()
    else stopActivity()
  }, [loaded, signedIn])
  // Which screen is open, for the admin's feature-use numbers (9 Dec 2026).
  const pathname = usePathname()
  useEffect(() => { if (loaded && signedIn) reportScreen(pathname) }, [loaded, signedIn, pathname])
  // Signed out (by hand or because the session ran out): drop the last
  // dentist's screens so the next sign-in never shows them.
  useEffect(() => { if (loaded && !signedIn) clearHomeMemory() }, [loaded, signedIn])
  const response = Notifications.useLastNotificationResponse()
  const handled = useRef<string | null>(null)
  useEffect(() => {
    const url = urlOf(response)
    const id = response?.notification.request.identifier ?? null
    if (!signedIn || !url || !id || handled.current === id) return
    handled.current = id
    // Let the tabs mount first so Back returns to Home.
    setTimeout(() => openLink(url), 300)
    Notifications.clearLastNotificationResponse()
  }, [response, signedIn])
  if (!loaded) return null

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg }, animation: 'slide_from_right' }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="create"
            options={{ presentation: 'formSheet', sheetAllowedDetents: 'fitToContents', sheetGrabberVisible: true, sheetCornerRadius: 22, contentStyle: { backgroundColor: '#fff' } }}
          />
          <Stack.Screen
            name="more"
            options={{ presentation: 'formSheet', sheetAllowedDetents: 'fitToContents', sheetGrabberVisible: true, sheetCornerRadius: 22, contentStyle: { backgroundColor: '#fff' } }}
          />
          <Stack.Screen name="post-view/[id]" />
          <Stack.Screen name="case/[id]" />
          <Stack.Screen name="post" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="drafts" />
          <Stack.Screen name="alerts" />
          <Stack.Screen name="inbox" />
          <Stack.Screen name="chat/[id]" />
          <Stack.Screen name="alert-settings" />
          <Stack.Screen name="what-others-see" />
          <Stack.Screen name="setup" />
          <Stack.Screen name="saved" />
          <Stack.Screen name="switch-practising" />
          <Stack.Screen name="delete-account" />
          <Stack.Screen name="case-photos/[id]" />
          <Stack.Screen name="ask/index" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="ask/[id]" />
          <Stack.Screen name="colleagues" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="update" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="move" />
          <Stack.Screen name="patients" />
          <Stack.Screen name="patient/[id]" />
          <Stack.Screen name="walkin" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="bills" />
          <Stack.Screen name="bill" />
          <Stack.Screen name="patient-history" />
          <Stack.Screen name="patient-images" />
          <Stack.Screen name="patient-edit" />
          <Stack.Screen name="visit/[patientId]" />
          <Stack.Screen name="plan/[patientId]" />
          <Stack.Screen name="plans" />
          <Stack.Screen name="recalls" />
          <Stack.Screen name="calendar" />
          <Stack.Screen name="expenses" />
          <Stack.Screen name="lab" />
          <Stack.Screen name="inventory" />
          <Stack.Screen name="reviews" />
          <Stack.Screen name="hours" />
          <Stack.Screen name="treatments" />
          <Stack.Screen name="profile" />
          <Stack.Screen name="photos" />
          <Stack.Screen name="analytics" />
          <Stack.Screen name="reports" />
          <Stack.Screen name="products" />
          <Stack.Screen name="product/[id]" />
          <Stack.Screen name="product-new" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="week" />
          <Stack.Screen name="event-new" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="staff" />
          <Stack.Screen name="templates" />
          <Stack.Screen name="consent" />
          <Stack.Screen name="messages" />
          <Stack.Screen name="articles" />
          <Stack.Screen name="grow" />
          <Stack.Screen name="locations" />
          <Stack.Screen name="consultant-profile" />
          <Stack.Screen name="consultants" />
          <Stack.Screen name="consultant/[slug]" />
          <Stack.Screen name="consultant-requests" />
          <Stack.Screen name="dentist/[slug]" />
          <Stack.Screen name="events" />
          {/* Together features from dentistinindia.in (7 Dec 2026). */}
          <Stack.Screen name="brief" />
          <Stack.Screen name="milestones" />
          <Stack.Screen name="corner" />
          <Stack.Screen name="mds" />
          <Stack.Screen name="help" />
          <Stack.Screen name="mentors" />
          <Stack.Screen name="boards" />
          <Stack.Screen name="seniors" />
          <Stack.Screen name="batch" />
          <Stack.Screen name="case-night" />
          <Stack.Screen name="year" />
          <Stack.Screen name="leaflets" />
          <Stack.Screen name="communities" />
          <Stack.Screen name="community/[slug]" />
          <Stack.Screen name="community-post/[id]" />
          <Stack.Screen name="together" />
          <Stack.Screen name="community-new" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="community-manage/[slug]" />
          <Stack.Screen name="verify" />
          <Stack.Screen name="account" />
          <Stack.Screen name="claim" />
          {/* Website-app gaps (7 Dec 2026). */}
          <Stack.Screen name="opinions" />
          <Stack.Screen name="edit-about" />
          <Stack.Screen name="stock-history" />
          <Stack.Screen name="product-ask" options={{ animation: 'slide_from_bottom' }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" options={{ animation: 'fade' }} />
          <Stack.Screen name="register" />
        </Stack.Protected>
      </Stack>
      <ActionSheetHost />
    </SafeAreaProvider>
  )
}
