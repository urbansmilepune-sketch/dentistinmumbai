// Phone alerts (FCM). The website already sends to dentist_app_tokens
// (src/lib/fcm.ts); this registers the phone there via /api/app/push-token.
import { Platform } from 'react-native'
import Constants from 'expo-constants'
import * as Notifications from 'expo-notifications'
import { send } from './api'

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
})

let token: string | null = null

/** True when this build has Firebase settings (CI secret GOOGLE_SERVICES_JSON). */
export const pushReady = !!Constants.expoConfig?.extra?.pushReady

export async function registerPush(ask = true): Promise<'on' | 'denied' | 'unavailable'> {
  if (!pushReady) return 'unavailable'
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Alerts', importance: Notifications.AndroidImportance.HIGH, lightColor: '#0B6FB8', vibrationPattern: [0, 200, 120, 200],
      })
    }
    let perm = await Notifications.getPermissionsAsync()
    if (!perm.granted && ask && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync()
    if (!perm.granted) return 'denied'
    const t = await Notifications.getDevicePushTokenAsync()
    token = String(t.data)
    await send('/api/app/push-token', { token, platform: Platform.OS === 'ios' ? 'ios' : 'android' })
    return 'on'
  } catch {
    return 'unavailable'
  }
}

/** Stop alerts on this phone (sign out). */
export async function unregisterPush() {
  if (!token) return
  const t = token
  token = null
  await send('/api/app/push-token', { token: t }, 'DELETE').catch(() => {})
}

export function urlOf(response: Notifications.NotificationResponse | null | undefined): string | null {
  const data = response?.notification.request.content.data as Record<string, unknown> | undefined
  return typeof data?.url === 'string' && data.url ? data.url : null
}
